import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
import xml.etree.ElementTree as xml

adapter_spec = importlib.util.spec_from_file_location(
    "mirage_python_outcomes", Path(__file__).with_name("check-python-tests.py")
)
adapter = importlib.util.module_from_spec(adapter_spec)
adapter_spec.loader.exec_module(adapter)


class OutcomeTests(unittest.TestCase):
    def test_strict_outcomes_preserve_non_pass_cases(self):
        class Fixture(unittest.TestCase):
            @unittest.expectedFailure
            def test_expected(self):
                self.fail("expected")

            @unittest.expectedFailure
            def test_unexpected(self):
                pass

            def test_subtest(self):
                with self.subTest(case=1):
                    self.fail("subtest")

            @unittest.skip("fixture setup unavailable")
            def test_skipped(self):
                pass

        suite = unittest.defaultTestLoader.loadTestsFromTestCase(Fixture)
        result = unittest.TextTestRunner(stream=io.StringIO(), resultclass=adapter.ObservedResult).run(suite)
        self.assertTrue(result.completed)
        self.assertEqual([case["status"] for case in result.cases.values()], ["todo", "skip", "error", "fail"])
        with tempfile.TemporaryDirectory() as directory:
            adapter.write_evidence(result, Path(directory), "fixture.py")
            leaves = xml.parse(Path(directory) / "report.xml").findall("testcase")
            self.assertEqual([leaf[0].tag for leaf in leaves], ["skipped", "skipped", "error", "failure"])
            self.assertEqual(leaves[0][0].get("type"), "todo")
