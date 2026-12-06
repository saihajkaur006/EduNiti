"""Add missing embedding vectors to the chat search index, then stop.

Safe to run any time and to re-run: each batch is saved as it is done, so a run that hits the
provider's free daily limit simply continues from where it stopped the next day.

Run:  python -m app.embed
"""
from .config import get_settings
from .db import Database
from .llm.embeddings import build_embedder
from .llm.client import ProviderError
from .services.search import embed_missing


def main() -> None:
    settings = get_settings()
    embedder = build_embedder(settings)
    if embedder is None:
        print("No embedding provider configured (EMBEDDING_PROVIDER / GEMINI_API_KEY); nothing to do.")
        return
    db = Database(settings.database_url)
    try:
        total = embed_missing(db.SessionLocal, embedder, batch=30,
                              progress=lambda n: print(f"  {n} embedded", flush=True))
        print(f"done: {total} embedded")
    except ProviderError as e:
        print(f"stopped by the provider ({str(e)[:120]}...). Run again later to continue.")


if __name__ == "__main__":
    main()
