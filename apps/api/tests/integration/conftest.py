import os

import psycopg
import pytest
from psycopg import sql
from sqlalchemy.engine import make_url

from safarnama_api.importer.load import ensure_local_database


@pytest.fixture(scope="session")
def test_db_url() -> str:
    """A dedicated `<db>_test` database on the configured local server.

    Destructive test setup (downgrade to base) only ever runs here, never on the
    development database that holds loaded data.
    """
    base = os.environ.get("SAFARNAMA_DATABASE_URL")
    if not base:
        pytest.fail("SAFARNAMA_DATABASE_URL must be set for integration tests")
    ensure_local_database(base)
    url = make_url(base)
    name = url.database or ""
    test_name = name if name.endswith("_test") else f"{name}_test"
    admin = url.set(drivername="postgresql").render_as_string(hide_password=False)
    with psycopg.connect(admin, autocommit=True) as conn:
        exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (test_name,))
        if exists.fetchone() is None:
            conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(test_name)))
    return url.set(database=test_name).render_as_string(hide_password=False)
