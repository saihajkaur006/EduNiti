"""Database tables.

Every fact a student sees (college, scholarship, exam) is stored here with a
source and a "last checked" date, so the AI never has to invent one.
"""
from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base
from .vector import EMBEDDING_DIM, Embedding


class State(Base):
    __tablename__ = "states"

    code: Mapped[str] = mapped_column(String(8), primary_key=True)  # e.g. "JK", "DL"
    name: Mapped[str] = mapped_column(String(100), unique=True)

    districts: Mapped[list["District"]] = relationship(
        back_populates="state", order_by="District.name"
    )


class District(Base):
    __tablename__ = "districts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # e.g. "jk-baramulla"
    state_code: Mapped[str] = mapped_column(ForeignKey("states.code"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    lat: Mapped[float | None] = mapped_column(Float)  # approximate centre, for distance
    lon: Mapped[float | None] = mapped_column(Float)

    state: Mapped[State] = relationship(back_populates="districts")


class Source(Base):
    """Where a fact came from, and when someone last checked it."""

    __tablename__ = "sources"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    url: Mapped[str | None] = mapped_column(String(500))
    last_checked: Mapped[date | None] = mapped_column(Date)


class Institution(Base):
    __tablename__ = "institutions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    state_code: Mapped[str] = mapped_column(ForeignKey("states.code"), index=True)
    district_id: Mapped[str | None] = mapped_column(ForeignKey("districts.id"), index=True)
    kind: Mapped[str] = mapped_column(String(40))  # degree_college, engineering_college, polytechnic, iti, university
    ownership: Mapped[str] = mapped_column(String(20))  # government, government_aided, private
    # Who can enrol: all (co-ed), women (women-only college) or men (men-only college).
    admits: Mapped[str] = mapped_column(String(10), default="all", server_default="all")
    # Ordering signal until rankings exist: 3 national institutes, 2 universities,
    # 1 autonomous or university colleges, 0 others.
    prominence: Mapped[int] = mapped_column(Integer, default=0, server_default="0", index=True)
    website: Mapped[str | None] = mapped_column(String(300))
    source_id: Mapped[str | None] = mapped_column(ForeignKey("sources.id"))
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True)

    district: Mapped[District | None] = relationship()
    source: Mapped[Source | None] = relationship()
    programs: Mapped[list["Program"]] = relationship(
        back_populates="institution", cascade="all, delete-orphan", order_by="Program.name"
    )
    rankings: Mapped[list["Ranking"]] = relationship(cascade="all, delete-orphan", order_by="Ranking.rank")


class Program(Base):
    """A course offered by an institution, e.g. B.Com or Diploma in Civil Engineering."""

    __tablename__ = "programs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    level: Mapped[str] = mapped_column(String(20))  # certificate, diploma, ug, pg
    stream: Mapped[str] = mapped_column(String(20))  # science, commerce, arts, vocational, any
    duration_years: Mapped[float | None] = mapped_column(Float)
    approx_annual_fee_inr: Mapped[int | None] = mapped_column(Integer)
    # Where the fee comes from (an official fee document) and how: see app/fees.py.
    fee_source_url: Mapped[str | None] = mapped_column(String(300))
    fee_note: Mapped[str | None] = mapped_column(String(40))  # e.g. "official;income_waiver"

    # True when the course is inferred from the institution's type, not listed by it.
    estimated: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    institution: Mapped[Institution] = relationship(back_populates="programs")


class Ranking(Base):
    """A national ranking of an institution, e.g. NIRF 2025, Engineering, rank 3."""

    __tablename__ = "rankings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    source: Mapped[str] = mapped_column(String(20))  # NIRF
    year: Mapped[int] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(30))  # Overall, Engineering, College, ...
    rank: Mapped[int] = mapped_column(Integer, index=True)  # exact rank, or the top of a band (101)
    label: Mapped[str] = mapped_column(String(20))  # "3" or "101-150"
    score: Mapped[float | None] = mapped_column(Float)


class Scholarship(Base):
    """A scholarship scheme with its eligibility rules stored as fields.

    Empty lists mean "no restriction" (e.g. categories=[] is open to every category).
    """

    __tablename__ = "scholarships"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(300))
    provider: Mapped[str] = mapped_column(String(200))
    scope: Mapped[str] = mapped_column(String(20), default="central")  # central or state
    state_code: Mapped[str | None] = mapped_column(ForeignKey("states.code"))  # only students from this state
    levels: Mapped[list[str]] = mapped_column(JSON, default=list)  # class11, diploma, ug, pg
    categories: Mapped[list[str]] = mapped_column(JSON, default=list)  # general, ews, obc, sc, st, minority
    genders: Mapped[list[str]] = mapped_column(JSON, default=list)  # female, male, other
    max_family_income_inr: Mapped[int | None] = mapped_column(Integer)
    min_marks_percent: Mapped[float | None] = mapped_column(Float)
    eligibility_note: Mapped[str | None] = mapped_column(Text)
    benefit: Mapped[str | None] = mapped_column(Text)
    application_window: Mapped[str | None] = mapped_column(String(200))
    official_url: Mapped[str | None] = mapped_column(String(300))
    source_id: Mapped[str | None] = mapped_column(ForeignKey("sources.id"))
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True)

    source: Mapped[Source | None] = relationship()


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    conducting_body: Mapped[str] = mapped_column(String(200))
    level: Mapped[str] = mapped_column(String(20))  # after_10 or after_12
    streams: Mapped[list[str]] = mapped_column(JSON, default=list)  # empty = any stream
    official_url: Mapped[str | None] = mapped_column(String(300))
    source_id: Mapped[str | None] = mapped_column(ForeignKey("sources.id"))
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True)

    source: Mapped[Source | None] = relationship()


class Career(Base):
    """A career with its RIASEC personality code, used to rank careers for a student.

    riasec is up to 3 letters, strongest first, e.g. "IRC" = Investigative, Realistic, Conventional.
    """

    __tablename__ = "careers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    riasec: Mapped[str] = mapped_column(String(3))
    streams: Mapped[list[str]] = mapped_column(JSON, default=list)  # Class 12 streams that lead here
    course_keywords: Mapped[list[str]] = mapped_column(JSON, default=list)  # matched against course names
    exam_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    description: Mapped[str | None] = mapped_column(Text)
    source_id: Mapped[str | None] = mapped_column(ForeignKey("sources.id"))
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True)


class Document(Base):
    """Search index for the chat: one text per college, scholarship, exam or career.

    Built from the tables above by services/search.py. `embedding` is filled when an
    embedding provider is configured; otherwise keyword search is used.
    """

    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)  # e.g. "college:gdc-baramulla"
    kind: Mapped[str] = mapped_column(String(20), index=True)  # college, scholarship, exam, career
    ref_id: Mapped[str] = mapped_column(String(64))
    state_code: Mapped[str | None] = mapped_column(String(8), index=True)  # None = all of India
    title: Mapped[str] = mapped_column(String(300))
    text: Mapped[str] = mapped_column(Text)
    url: Mapped[str | None] = mapped_column(String(300))
    content_hash: Mapped[str] = mapped_column(String(64))  # re-embed only when the text changes
    embedding: Mapped[list[float] | None] = mapped_column(Embedding(EMBEDDING_DIM))


class User(Base):
    """A student account. Only a scrypt hash of the password is stored, never the password."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # stored in lower case
    name: Mapped[str] = mapped_column(String(60))
    password_hash: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # The latest Interest Profile result, so it follows the student to any device. No private details.
    quiz_result: Mapped[dict | None] = mapped_column(JSON)
    # Google's id for the person, when they signed in with Google. Accounts made only with Google
    # have password_hash "none" (no password works) until they set one.
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True)

    sessions: Mapped[list["AuthSession"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    saved: Mapped[list["SavedItem"]] = relationship(cascade="all, delete-orphan", order_by="SavedItem.created_at.desc()")


class AuthSession(Base):
    """A signed-in browser. The cookie holds a random token; only its SHA-256 hash is stored here,
    so a copy of the database cannot be used to sign in."""

    __tablename__ = "auth_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)

    user: Mapped[User] = relationship(back_populates="sessions")


class PasswordReset(Base):
    """A one-time "forgot password" link. Like sign-ins, only the SHA-256 hash of the token is stored.
    Short-lived, and deleted as soon as it is used."""

    __tablename__ = "password_resets"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SavedItem(Base):
    """Something a student chose to keep in their account: a favourite college, a piece of
    advice, or their Stream Finder result. Deleted with the account."""

    __tablename__ = "saved_items"
    __table_args__ = (UniqueConstraint("user_id", "kind", "ref", name="uq_saved_items_user_kind_ref"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # college, advice, stream
    ref: Mapped[str] = mapped_column(String(64))  # college id, an advice number, or "latest"
    title: Mapped[str] = mapped_column(String(200))
    data: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
