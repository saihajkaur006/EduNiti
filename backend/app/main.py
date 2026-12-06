"""Start the API:  uvicorn app.main:app --reload   (from the backend folder)"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select

from .api import router
from .config import Settings, get_settings
from .db import Database
from .llm import LLMClient, build_providers
from .llm.embeddings import Embedder, build_embedder
from .migrate import upgrade_database
from .models import Document
from .seed import is_empty, load_data
from .services.chat import ChatService
from .services.mailer import Mailer
from .services.recommend import RecommendationService
from .services.search import rebuild_index

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("eduniti")

_NOT_SET = object()


def _in_memory(url: str) -> bool:
    return url in ("sqlite://", "sqlite:///:memory:")


def create_app(settings: Settings | None = None, llm: LLMClient | None = None,
               embedder: Embedder | None | object = _NOT_SET) -> FastAPI:
    """Build the app. Tests pass their own settings, a fake AI client and a fake embedder."""
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        db = Database(settings.database_url)
        if settings.auto_migrate and not _in_memory(settings.database_url):
            upgrade_database(settings.database_url)  # Alembic: bring tables up to date
        else:
            db.create_tables()  # in-memory test databases: create directly, it's faster
        emb = build_embedder(settings) if embedder is _NOT_SET else embedder
        with db.SessionLocal() as session:
            if settings.auto_seed and is_empty(session):
                counts = load_data(session, settings.sample_data_dir)
                session.commit()
                log.info("Loaded sample data: %s", counts)
            if session.scalar(select(func.count()).select_from(Document)) == 0:
                log.info("Search index: %s", rebuild_index(session, emb))
                session.commit()

        client = llm or LLMClient(build_providers(settings), settings.llm_max_attempts)
        if not client.providers:
            log.warning("No AI provider configured: /recommend and /chat will return 503 until one is set in .env")
        app.state.settings = settings
        app.state.db = db
        app.state.llm = client
        app.state.embedder = emb
        app.state.recommender = RecommendationService(client, settings.recommend_cache_size)
        app.state.chat = ChatService(client, emb)
        app.state.mailer = Mailer(settings)
        if not app.state.mailer.sends_real_email:
            log.info("No SMTP server set: password reset emails are written to this log instead")
        yield
        db.engine.dispose()

    app = FastAPI(
        title=settings.app_name,
        version="0.2.0",
        description="Career, college and scholarship guidance for Indian students after Class 10 and 12.",
        lifespan=lifespan,
    )
    # allow_credentials lets the sign-in cookie travel when the website runs on another address
    # than the API. The origins are listed one by one, never "*".
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])
    app.include_router(router)
    return app


app = create_app()
