"""Builds a recommendation: code picks and ranks the facts, the AI explains them.

1. Rules rank careers for the student (RIASEC quiz scores + interests + stream).
2. Rules pick colleges the student can join and score them (course relevance, distance,
   cost, government or private), with reasons.
3. Rules match scholarships (private fields stay here) and exams.
4. The AI sees the non-sensitive profile plus the ranked careers, colleges and exams,
   and must refer to them by id. An unknown career id fails validation and is retried;
   unknown college or exam ids are dropped.
"""
import hashlib
import json
import threading
from collections import OrderedDict

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from ..llm import LLMClient, LLMResult
from ..llm.prompts import build_messages
from ..models import Career, District, Institution, Program, Ranking
from ..schemas import (
    AIRecommendation, CareerResult, MatchInfo, RecommendationMeta, RecommendationResponse, StudentProfile,
)
from . import catalog
from .ranking import STREAM_CAN_STUDY, course_link, course_relevance, rank_careers, score_college

# Which programs and schemes a student can go into next.
# "diploma12" = diplomas that need Class 12 (nursing, pharmacy, teaching); "diploma" = after Class 10.
NEXT_PROGRAM_LEVELS = {"10": {"diploma", "certificate"}, "12": {"ug", "diploma12"}}
NEXT_SCHOLARSHIP_LEVELS = {"10": {"class11", "diploma"}, "12": {"ug"}}
EXAM_LEVEL = {"10": "after_10", "12": "after_12"}
MAX_CANDIDATE_CAREERS = 8
MAX_CANDIDATE_COLLEGES = 12
FALLBACK_COLLEGES = 5


class UnknownState(ValueError):
    pass


def home_district(session: Session, profile: StudentProfile) -> District | None:
    if not profile.district:
        return None
    return session.scalar(select(District).where(
        District.state_code == profile.state, func.lower(District.name) == profile.district.strip().lower()))


# Single-gender colleges a student cannot join, by the gender they gave (if any).
CANNOT_JOIN = {"male": {"women"}, "female": {"men"}}


# Colleges come from all of India: the best ranked first, then national institutes and
# universities. Ordinary unranked colleges are added only when too few others fit.
MAX_LOADED = 400  # the best 400 by rank is plenty to pick 12 from
MIN_CANDIDATES = 12


def eligible_colleges(session: Session, profile: StudentProfile,
                      home: District | None = None) -> list[tuple[Institution, list[Program]]]:
    """Institutions anywhere in India with a course the student can join next.

    A women-only college is left out for a student who says they are male, and a men-only
    college for a student who says they are female. Without a gender, both stay in and are
    labelled, so the student can see who the college admits.
    """
    levels = NEXT_PROGRAM_LEVELS[profile.class_level]
    streams = None
    if profile.class_level == "12" and profile.current_stream:
        streams = STREAM_CAN_STUDY[profile.current_stream] | {"any"}
    excluded = CANNOT_JOIN.get(profile.gender or "", set())
    course_ok = Program.level.in_(levels)
    if streams is not None:
        course_ok = and_(course_ok, Program.stream.in_(streams))
    has_course = select(Program.id).where(Program.institution_id == Institution.id, course_ok).exists()
    ranked = select(Ranking.id).where(Ranking.institution_id == Institution.id).exists()
    base = select(Institution).where(has_course)
    if excluded:
        base = base.where(Institution.admits.not_in(excluded))

    best_rank = select(func.min(Ranking.rank)).where(Ranking.institution_id == Institution.id).scalar_subquery()

    def load(stmt, limit: int) -> list[Institution]:
        order = (best_rank.is_(None), best_rank, Institution.prominence.desc(), Institution.name)
        return list(session.scalars(stmt.order_by(*order).limit(limit).options(*catalog.COLLEGE_LOAD)))

    insts = load(base.where(or_(ranked, Institution.prominence >= 2)), MAX_LOADED)
    if len(insts) < MIN_CANDIDATES:  # e.g. diploma courses, which NIRF does not rank
        seen = {i.id for i in insts}
        insts += [i for i in load(base, MAX_LOADED) if i.id not in seen]
    found = []
    for inst in insts:
        progs = [p for p in inst.programs if p.level in levels and (streams is None or p.stream in streams)]
        if progs:
            found.append((inst, progs))
    return found


PER_CAREER_COLLEGES = 2
MIN_COLLEGES = 5  # always show at least this many when there are enough
PER_CAREER_SEARCH = 30


def colleges_for_career(session: Session, profile: StudentProfile, career: Career,
                        exclude: set[str]) -> list[tuple[Institution, list[Program]]]:
    """Best-known institutions anywhere in India with a course leading to this career."""
    levels = NEXT_PROGRAM_LEVELS[profile.class_level]
    streams = None
    if profile.class_level == "12" and profile.current_stream:
        streams = STREAM_CAN_STUDY[profile.current_stream] | {"any"}
    names = [Program.name.ilike(f"%{k.strip()}%") for k in career.course_keywords if len(k.strip()) >= 3]
    if not names:
        return []
    course_ok = and_(Program.level.in_(levels), or_(*names))
    if streams is not None:
        course_ok = and_(course_ok, Program.stream.in_(streams))
    has_course = select(Program.id).where(Program.institution_id == Institution.id, course_ok).exists()
    stmt = select(Institution).where(has_course)
    excluded = CANNOT_JOIN.get(profile.gender or "", set())
    if excluded:
        stmt = stmt.where(Institution.admits.not_in(excluded))
    best_rank = select(func.min(Ranking.rank)).where(Ranking.institution_id == Institution.id).scalar_subquery()
    stmt = (stmt.order_by(best_rank.is_(None), best_rank, Institution.prominence.desc(),
                          (Institution.ownership != "government"), Institution.name)
            .limit(PER_CAREER_SEARCH).options(*catalog.COLLEGE_LOAD))
    found = []
    for inst in session.scalars(stmt):
        if inst.id in exclude:
            continue
        progs = [p for p in inst.programs if p.level in levels and (streams is None or p.stream in streams)]
        if course_relevance(progs, [career])[0]:
            found.append((inst, progs))
    return found


def _dedupe(ids: list[str]) -> list[str]:
    return list(dict.fromkeys(i.strip() for i in ids if i and i.strip()))


class RecommendationService:
    def __init__(self, llm: LLMClient, cache_size: int = 256):
        self.llm = llm
        self.cache_size = cache_size
        self._cache: OrderedDict[str, LLMResult[AIRecommendation]] = OrderedDict()
        self._lock = threading.Lock()

    def _ask_ai(self, messages: list[dict], context: dict) -> tuple[LLMResult[AIRecommendation], bool]:
        key = hashlib.sha256(json.dumps([messages, self.llm.describe()], sort_keys=True).encode()).hexdigest()
        with self._lock:
            if key in self._cache:
                self._cache.move_to_end(key)
                return self._cache[key], True
        result = self.llm.generate(messages, AIRecommendation, context=context)
        if self.cache_size > 0:
            with self._lock:
                self._cache[key] = result
                while len(self._cache) > self.cache_size:
                    self._cache.popitem(last=False)
        return result, False

    def recommend(self, session: Session, profile: StudentProfile) -> RecommendationResponse:
        state = catalog.get_state(session, profile.state)
        if state is None:
            raise UnknownState(f"Unknown state code {profile.state!r}. See GET /states.")
        home = home_district(session, profile)

        # 1. Careers, ranked by fit.
        ranked_careers = rank_careers(list(session.scalars(select(Career))), profile)[:MAX_CANDIDATE_CAREERS]
        career_by_id = {c.id: (c, score, reasons) for c, score, reasons in ranked_careers}
        top_careers = [c for c, _, _ in ranked_careers]

        # 2. Colleges, scored against those careers.
        scored = []
        for inst, progs in eligible_colleges(session, profile, home):
            if course_relevance(progs, top_careers)[0] == 0:
                continue  # teaches nothing that leads to the student's careers
            score, reasons = score_college(inst, progs, profile, home, top_careers)
            scored.append((inst, progs, score, reasons))
        # Every candidate career should have colleges that teach for it, even when they are not
        # among the best-ranked (catering, physical education, aviation are rarely ranked).
        seen = {inst.id for inst, *_ in scored}
        for career in top_careers:
            if not any(course_relevance(progs, [career])[0] for _, progs, _, _ in scored):
                for inst, progs in colleges_for_career(session, profile, career, seen):
                    score, reasons = score_college(inst, progs, profile, home, top_careers)
                    scored.append((inst, progs, score, reasons))
                    seen.add(inst.id)
        scored.sort(key=lambda s: (-s[2], -s[0].prominence, s[0].name))
        # The AI sees the best few colleges for each career, then the best overall.
        candidates, picked_ids = [], set()
        for career in top_careers:
            for item in [s for s in scored if course_relevance(s[1], [career])[0]][:PER_CAREER_COLLEGES]:
                if item[0].id not in picked_ids and len(candidates) < MAX_CANDIDATE_COLLEGES:
                    candidates.append(item)
                    picked_ids.add(item[0].id)
        candidates += [s for s in scored if s[0].id not in picked_ids][:MAX_CANDIDATE_COLLEGES - len(candidates)]
        # The best-scored college in the student's own district, and in their state, for their careers
        # is always offered too: location is not scored, but students should see the strong
        # option close to home (King George's Medical University for a Lucknow student).
        nearby = [lambda i: home is not None and i.district_id == home.id,
                  lambda i: i.state_code == profile.state.upper()]
        for close in nearby if top_careers else []:
            fits = [s for s in scored if close(s[0])]  # scored: each teaches for a top career
            if fits and not any(s[0].id == c[0].id for s in fits for c in candidates):
                candidates.append(fits[0])
        candidates.sort(key=lambda s: (-s[2], -s[0].prominence, s[0].name))

        # 3. Exams and scholarships (scholarships use private fields and never reach the AI).
        stream_for_exams = profile.current_stream if profile.class_level == "12" else None
        exams = catalog.list_exams(session, level=EXAM_LEVEL[profile.class_level], stream=stream_for_exams)
        scholarships = catalog.match_scholarships(
            session, state=profile.state, levels=NEXT_SCHOLARSHIP_LEVELS[profile.class_level],
            category=profile.category, gender=profile.gender,
            family_income_inr=profile.family_income_inr, marks_percent=profile.average_marks,
        )

        facts = {
            "careers": [{"id": c.id, "name": c.name, "riasec": c.riasec, "match_score": s,
                         "related_courses": c.course_keywords, "exam_ids": c.exam_ids}
                        for c, s, _ in ranked_careers],
            "colleges": [{"id": i.id, "name": i.name, "district": i.district.name if i.district else None,
                          "ownership": i.ownership, "admits": i.admits, "match_score": s,
                          # only courses that lead to the candidate careers: a much shorter prompt
                          "courses": [p.name for p in progs
                                      if any(course_link(p, c) for c in top_careers)][:6]}
                         for i, progs, s, _ in candidates],
            "exams": [{"id": e.id, "name": e.name, "streams": e.streams} for e in exams],
        }
        messages = build_messages(profile.for_ai(), state.name, facts, profile.language)
        result, cached = self._ask_ai(messages, context={"career_ids": set(career_by_id)})
        ai = result.data

        # 4. Turn ids back into real records; drop anything we did not offer.
        exam_by_id = {e.id: e for e in exams}
        dropped: list[str] = []
        careers: list[CareerResult] = []
        chosen_careers: list[Career] = []
        used_exam_ids: list[str] = []
        for ac in ai.careers:
            career, score, _ = career_by_id[ac.career_id]  # validated against FACTS already
            chosen_careers.append(career)
            exam_ids = []
            for eid in _dedupe(ac.exam_ids + list(career.exam_ids)):
                if eid in exam_by_id:
                    exam_ids.append(eid)
                elif eid in ac.exam_ids:
                    dropped.append(eid)
            used_exam_ids.extend(exam_ids)
            careers.append(CareerResult(
                career_id=career.id, name=career.name, riasec=career.riasec, match_score=score,
                fit_reason=ac.fit_reason, roadmap=ac.roadmap, exam_ids=exam_ids, starter_roles=ac.starter_roles,
            ))

        candidate_by_id = {i.id: (i, progs) for i, progs, _, _ in candidates}
        picked = []
        for cid in _dedupe(ai.college_ids):
            if cid in candidate_by_id:
                picked.append(candidate_by_id[cid])
            else:
                dropped.append(cid)
        if not picked:  # AI picked none: show the best rule-based matches
            picked = [(i, progs) for i, progs, _, _ in candidates[:FALLBACK_COLLEGES]]
        # Re-score against the careers the AI actually chose and keep only colleges that teach
        # something leading to them; if none is left, use the best candidates that do.
        def rescore(pairs):
            out = []
            for inst, progs in pairs:
                if course_relevance(progs, chosen_careers)[0] == 0:
                    continue
                score, reasons = score_college(inst, progs, profile, home, chosen_careers)
                out.append((score, inst, progs, reasons))
            return out

        final_colleges = sorted(rescore(picked), key=lambda f: (-f[0], f[1].name))
        # The AI sometimes names only one or two colleges: after its picks, add the best other
        # candidates that teach something leading to the chosen careers.
        if len(final_colleges) < MIN_COLLEGES:
            have = {f[1].id for f in final_colleges}
            extra = sorted(rescore((i, progs) for i, progs, _, _ in candidates if i.id not in have),
                           key=lambda f: (-f[0], -f[1].prominence, f[1].name))
            final_colleges += extra[:MIN_COLLEGES - len(final_colleges)]
        # The AI may leave out every college near the student; keep the best one from their own
        # district (else state) that leads to a chosen career, so a nearby option is always shown.
        for close in nearby if chosen_careers else []:
            if any(close(f[1]) for f in final_colleges):
                break
            near = sorted((f for f in rescore((i, progs) for i, progs, _, _ in candidates if close(i))),
                          key=lambda f: (-f[0], -f[1].prominence, f[1].name))
            if near:
                final_colleges.append(near[0])
                break
        final_colleges.sort(key=lambda f: (-f[0], f[1].name))  # one list, best score first
        seen: set[str] = set()  # AISHE sometimes lists one college twice (e.g. two campuses' records)
        final_colleges = [f for f in final_colleges
                          if not (f[1].name.lower() in seen or seen.add(f[1].name.lower()))]

        shown_samples = (
            any(inst.is_sample for _, inst, _, _ in final_colleges)
            or any(s.is_sample for s in scholarships)
            or any(c.is_sample for c in chosen_careers)
        )
        disclaimers = [
            "This is guidance, not a guarantee of admission or funding.",
            "Check fees, dates and eligibility on the official website before applying.",
        ]
        if shown_samples:
            disclaimers.append("Some colleges, careers or scholarships shown are sample data that has not been verified yet.")

        return RecommendationResponse(
            mode="class10" if profile.class_level == "10" else "class12",
            state_code=state.code, state_name=state.name, district=profile.district,
            recommended_path=ai.recommended_path, confidence=ai.confidence, rationale=ai.rationale,
            careers=careers,
            colleges=[catalog.college_out(inst, progs, MatchInfo(score=score, reasons=reasons))
                      for score, inst, progs, reasons in final_colleges],
            scholarships=[catalog.scholarship_out(s) for s in scholarships],
            exams=[catalog.exam_out(exam_by_id[e]) for e in _dedupe(used_exam_ids)],
            next_steps_2_weeks=ai.next_steps_2_weeks, next_steps_3_months=ai.next_steps_3_months,
            disclaimers=disclaimers,
            meta=RecommendationMeta(provider=result.provider, model=result.model, attempts=result.attempts,
                                    cached=cached, dropped_ids=_dedupe(dropped)),
        )
