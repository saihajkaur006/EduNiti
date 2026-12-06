"""Plain database lookups and rule-based matching. No AI here."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..models import Career, District, Exam, Institution, Program, Ranking, Scholarship, Source, State
from ..schemas import (
    CareerOut, CollegeOut, ExamOut, MatchInfo, ProgramOut, RankingOut, ScholarshipOut, SourceOut, StateOut,
)

# The database can be far away (Neon), so every query costs a network round trip.
# District and source come along in the same query; only the course list needs a second one.
COLLEGE_LOAD = (
    selectinload(Institution.programs),
    selectinload(Institution.rankings),
    joinedload(Institution.district),
    joinedload(Institution.source),
)


# ---------------------------------------------------------------- converters


def source_out(s: Source | None) -> SourceOut | None:
    return SourceOut(title=s.title, url=s.url, last_checked=s.last_checked) if s else None


def college_out(inst: Institution, programs: list[Program] | None = None,
                match: MatchInfo | None = None) -> CollegeOut:
    progs = inst.programs if programs is None else programs
    return CollegeOut(
        id=inst.id, name=inst.name, state_code=inst.state_code,
        district=inst.district.name if inst.district else None,
        kind=inst.kind, ownership=inst.ownership, admits=inst.admits or "all", website=inst.website,
        programs=[ProgramOut(name=p.name, level=p.level, stream=p.stream, duration_years=p.duration_years,
                             approx_annual_fee_inr=p.approx_annual_fee_inr, estimated=bool(p.estimated),
                             fee_source_url=p.fee_source_url, fee_note=p.fee_note) for p in progs],
        rankings=[RankingOut(source=r.source, year=r.year, category=r.category, label=r.label)
                  for r in inst.rankings],
        source=source_out(inst.source), is_sample=inst.is_sample, match=match,
    )


def career_out(c: Career, match: MatchInfo | None = None) -> CareerOut:
    return CareerOut(id=c.id, name=c.name, riasec=c.riasec, streams=c.streams or [], exam_ids=c.exam_ids or [],
                     description=c.description, is_sample=c.is_sample, match=match)


def list_careers(session: Session, stream: str | None = None, riasec: str | None = None) -> list[Career]:
    careers = session.scalars(select(Career).order_by(Career.name))
    out = []
    for c in careers:
        if stream and c.streams and stream not in c.streams:
            continue
        if riasec and riasec.upper() not in c.riasec:
            continue
        out.append(c)
    return out


def scholarship_out(s: Scholarship) -> ScholarshipOut:
    return ScholarshipOut(
        id=s.id, name=s.name, provider=s.provider, scope=s.scope, state_code=s.state_code,
        levels=s.levels or [], categories=s.categories or [], genders=s.genders or [],
        max_family_income_inr=s.max_family_income_inr, min_marks_percent=s.min_marks_percent,
        eligibility_note=s.eligibility_note, benefit=s.benefit, application_window=s.application_window,
        official_url=s.official_url, source=source_out(s.source), is_sample=s.is_sample,
    )


def exam_out(e: Exam) -> ExamOut:
    return ExamOut(id=e.id, name=e.name, conducting_body=e.conducting_body, level=e.level,
                   streams=e.streams or [], official_url=e.official_url, is_sample=e.is_sample)


# ---------------------------------------------------------------- states


def list_states(session: Session) -> list[StateOut]:
    states = session.scalars(select(State).options(joinedload(State.districts)).order_by(State.name)).unique()
    return [StateOut(code=s.code, name=s.name, districts=[d.name for d in s.districts]) for s in states]


def get_state(session: Session, code: str) -> State | None:
    return session.get(State, code.strip().upper())


# ---------------------------------------------------------------- colleges


def search_colleges(
    session: Session, state: str | None = None, district: str | None = None,
    stream: str | None = None, level: str | None = None, q: str | None = None, limit: int = 50,
) -> list[tuple[Institution, list[Program]]]:
    """Colleges matching the filters, each with only the programs that match.
    Filtering, ordering and the limit happen in the database: there are 73,000 institutions."""
    stmt = select(Institution)
    if state:
        stmt = stmt.where(Institution.state_code == state.strip().upper())
    if district:
        stmt = stmt.join(District).where(func.lower(District.name) == district.strip().lower())
    if q:
        stmt = stmt.where(Institution.name.ilike(f"%{q.strip()}%"))
    if stream or level:
        course_ok = []
        if stream:
            course_ok.append(Program.stream.in_((stream, "any")))
        if level:
            course_ok.append(Program.level == level)
        stmt = stmt.where(select(Program.id).where(Program.institution_id == Institution.id, *course_ok).exists())
    best_rank = select(func.min(Ranking.rank)).where(Ranking.institution_id == Institution.id).scalar_subquery()
    stmt = (stmt.order_by(best_rank.is_(None), best_rank, Institution.prominence.desc(), Institution.name)
            .limit(limit).options(*COLLEGE_LOAD))

    results = []
    for inst in session.scalars(stmt):
        progs = [
            p for p in inst.programs
            if (not stream or p.stream in (stream, "any")) and (not level or p.level == level)
        ]
        results.append((inst, progs))
    return results


# ---------------------------------------------------------------- scholarships


def match_scholarships(
    session: Session, state: str | None = None, levels: set[str] | None = None,
    category: str | None = None, gender: str | None = None,
    family_income_inr: int | None = None, marks_percent: float | None = None,
) -> list[Scholarship]:
    """Scholarships the student may be eligible for, decided by plain rules.

    - A scheme limited to one state is shown only to students from that state.
    - A scheme for specific categories or genders is shown only when the student
      gave a matching one (it targets a group we cannot assume they belong to).
    - Income and marks limits exclude a scheme only when the student gave a value
      that is over / under the limit; unknown values keep it visible.
    """
    stmt = select(Scholarship).options(joinedload(Scholarship.source)).order_by(Scholarship.name)
    matches = []
    for s in session.scalars(stmt):
        if s.state_code and state and s.state_code != state.strip().upper():
            continue
        if levels and s.levels and not levels.intersection(s.levels):
            continue
        if s.categories and category not in s.categories:
            continue
        if s.genders and gender not in s.genders:
            continue
        if s.max_family_income_inr is not None and family_income_inr is not None \
                and family_income_inr > s.max_family_income_inr:
            continue
        if s.min_marks_percent is not None and marks_percent is not None \
                and marks_percent < s.min_marks_percent:
            continue
        matches.append(s)
    return matches


# ---------------------------------------------------------------- exams


def list_exams(session: Session, level: str | None = None, stream: str | None = None) -> list[Exam]:
    stmt = select(Exam).order_by(Exam.name)
    if level:
        stmt = stmt.where(Exam.level == level)
    return [e for e in session.scalars(stmt) if not stream or not e.streams or stream in e.streams]
