from pathlib import Path
import argparse
import json
import unittest
import xml.etree.ElementTree as xml

ROOT = Path(__file__).resolve().parent.parent
TEST_DIR = ROOT / "harness/mirage-codex/scripts"
SOURCE = "harness/mirage-codex/scripts/test_setup_roles.py"
FIXTURE = "scripts/test_python_outcomes.py"


class ObservedResult(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.started_cases = set()
        self.cases = {}
        self.completed = False

    def startTest(self, test):
        super().startTest(test)
        self.started_cases.add(test.id())

    def stopTestRun(self):
        super().stopTestRun()
        self.completed = self.testsRun == len(self.cases) and self.started_cases == set(self.cases)

    def record(self, test, status, message=""):
        self.cases[test.id()] = {"name": test.id(), "status": status, "message": message}

    def addSuccess(self, test):
        super().addSuccess(test)
        self.record(test, "pass")

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.record(test, "fail", str(err[1]))

    def addError(self, test, err):
        super().addError(test, err)
        self.record(test, "error", str(err[1]))

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.record(test, "skip", reason)

    def addExpectedFailure(self, test, err):
        super().addExpectedFailure(test, err)
        self.record(test, "todo", str(err[1]))

    def addUnexpectedSuccess(self, test):
        super().addUnexpectedSuccess(test)
        self.record(test, "fail", "unexpected success")

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self.record(test, "error", f"{subtest.id()}: {err[1]}")


def write_evidence(result, directory, source, execution=None):
    suite = xml.Element("testsuite", name=source, file=source)
    if execution is not None:
        suite.set("execution", json.dumps(execution, sort_keys=True))
    for case in result.cases.values():
        leaf = xml.SubElement(suite, "testcase", name=case["name"], file=source)
        status = case["status"]
        if status != "pass":
            tag = {"fail": "failure", "error": "error", "todo": "skipped", "skip": "skipped"}[status]
            attrs = {"message": case["message"]}
            if status == "todo":
                attrs["type"] = "todo"
            xml.SubElement(leaf, tag, attrs)
    with (directory / "report.xml").open("xb") as stream:
        xml.ElementTree(suite).write(stream, encoding="utf-8", xml_declaration=True)
    with (directory / "events.json").open("x", encoding="utf-8") as stream:
        json.dump({"completed": result.completed, "cases": list(result.cases.values()), "execution": execution}, stream)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--evidence-dir", type=Path)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--execution", type=json.loads)
    inputs = parser.parse_args()
    if inputs.evidence_dir:
        if inputs.source not in {Path(SOURCE), Path(FIXTURE)}:
            parser.error("strict evidence requires a declared Python suite")
        suite = unittest.defaultTestLoader.discover(
            str(ROOT / inputs.source.parent), pattern=inputs.source.name
        )
    else:
        suite = unittest.TestSuite([
            unittest.defaultTestLoader.discover(str(TEST_DIR)),
            unittest.defaultTestLoader.discover(str(ROOT / "scripts"), pattern=Path(FIXTURE).name),
        ])
    result = unittest.TextTestRunner(resultclass=ObservedResult).run(suite)
    if inputs.evidence_dir:
        write_evidence(result, inputs.evidence_dir, inputs.source.as_posix(), inputs.execution)
    passed = result.completed and bool(result.cases) and all(
        case["status"] == "pass" for case in result.cases.values()
    )
    if not passed:
        raise SystemExit("Codex role tests failed or no tests ran")


if __name__ == "__main__":
    main()
