"""Search index for the chat (the "R" in RAG: retrieval).

1. build_documents(): turns every college, scholarship, exam and career into one short text.
2. rebuild_index(): stores those texts in the `documents` table and, if an embedder is
   configured, their embedding vectors. Texts that did not change are not re-embedded.
3. search(): finds the texts closest in meaning to a question (vector search). If embeddings
   are unavailable it falls back to keyword search, so the chat keeps working. When the question
   names a district or city ("medical college in Lucknow"), colleges there come first, because
   meaning-based search does not weigh place names well.
"""
import hashlib
import logging
import re

from sqlalchemy import cast, literal, or_, select
from sqlalchemy.orm import Session, defer, selectinload

from ..llm.client import ProviderError
from ..llm.embeddings import Embedder
from ..models import Career, District, Document, Exam, Institution, Ranking, Scholarship, State
from ..vector import EMBEDDING_DIM, PgVector, cosine_similarity, to_vector_literal

log = logging.getLogger(__name__)

STOPWORDS = {
    "the", "and", "for", "are", "can", "what", "which", "how", "who", "with", "from", "that", "this",
    "there", "any", "about", "you", "your", "get", "after", "best", "does", "tell", "want", "need",
    "give", "list", "some", "all", "have", "has", "will", "into", "should", "would", "near",
}


def _join(items) -> str:
    return ", ".join(str(i) for i in items if i)


# ---------------------------------------------------------------- building texts


LEVEL_LABEL = {"ug": "degree after Class 12", "diploma": "diploma after Class 10",
               "diploma12": "diploma after Class 12", "pg": "postgraduate", "certificate": "certificate"}
INDEX_MIN_PROMINENCE = 2  # universities and national institutes


def build_documents(session: Session) -> list[Document]:
    states = {s.code: s.name for s in session.scalars(select(State))}
    docs: list[Document] = []

    # Only universities and national institutes (and hand-made sample rows) are indexed for
    # chat: all 73,000 institutions would use up the free embedding quota. Colleges are
    # found through the college search and the advice instead.
    ranked = select(Ranking.id).where(Ranking.institution_id == Institution.id).exists()
    indexed = or_(Institution.is_sample.is_(True), Institution.prominence >= INDEX_MIN_PROMINENCE, ranked)
    for inst in session.scalars(select(Institution).where(indexed).options(
            selectinload(Institution.programs), selectinload(Institution.district),
            selectinload(Institution.rankings))):
        courses = "; ".join(
            f"{p.name} ({LEVEL_LABEL.get(p.level, p.level)}, {p.stream}"
            + (f", {p.duration_years:g} years" if p.duration_years else "")
            + (f", about Rs {p.approx_annual_fee_inr} a year" if p.approx_annual_fee_inr else "") + ")"
            for p in inst.programs)
        place = _join([inst.district.name if inst.district else None, states.get(inst.state_code)])
        ranks = "; ".join(f"{r.source} {r.year} {r.category} rank {r.label}" for r in inst.rankings)
        estimated = " (estimated from the type of institution)" if any(p.estimated for p in inst.programs) else ""
        owner = "" if inst.ownership == "unknown" else inst.ownership.replace('_', '-') + " "
        text = (f"{inst.name} is a {owner}{inst.kind.replace('_', ' ')} in {place}. "
                f"Courses: {courses or 'not listed'}{estimated}." + (f" Ranked: {ranks}." if ranks else ""))
        docs.append(Document(id=f"college:{inst.id}", kind="college", ref_id=inst.id, state_code=inst.state_code,
                             title=inst.name, text=text, url=inst.website))

    for s in session.scalars(select(Scholarship)):
        parts = [f"{s.name}, a {s.scope} government scholarship by {s.provider}."]
        if s.state_code:
            parts.append(f"Only for students from {states.get(s.state_code, s.state_code)}.")
        if s.levels:
            parts.append(f"For students studying: {_join(s.levels)}.")
        if s.categories:
            parts.append(f"For categories: {_join(c.upper() for c in s.categories)}.")
        if s.genders:
            parts.append(f"For: {_join(s.genders)} students.")
        if s.max_family_income_inr:
            parts.append(f"Family income up to Rs {s.max_family_income_inr} a year.")
        if s.min_marks_percent:
            parts.append(f"Minimum marks: {s.min_marks_percent:g}%.")
        parts += [s.eligibility_note or "", s.benefit or "", f"How to apply: {s.application_window}." if s.application_window else ""]
        docs.append(Document(id=f"scholarship:{s.id}", kind="scholarship", ref_id=s.id, state_code=s.state_code,
                             title=s.name, text=" ".join(p for p in parts if p), url=s.official_url))

    for e in session.scalars(select(Exam)):
        when = "after Class 12" if e.level == "after_12" else "after Class 10"
        text = (f"{e.name} is an entrance exam conducted by {e.conducting_body} for admission {when}. "
                f"Streams: {_join(e.streams) or 'any'}.")
        docs.append(Document(id=f"exam:{e.id}", kind="exam", ref_id=e.id, state_code=None,
                             title=e.name, text=text, url=e.official_url))

    for c in session.scalars(select(Career)):
        text = (f"Career: {c.name}. {c.description or ''} RIASEC code {c.riasec}. "
                f"Class 12 streams: {_join(c.streams) or 'any'}. Related courses: {_join(c.course_keywords)}. "
                f"Entrance exams: {_join(c.exam_ids) or 'none listed'}.")
        docs.append(Document(id=f"career:{c.id}", kind="career", ref_id=c.id, state_code=None,
                             title=c.name, text=text, url=None))
    return docs


def _hash(text: str, model: str) -> str:
    return hashlib.sha256(f"{model}|{text}".encode()).hexdigest()


EMBED_NOW_LIMIT = 200  # more than this is left to embed_missing(), which commits as it goes


def rebuild_index(session: Session, embedder: Embedder | None,
                  embed_limit: int = EMBED_NOW_LIMIT) -> dict[str, int]:
    """Bring the documents table in line with the catalogue. Returns counts.
    Large batches of new texts are not embedded here (that can take many minutes on a free
    plan): call embed_missing() afterwards."""
    model = embedder.model if embedder else "none"
    fresh = {d.id: d for d in build_documents(session)}
    existing = {d.id: d for d in session.scalars(select(Document))}

    removed = 0
    for doc_id in set(existing) - set(fresh):
        session.delete(existing.pop(doc_id))
        removed += 1

    to_embed: list[Document] = []
    for doc_id, new in fresh.items():
        new.content_hash = _hash(new.text, model)
        old = existing.get(doc_id)
        if old is None:
            session.add(new)
            to_embed.append(new)
        elif old.content_hash != new.content_hash or (embedder and old.embedding is None):
            for attr in ("kind", "ref_id", "state_code", "title", "text", "url", "content_hash"):
                setattr(old, attr, getattr(new, attr))
            old.embedding = None
            to_embed.append(old)

    embedded = 0
    if embedder and len(to_embed) > embed_limit:
        log.info("%d documents need embeddings; they are added by embed_missing()", len(to_embed))
    elif embedder and to_embed:
        try:
            vectors = embedder.embed([f"{d.title}. {d.text}" for d in to_embed])
            for doc, vec in zip(to_embed, vectors):
                doc.embedding = vec
            embedded = len(to_embed)
        except ProviderError as e:
            log.warning("Could not embed %d documents (%s); keyword search will be used", len(to_embed), e)
    session.flush()
    return {"documents": len(fresh), "changed": len(to_embed), "embedded": embedded, "removed": removed}


def embed_missing(session_factory, embedder: Embedder, batch: int = 60, progress=None) -> int:
    """Embed documents that have no vector yet. No database connection is held while the
    provider is called (that can take a minute on a free plan, and hosted databases drop
    idle connections): read a batch, close, embed, then write with a fresh connection.
    Each batch is committed, so the work is never lost and the function is safe to re-run."""
    from sqlalchemy.exc import DBAPIError

    done = 0
    while True:
        with session_factory() as session:
            todo = [(d.id, f"{d.title}. {d.text}") for d in session.scalars(
                select(Document).where(Document.embedding.is_(None)).order_by(Document.id).limit(batch))]
        if not todo:
            return done
        vectors = embedder.embed([text for _, text in todo])
        for attempt in (1, 2):
            try:
                with session_factory() as session:
                    by_id = dict(zip((doc_id for doc_id, _ in todo), vectors))
                    for doc in session.scalars(select(Document).where(Document.id.in_(list(by_id)))):
                        doc.embedding = by_id[doc.id]
                    session.commit()
                break
            except DBAPIError:
                if attempt == 2:
                    raise
                log.warning("Database connection dropped while saving embeddings; retrying once")
        done += len(todo)
        if progress:
            progress(done)


# ---------------------------------------------------------------- searching


def _state_filter(stmt, state: str | None):
    if state:
        return stmt.where((Document.state_code.is_(None)) | (Document.state_code == state))
    return stmt


_places: dict[str, set[str]] = {}  # database url -> lower-case district names


def places_in(session: Session, query: str) -> list[str]:
    """District names (Lucknow, Pune, South Delhi...) mentioned in the question."""
    key = str(session.get_bind().url)
    if key not in _places:
        _places[key] = {n.lower() for n in session.scalars(select(District.name)) if n and len(n) > 2}
    q = " " + " ".join(re.findall(r"[a-z0-9]+", query.lower())) + " "
    return sorted(p for p in _places[key] if f" {p} " in q)


def keyword_search(session: Session, query: str, state: str | None, k: int,
                   places: list[str] | None = None) -> list[Document]:
    terms = [w for w in re.findall(r"[a-z0-9]+", query.lower()) if len(w) > 2 and w not in STOPWORDS]
    if not terms:
        return []
    stmt = _state_filter(select(Document), state).options(defer(Document.embedding))
    if places:  # only colleges in the named places
        stmt = stmt.where(Document.kind == "college", or_(*[Document.text.ilike(f"% in {p}%") for p in places]))
    scored = []
    for doc in session.scalars(stmt):
        title, text = doc.title.lower(), doc.text.lower()
        score = sum(3 if t in title else 1 if t in text else 0 for t in set(terms))
        if places and score:
            score += 2 if " ranked: " in text else 0  # NIRF-ranked colleges first
        if score:
            scored.append((score, doc))
    scored.sort(key=lambda s: (-s[0], s[1].id))
    return [d for _, d in scored[:k]]


def vector_search(session: Session, query_vec: list[float], state: str | None, k: int) -> list[Document]:
    stmt = _state_filter(select(Document).where(Document.embedding.is_not(None)), state)
    if session.get_bind().dialect.name == "postgresql":
        # pgvector does the work in the database: <=> is cosine distance (smaller = closer).
        q = cast(literal(to_vector_literal(query_vec)), PgVector(EMBEDDING_DIM))
        return list(session.scalars(stmt.order_by(Document.embedding.op("<=>")(q)).limit(k)))
    docs = list(session.scalars(stmt))
    docs.sort(key=lambda d: -cosine_similarity(query_vec, d.embedding))
    return docs[:k]


def search(session: Session, query: str, embedder: Embedder | None, state: str | None = None,
           k: int = 6) -> tuple[list[Document], str]:
    """Returns (documents, method) where method is "vector", "keyword" or "none"."""
    places = places_in(session, query)
    local = keyword_search(session, query, state, k // 2 + 1, places) if places else []
    if embedder is not None:
        has_vectors = session.scalar(select(Document.id).where(Document.embedding.is_not(None)).limit(1))
        if has_vectors:
            try:
                quick = getattr(embedder, "embed_query", None)  # never waits on a rate limit
                qvec = quick(query) if quick else embedder.embed([query])[0]
                found = vector_search(session, qvec, state, k)
                seen = {d.id for d in local}
                return (local + [d for d in found if d.id not in seen])[:k], "vector"
            except ProviderError as e:
                log.warning("Vector search unavailable (%s); using keyword search", e)
    if local:
        seen = {d.id for d in local}
        return (local + [d for d in keyword_search(session, query, state, k) if d.id not in seen])[:k], "keyword"
    docs = keyword_search(session, query, state, k)
    return docs, ("keyword" if docs else "none")
