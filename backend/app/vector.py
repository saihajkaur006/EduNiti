"""A database column type for embedding vectors (lists of numbers that capture meaning).

- PostgreSQL: a real pgvector `vector(768)` column, searched in the database with the
  `<=>` cosine-distance operator.
- SQLite (tests, local file): the numbers are stored as text and compared in Python.

No numpy: its compiled files could be blocked by Windows Smart App Control.
"""
import json
import math

from sqlalchemy import Text
from sqlalchemy.types import TypeDecorator, UserDefinedType

EMBEDDING_DIM = 768


class PgVector(UserDefinedType):
    cache_ok = True

    def __init__(self, dim: int = EMBEDDING_DIM):
        self.dim = dim

    def get_col_spec(self, **kw) -> str:
        return f"vector({self.dim})"


class Embedding(TypeDecorator):
    impl = Text
    cache_ok = True

    def __init__(self, dim: int = EMBEDDING_DIM):
        super().__init__()
        self.dim = dim

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PgVector(self.dim))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value, dialect):
        return None if value is None else to_vector_literal(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, str):
            return [float(x) for x in json.loads(value)]
        return [float(x) for x in value]


def to_vector_literal(vec) -> str:
    """pgvector's text format, e.g. "[0.1,0.25,-0.3]" (also valid JSON)."""
    return "[" + ",".join(repr(float(x)) for x in vec) + "]"


def cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0
