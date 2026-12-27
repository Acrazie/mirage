import hashlib
import json
from pathlib import Path
import platform
import secrets
import signal
import subprocess
import sys
import time


def save(path, data):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(data, stream)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def collect(plan, output):
    architecture = {"x86_64": "x64", "aarch64": "arm64"}[platform.machine()]
    if f"linux-{architecture}" != plan["platform"]:
        raise ValueError("Wrong Python container platform")
    executable = str(Path(sys.executable).resolve(strict=True))
    runtime = {"executable": executable, "version": platform.python_version(),
               "sha256": digest(Path(executable)), "platform": plan["platform"]}
    for index, source in enumerate(plan["suites"], start=1):
        slot = output / str(index)
        slot.mkdir()
        identity = {"run": plan["run"], "platform": plan["platform"], "suite": source,
                    "challenge": secrets.token_hex(32)}
        argv = [executable, "-B", "scripts/check-python-tests.py", "--source", source,
                "--evidence-dir", str(slot), "--execution", json.dumps(identity)]
        started = time.time_ns()
        launch = {"identity": identity, "runtime": runtime, "argv": argv, "started": started,
                  "sourceSha256": digest(Path(source))}
        save(slot / "launch.json", launch)
        with (slot / "stdout.log").open("xb") as stdout, (slot / "stderr.log").open("xb") as stderr:
            child = subprocess.Popen(argv, stdout=stdout, stderr=stderr)
            try:
                status = child.wait(timeout=240)
                timed_out = False
            except subprocess.TimeoutExpired:
                child.kill()
                status = child.wait()
                timed_out = True
        report_digests = {name: digest(slot / name) for name in ("report.xml", "events.json", "stdout.log", "stderr.log")
                          if (slot / name).is_file()}
        save(slot / "process.json", {
            **launch, "finished": time.time_ns(), "timedOut": timed_out,
            "exitCode": status if status >= 0 else None,
            "signal": signal.Signals(-status).name if status < 0 else None,
            "digests": report_digests,
        })


if __name__ == "__main__":
    with Path(sys.argv[1]).open(encoding="utf-8") as stream:
        plan = json.load(stream)
    collect(plan, Path(sys.argv[2]))
