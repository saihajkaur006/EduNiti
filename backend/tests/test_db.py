from app.db import postgres_url


def test_neon_url_is_converted_for_pg8000():
    url, use_ssl = postgres_url(
        "postgresql://owner:secret@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    )
    assert url.drivername == "postgresql+pg8000"
    assert url.host == "ep-x.ap-southeast-1.aws.neon.tech"
    assert url.database == "neondb"
    assert dict(url.query) == {}  # pg8000 does not accept these as URL options
    assert use_ssl is True


def test_short_postgres_scheme_and_no_ssl():
    url, use_ssl = postgres_url("postgres://u:p@localhost:5432/db")
    assert url.drivername == "postgresql+pg8000"
    assert url.port == 5432
    assert use_ssl is False
