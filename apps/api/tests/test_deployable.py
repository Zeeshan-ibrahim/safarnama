"""The API has to run from its own folder, without the rest of the repository."""

import shutil
import subprocess
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1]


def test_starts_from_a_copy_of_the_api_folder(tmp_path: Path) -> None:
    shutil.copy(API_DIR / "app.py", tmp_path)
    shutil.copytree(API_DIR / "src", tmp_path / "src")
    code = (
        "import app, safarnama_api\n"
        "from safarnama_api.freshness_config import load_freshness_config\n"
        "load_freshness_config()\n"
        "assert app.app.title == 'Safarnama API'\n"
        "print(safarnama_api.__file__)\n"
    )
    result = subprocess.run(  # noqa: S603
        [sys.executable, "-c", code], cwd=tmp_path, capture_output=True, text=True, check=False
    )
    assert result.returncode == 0, result.stderr
    assert Path(result.stdout.strip()).is_relative_to(tmp_path.resolve())
