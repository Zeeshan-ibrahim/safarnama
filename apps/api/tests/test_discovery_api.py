"""Request validation and failure handling. None of these need a database."""

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from safarnama_api.config import Settings

from .conftest import make_client

PATHS = ["/regions", "/tags", "/destinations", "/destinations/some-place"]


@pytest.mark.parametrize("path", PATHS)
def test_unconfigured_database_is_503(client_without_db: TestClient, path: str) -> None:
    response = client_without_db.get(path)
    assert response.status_code == 503
    assert response.json() == {"detail": "database_not_configured"}


@pytest.mark.parametrize("path", PATHS)
def test_unreachable_database_is_503_without_details(path: str) -> None:
    settings = Settings(
        environment="test",
        database_url=SecretStr("postgresql://user:hunter2@127.0.0.1:1/nope"),
        database_connect_timeout_seconds=1,
    )
    with make_client(settings) as client:
        response = client.get(path)
    assert response.status_code == 503
    assert response.json() == {"detail": "database_unavailable"}


def test_synthetic_data_is_hidden_by_default() -> None:
    assert Settings().include_synthetic_data is False
