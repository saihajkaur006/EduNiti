"""Database migrations with Alembic.

A migration is a small script that changes the tables (add a table, add a column...).
Alembic records which migrations a database already has, so every copy of the database
(your laptop, Neon, a teammate's) can be brought to the same shape safely.

Run from the backend folder:
    python -m app.migrate                       # apply all new migrations ("upgrade head")
    python -m app.migrate current               # show the database's current version
    python -m app.migrate revision -m "add x"   # create a new migration from changes in models.py

Use this instead of the plain `alembic` command: importing `app` first applies the
Windows Smart App Control workaround before SQLAlchemy loads.
"""
import argparse

from alembic import command
from alembic.config import Config

from .config import BACKEND_DIR, get_settings


def alembic_config(database_url: str) -> Config:
    cfg = Config()
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    cfg.attributes["database_url"] = database_url
    return cfg


def upgrade_database(database_url: str) -> None:
    command.upgrade(alembic_config(database_url), "head")


def main() -> None:
    parser = argparse.ArgumentParser(description="EduNiti database migrations")
    parser.add_argument("action", nargs="?", default="upgrade", choices=["upgrade", "current", "history", "revision"])
    parser.add_argument("-m", "--message", default="schema change")
    parser.add_argument("--rev-id", default=None)
    parser.add_argument("--database-url", default=None, help="defaults to DATABASE_URL from .env")
    args = parser.parse_args()

    cfg = alembic_config(args.database_url or get_settings().database_url)
    if args.action == "upgrade":
        command.upgrade(cfg, "head")
    elif args.action == "current":
        command.current(cfg, verbose=True)
    elif args.action == "history":
        command.history(cfg)
    else:
        command.revision(cfg, message=args.message, autogenerate=True, rev_id=args.rev_id)


if __name__ == "__main__":
    main()
