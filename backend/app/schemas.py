"""Request and response shapes for the API, and the formats the AI must answer in."""
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator, model_validator

Stream = Literal["science", "commerce", "arts", "vocational"]
Category = Literal["general", "ews", "obc", "sc", "st", "minority"]
Gender = Literal["female", "male", "other"]
Language = Literal["en", "hi"]
RIASEC = ("R", "I", "A", "S", "E", "C")


# ---------------------------------------------------------------- student input


class AptitudeScores(BaseModel):
    """0-10 scores. Filled automatically from the quiz's RIASEC scores when those are given."""

    analytical: int = Field(5, ge=0, le=10)
    creative: int = Field(5, ge=0, le=10)
    people: int = Field(5, ge=0, le=10)
    practical: int = Field(5, ge=0, le=10)

    @classmethod
    def from_riasec(cls, scores: dict[str, float]) -> "AptitudeScores":
        """RIASEC percentages -> 0-10 aptitude estimate."""
        g = lambda k: scores.get(k, 50) / 10  # noqa: E731
        return cls(
            analytical=round(0.7 * g("I") + 0.3 * g("C")),
            creative=round(g("A")),
            people=round(0.6 * g("S") + 0.4 * g("E")),
            practical=round(g("R")),
        )


# Fields the AI is allowed to see. Category, gender, income and budget are never sent to it.
AI_VISIBLE_FIELDS = {
    "class_level", "district", "interests", "aptitude", "riasec",
    "current_stream", "preferred_stream", "marks",
}


class StudentProfile(BaseModel):
    class_level: Literal["10", "12"] = Field(description="The class the student has just finished")
    state: str = Field(min_length=2, max_length=8, description="State code, e.g. JK or DL")
    district: str | None = Field(None, description="District name, e.g. Baramulla")
    interests: list[str] = Field(default_factory=list, examples=[["finance", "business"]])
    aptitude: AptitudeScores = Field(default_factory=AptitudeScores)
    riasec: dict[str, float] | None = Field(
        None, description="Scores 0-100 for R, I, A, S, E, C from POST /quiz/score"
    )
    current_stream: Stream | None = Field(None, description="Class 12 students only")
    preferred_stream: Stream | None = None
    marks: dict[str, float] = Field(default_factory=dict, description="Subject -> percent")
    language: Language = "en"

    # Optional and private: used only by our own rules, never sent to the AI.
    category: Category | None = None
    gender: Gender | None = None
    family_income_inr: int | None = Field(None, ge=0, description="Yearly family income in rupees")
    max_annual_fee_inr: int | None = Field(None, ge=0, description="Highest yearly fee the family can pay")

    @field_validator("state")
    @classmethod
    def _upper_state(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("interests")
    @classmethod
    def _clean_interests(cls, v: list[str]) -> list[str]:
        return [i.strip() for i in v if i and i.strip()][:10]

    @field_validator("marks")
    @classmethod
    def _marks_in_range(cls, v: dict[str, float]) -> dict[str, float]:
        for subject, value in v.items():
            if not 0 <= value <= 100:
                raise ValueError(f"marks for {subject!r} must be between 0 and 100")
        return v

    @field_validator("riasec")
    @classmethod
    def _riasec_valid(cls, v: dict[str, float] | None) -> dict[str, float] | None:
        if v is None:
            return v
        v = {k.strip().upper(): float(s) for k, s in v.items()}
        if set(v) != set(RIASEC):
            raise ValueError("riasec needs exactly the keys R, I, A, S, E, C")
        if any(not 0 <= s <= 100 for s in v.values()):
            raise ValueError("riasec scores must be between 0 and 100")
        return v

    @model_validator(mode="after")
    def _aptitude_from_quiz(self) -> "StudentProfile":
        if self.riasec and "aptitude" not in self.model_fields_set:
            self.aptitude = AptitudeScores.from_riasec(self.riasec)
        return self

    @property
    def average_marks(self) -> float | None:
        return round(sum(self.marks.values()) / len(self.marks), 1) if self.marks else None

    def for_ai(self) -> dict:
        return self.model_dump(include=AI_VISIBLE_FIELDS, exclude_none=True)


# ---------------------------------------------------------------- quiz


class QuizQuestion(BaseModel):
    id: str
    text: str


class QuizOut(BaseModel):
    instructions: str
    scale: dict[int, str]
    questions: list[QuizQuestion]


class QuizAnswers(BaseModel):
    answers: dict[str, int] = Field(description="Question id -> 1 (strongly disagree) to 5 (strongly agree)")

    @field_validator("answers")
    @classmethod
    def _in_scale(cls, v: dict[str, int]) -> dict[str, int]:
        bad = [q for q, a in v.items() if not 1 <= a <= 5]
        if bad:
            raise ValueError(f"answers must be 1-5; check {bad}")
        return v


class RiasecType(BaseModel):
    code: str
    name: str
    description: str
    score: float


class QuizResult(BaseModel):
    scores: dict[str, float] = Field(description="R, I, A, S, E, C from 0 to 100")
    top_code: str = Field(description="The 3 strongest types, e.g. 'IRC' (your Holland code)")
    top_types: list[RiasecType]
    aptitude: AptitudeScores
    suggested_streams: list[str]
    answered: int


# ---------------------------------------------------------------- AI answer formats


class RoadmapStep(BaseModel):
    title: str
    detail: str


class AICareer(BaseModel):
    career_id: str
    fit_reason: str
    roadmap: list[RoadmapStep] = Field(min_length=1, max_length=6)
    exam_ids: list[str] = Field(default_factory=list)
    starter_roles: list[str] = Field(default_factory=list)


class AIRecommendation(BaseModel):
    """What the AI must return for /recommend. Anything else fails validation and is retried."""

    model_config = ConfigDict(extra="ignore")

    recommended_path: str = Field(min_length=2)
    confidence: float = Field(ge=0, le=1)
    rationale: list[str] = Field(min_length=1, max_length=5)
    careers: list[AICareer] = Field(min_length=2, max_length=3)
    college_ids: list[str] = Field(default_factory=list)
    next_steps_2_weeks: list[str] = Field(default_factory=list)
    next_steps_3_months: list[str] = Field(default_factory=list)

    @field_validator("careers")
    @classmethod
    def _careers_from_facts(cls, v: list[AICareer], info: ValidationInfo) -> list[AICareer]:
        ids = [c.career_id for c in v]
        if len(set(ids)) != len(ids):
            raise ValueError("each career_id may appear only once")
        offered = (info.context or {}).get("career_ids")
        if offered is not None:
            unknown = [i for i in ids if i not in offered]
            if unknown:
                raise ValueError(f"career_id must be one of FACTS.careers; not offered: {unknown}")
        return v


class AIChatAnswer(BaseModel):
    """What the AI must return for /chat."""

    model_config = ConfigDict(extra="ignore")

    answer: str = Field(min_length=1)
    source_ids: list[str] = Field(default_factory=list)
    follow_up_questions: list[str] = Field(default_factory=list, max_length=3)


# ---------------------------------------------------------------- API output


class SourceOut(BaseModel):
    title: str
    url: str | None
    last_checked: date | None


class ProgramOut(BaseModel):
    name: str
    level: str
    stream: str
    duration_years: float | None
    approx_annual_fee_inr: int | None
    estimated: bool = False
    fee_source_url: str | None = None  # the official fee document, when the fee is known
    fee_note: str | None = None  # "official" or "iit_rate", plus "income_waiver" when the document states one


class MatchInfo(BaseModel):
    score: int = Field(description="0-100, higher is a better fit")
    reasons: list[str]


class RankingOut(BaseModel):
    source: str
    year: int
    category: str
    label: str


class CollegeOut(BaseModel):
    id: str
    name: str
    state_code: str
    district: str | None
    kind: str
    ownership: str
    admits: Literal["all", "women", "men"] = "all"
    website: str | None
    programs: list[ProgramOut]
    rankings: list[RankingOut] = []
    source: SourceOut | None
    is_sample: bool
    match: MatchInfo | None = None


class ScholarshipOut(BaseModel):
    id: str
    name: str
    provider: str
    scope: str
    state_code: str | None
    levels: list[str]
    categories: list[str]
    genders: list[str]
    max_family_income_inr: int | None
    min_marks_percent: float | None
    eligibility_note: str | None
    benefit: str | None
    application_window: str | None
    official_url: str | None
    source: SourceOut | None
    is_sample: bool


class ScholarshipQuery(BaseModel):
    state: str | None = None
    level: Literal["class11", "diploma", "ug", "pg"] | None = None
    category: Category | None = None
    gender: Gender | None = None
    family_income_inr: int | None = Field(None, ge=0)
    marks_percent: float | None = Field(None, ge=0, le=100)


class ExamOut(BaseModel):
    id: str
    name: str
    conducting_body: str
    level: str
    streams: list[str]
    official_url: str | None
    is_sample: bool


class CareerOut(BaseModel):
    id: str
    name: str
    riasec: str
    streams: list[str]
    exam_ids: list[str]
    description: str | None
    is_sample: bool
    match: MatchInfo | None = None


class StateOut(BaseModel):
    code: str
    name: str
    districts: list[str]


class CareerResult(BaseModel):
    career_id: str
    name: str
    riasec: str
    match_score: int
    fit_reason: str
    roadmap: list[RoadmapStep]
    exam_ids: list[str]
    starter_roles: list[str]


class RecommendationMeta(BaseModel):
    provider: str
    model: str
    attempts: int
    cached: bool = False
    dropped_ids: list[str] = Field(
        default_factory=list, description="IDs the AI made up or picked outside the facts; removed"
    )


class RecommendationResponse(BaseModel):
    mode: Literal["class10", "class12"]
    state_code: str
    state_name: str
    district: str | None
    recommended_path: str
    confidence: float
    rationale: list[str]
    careers: list[CareerResult]
    colleges: list[CollegeOut]
    scholarships: list[ScholarshipOut]
    exams: list[ExamOut]
    next_steps_2_weeks: list[str]
    next_steps_3_months: list[str]
    disclaimers: list[str]
    meta: RecommendationMeta


# ---------------------------------------------------------------- chat


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=2000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    state: str | None = Field(None, description="Limit state-specific results to this state code")
    language: Language = "en"
    history: list[ChatTurn] = Field(default_factory=list, max_length=6, description="Earlier turns, oldest first")

    @field_validator("state")
    @classmethod
    def _upper_state(cls, v: str | None) -> str | None:
        return v.strip().upper() if v else v


class ChatSource(BaseModel):
    id: str
    kind: str
    title: str
    url: str | None


class ChatMeta(BaseModel):
    provider: str | None
    model: str | None
    attempts: int
    search: Literal["vector", "keyword", "none"]
    dropped_ids: list[str] = Field(default_factory=list)


class ChatResponse(BaseModel):
    answer: str
    sources: list[ChatSource]
    follow_up_questions: list[str]
    disclaimers: list[str]
    meta: ChatMeta


# ---------------------------------------------------------------- accounts

EMAIL_PATTERN = r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$"


class SignupIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    email: str = Field(max_length=254, pattern=EMAIL_PATTERN)
    password: str = Field(min_length=8, max_length=128, description="At least 8 characters")

    @field_validator("name")
    @classmethod
    def name_has_letters(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Enter your name.")
        return v


class LoginIn(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)


class ForgotIn(BaseModel):
    email: str = Field(max_length=254)
    lang: Literal["en", "hi"] = "en"  # language of the email


class ResetIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    password: str = Field(min_length=8, max_length=128, description="At least 8 characters")


class PasswordChangeIn(BaseModel):
    current_password: str = Field("", max_length=128)  # may be empty only when the account has no password
    new_password: str = Field(min_length=8, max_length=128, description="At least 8 characters")


class UserOut(BaseModel):
    name: str
    email: str
    created_at: datetime
    quiz_result: QuizResult | None = None
    has_password: bool = True  # False for accounts made with Google that have not set one
    google: bool = False  # signs in with Google


class GoogleIn(BaseModel):
    credential: str = Field(min_length=20, max_length=4096, description="The ID token from Google's button")


class AuthConfig(BaseModel):
    google_client_id: str | None


# ---------------------------------------------------------------- saved items


class StreamFinderResult(BaseModel):
    """The Stream Finder's result as the website computes it (no private details)."""

    pts: dict[Stream, float]
    why: list[tuple[str, Stream, float]] = Field(default_factory=list, max_length=40)
    order: list[Stream] = Field(max_length=4)
    max: float
    dream: str = Field("", max_length=200)
    marks: str = Field("", max_length=40)
    at: int


class SavedItemOut(BaseModel):
    id: int
    kind: Literal["college", "advice", "stream"]
    ref: str
    title: str
    data: dict | None = None
    college: CollegeOut | None = None  # filled for saved colleges
    created_at: datetime
