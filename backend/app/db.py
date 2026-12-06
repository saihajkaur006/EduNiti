"""Database connection. Works with SQLite (local) and PostgreSQL (e.g. Neon)."""
import ssl

from sqlalchemy import URL, Engine, create_engine, event, make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    pass


def postgres_url(url: str) -> tuple[URL, bool]:
    """Turn a provider's 'postgresql://...?sslmode=require' URL into one for pg8000.

    pg8000 is a pure-Python driver (no compiled files, so Windows Smart App Control
    cannot block it). It takes SSL as a Python setting instead of URL options, so
    sslmode / channel_binding are removed from the URL and returned as a flag.
    """
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    u = make_url(url).set(drivername="postgresql+pg8000")
    query = dict(u.query)
    sslmode = query.pop("sslmode", None)
    query.pop("channel_binding", None)
    use_ssl = sslmode not in (None, "disable", "allow", "prefer")
    return u.set(query=query), use_ssl


def _treat_network_errors_as_disconnects(context) -> None:
    """pg8000 reports a connection the server closed as InterfaceError("network error"), which
    SQLAlchemy does not recognise. Marking it as a disconnect makes the pre-ping reconnect
    quietly instead of failing the request."""
    err = context.original_exception
    if type(err).__name__ in ("InterfaceError", "ConnectionResetError") and (
            "network error" in str(err) or isinstance(err, ConnectionResetError)):
        context.is_disconnect = True


def make_engine(url: str) -> Engine:
    if url.startswith("sqlite"):
        kwargs: dict = {"connect_args": {"check_same_thread": False}}
        if url in ("sqlite://", "sqlite:///:memory:"):
            kwargs["poolclass"] = StaticPool  # one shared in-memory database (tests)
        return create_engine(url, **kwargs)
    if url.startswith(("postgres://", "postgresql")):
        pg_url, use_ssl = postgres_url(url)
        connect_args = {"ssl_context": ssl.create_default_context()} if use_ssl else {}
        # Hosted databases (Neon) close idle connections. pool_recycle replaces pooled
        # connections before that happens; pool_pre_ping checks each one before use.
        engine = create_engine(pg_url, connect_args=connect_args, pool_pre_ping=True, pool_recycle=240)
        event.listen(engine, "handle_error", _treat_network_errors_as_disconnects)
        return engine
    return create_engine(url, pool_pre_ping=True)


class Database:
    def __init__(self, url: str):
        self.engine = make_engine(url)
        self.SessionLocal = sessionmaker(self.engine, expire_on_commit=False)

    def create_tables(self) -> None:
        from . import models  # noqa: F401  (registers the tables)

        Base.metadata.create_all(self.engine)
