from pathlib import Path

import pytest

from safarnama_api.importer.cli import main
from safarnama_api.importer.load import LoadRefusedError, ensure_local_database

from .importer_helpers import FIXTURE


@pytest.mark.parametrize(
    "url",
    [
        "postgresql://u:p@localhost:5433/db",
        "postgresql://u:p@127.0.0.1:5433/db",
        "postgresql://u:p@[::1]:5433/db",
    ],
)
def test_local_databases_allowed(url: str) -> None:
    ensure_local_database(url)


@pytest.mark.parametrize(
    "url",
    [
        "postgresql://u:p@db.example.com:5432/db",
        "postgresql://u:p@10.0.0.5:5432/db",
        "postgresql:///db",
    ],
)
def test_non_local_databases_refused(url: str) -> None:
    with pytest.raises(LoadRefusedError):
        ensure_local_database(url)


def test_load_refuses_remote_before_touching_anything(capsys: pytest.CaptureFixture[str]) -> None:
    code = main(["load", "--database-url", "postgresql://u:p@db.example.com/db", str(FIXTURE)])
    assert code == 2
    assert "refusing" in capsys.readouterr().err


def test_validate_command_on_fixture(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["validate", str(FIXTURE)]) == 0
    out = capsys.readouterr().out
    assert "[SYNTHETIC]" in out
    assert "0 error(s), 1 warning(s)" in out


def test_validate_command_fails_on_errors(tmp_path: Path) -> None:
    bad = tmp_path / "bad.yaml"
    bad.write_text("format_version: 1\n")
    assert main(["validate", str(bad)]) == 1
