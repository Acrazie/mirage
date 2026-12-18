from pathlib import Path
import unittest

root = Path(__file__).resolve().parent.parent
suite = unittest.defaultTestLoader.discover(str(root / "harness" / "mirage-codex" / "scripts"))
result = unittest.TextTestRunner().run(suite)
if not result.wasSuccessful() or result.testsRun == len(result.skipped):
    raise SystemExit("Codex role tests failed or no tests ran")
