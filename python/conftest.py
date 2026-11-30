"""Make the teaching modules in python/ importable from python/tests."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
