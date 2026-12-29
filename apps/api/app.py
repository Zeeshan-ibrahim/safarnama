"""Where Vercel starts the API: it looks for `app` in this file.

Our package is in src/. Vercel's docs don't say whether it installs the package, so this
makes it importable either way. Local development uses safarnama_api.main directly.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

from safarnama_api.main import app

__all__ = ["app"]
