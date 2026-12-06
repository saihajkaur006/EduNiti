"""App settings, read from environment variables or the backend/.env file."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "EduNiti API"

    # Database. Default is a local SQLite file; set a PostgreSQL URL (e.g. Neon) to use that instead.
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'eduniti.db').as_posix()}"
    auto_migrate: bool = True  # bring the database tables up to date on startup (Alembic)
    auto_seed: bool = True  # load the sample data into an empty database on startup
    sample_data_dir: Path = BACKEND_DIR / "data" / "sample"
    embedding_per_minute: int = 60  # well under Gemini's free limit of 100 a minute
    india_data_dir: Path = BACKEND_DIR / "data" / "india"  # all-India institutions from AISHE
    quiz_file: Path = BACKEND_DIR / "data" / "quiz" / "riasec.json"

    # Embeddings for the chat search: gemini, ollama, or none (keyword search only).
    # The database column holds 768 numbers, so the model must produce 768.
    embedding_provider: str = "gemini"
    embedding_model: str = "gemini-embedding-001"

    # Websites allowed to call the API from a browser (JSON list in .env).
    cors_origins: list[str] = ["http://localhost:5173"]

    # AI providers, tried in this order until one gives a valid answer.
    # Comma-separated, any of: ollama, groq, gemini, openrouter
    llm_providers: str = "ollama"
    llm_timeout_seconds: float = 45  # a stuck provider gives way to the next one sooner
    llm_max_tokens: int = 4000  # includes reasoning tokens for gpt-oss
    llm_reasoning_effort: str = "low"  # gpt-oss models: low, medium or high
    llm_max_attempts: int = 2  # per provider: first answer + retries when it fails validation
    llm_temperature: float = 0.2

    ollama_base_url: str = "http://localhost:11434/v1"
    ollama_model: str = "llama3.1:8b"
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    openrouter_api_key: str = ""
    openrouter_model: str = ""  # one id, or several comma-separated: OpenRouter tries them in order

    recommend_cache_size: int = 256  # identical AI requests are answered from memory

    # Accounts. The sign-in cookie must be Secure (HTTPS only) in production.
    session_days: int = 30
    cookie_secure: bool = False
    login_attempts: int = 8  # wrong passwords allowed per email and address in login_window_minutes
    login_window_minutes: int = 15

    # "Forgot password" emails. With no SMTP host the email is written to the server log instead
    # (fine for local use). Any SMTP service works, e.g. Brevo, Resend, or Gmail with an app password.
    site_url: str = "http://localhost:5173"  # the website address used in the reset link
    reset_minutes: int = 30  # how long a reset link works
    reset_requests_per_hour: int = 3  # per email and address
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    mail_from: str = "EduNiti <no-reply@eduniti.local>"

    # "Continue with Google". Create an OAuth client (type: Web application) in Google Cloud Console,
    # add the website address under "Authorised JavaScript origins", and put its client ID here.
    # Empty: the Google button is hidden.
    google_client_id: str = ""

    @property
    def provider_order(self) -> list[str]:
        return [p.strip().lower() for p in self.llm_providers.split(",") if p.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
