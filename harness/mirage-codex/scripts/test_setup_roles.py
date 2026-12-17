"""Run after generating the Codex package: python3 -m unittest discover -s harness/mirage-codex/scripts."""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import tomllib
import unittest

INSTALLER = (
    Path(__file__).resolve().parents[2] / "mirage/codex/skills/setup/scripts/setup-roles.py"
)
BUILDER = "mirage-agent"
VERIFIER = "mirage-verifier"


class SetupRolesTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.project = self.root / "project"
        self.project.mkdir()
        self.agents = self.project / ".codex/agents"

    def run_setup(self, request=None, confirm=None, project=None, env=None, ok=True):
        args = [sys.executable, str(INSTALLER), "--project", str(project or self.project)]
        if request is not None:
            args += ["--request", json.dumps(request) if isinstance(request, dict) else request]
        if confirm is not None:
            args += ["--confirm", confirm]
        proc = subprocess.run(args, capture_output=True, text=True, env=env)
        if ok:
            self.assertEqual(proc.returncode, 0, proc.stderr)
            return json.loads(proc.stdout)
        self.assertNotEqual(proc.returncode, 0, proc.stdout)
        return proc.stderr

    def apply(self, request=None):
        plan = self.run_setup(request)
        return self.run_setup(request, confirm=plan["confirm"])

    def read_role(self, name):
        return tomllib.loads((self.agents / f"{name}.toml").read_text())

    def test_preview_is_read_only_and_install_only_touches_managed_paths(self):
        self.agents.mkdir(parents=True)
        other = self.agents / "custom.toml"
        other.write_text('name = "custom"\n')
        config = self.agents.parent / "config.toml"
        config.write_text('[agents.custom]\ndescription = "unchanged"\n')
        plan = self.run_setup()
        self.assertFalse(plan["applied"])
        self.assertEqual(set(self.agents.iterdir()), {other})
        self.assertEqual(len(plan["changes"]), 4)
        self.run_setup(confirm=plan["confirm"])
        self.assertEqual({str(path.relative_to(self.project)) for path in self.agents.iterdir() if path != other},
                         {change["path"] for change in plan["changes"]})
        self.assertEqual(other.read_text(), 'name = "custom"\n')
        self.assertEqual(config.read_text(), '[agents.custom]\ndescription = "unchanged"\n')
        self.assertNotIn("model", self.read_role(BUILDER))
        self.assertNotIn("model_reasoning_effort", self.read_role(BUILDER))
        before = {path: path.stat().st_mtime_ns for path in self.agents.iterdir()}
        self.assertEqual(self.apply()["changes"], [])
        self.assertEqual({path: path.stat().st_mtime_ns for path in self.agents.iterdir()}, before)

    def test_legacy_roles_do_not_supply_mirage_settings(self):
        self.agents.mkdir(parents=True)
        other = self.agents / "pstack-poteto-agent.toml"
        body = 'name = "pstack-poteto-agent"\nmodel = "legacy"\n'
        other.write_text(body)
        self.apply()
        self.assertNotIn("model", self.read_role(BUILDER))
        self.assertEqual(self.run_setup()["changes"], [])
        self.assertEqual(other.read_text(), body)

    def test_canonical_model_edit_invalidates_confirmation_but_keeps_value(self):
        self.apply({"roles": {BUILDER: {"model": "one"}}, "verified_models": {"one": []}})
        previous = self.run_setup()
        role = self.agents / f"{BUILDER}.toml"
        role.write_text(role.read_text().replace('"one"', '"two"'))
        self.assertIn("plan changed", self.run_setup(confirm=previous["confirm"], ok=False))
        self.assertEqual(self.run_setup()["changes"], [])
        self.assertEqual(self.read_role(BUILDER)["model"], "two")

    def test_omitted_values_persist_and_null_clears(self):
        self.apply({
            "roles": {BUILDER: {"model": "verified-builder", "model_reasoning_effort": "high"}},
            "verified_models": {"verified-builder": ["high"]},
        })
        result = self.apply({
            "roles": {VERIFIER: {"model_reasoning_effort": "low"}},
            "session_model": "verified-parent",
            "verified_models": {"verified-parent": ["low"]},
        })
        self.assertEqual(len(result["changes"]), 1)
        self.assertEqual(self.read_role(BUILDER)["model"], "verified-builder")
        self.assertEqual(self.read_role(BUILDER)["model_reasoning_effort"], "high")
        self.assertEqual(self.read_role(VERIFIER)["model_reasoning_effort"], "low")
        self.apply({"roles": {BUILDER: {"model": None, "model_reasoning_effort": None}}})
        self.assertNotIn("model", self.read_role(BUILDER))
        self.assertNotIn("model_reasoning_effort", self.read_role(BUILDER))

    def test_stale_plan_refuses_without_creating_roles(self):
        plan = self.run_setup()
        self.assertIn("plan changed", self.run_setup(
            {"roles": {BUILDER: {"model": "verified"}}, "verified_models": {"verified": []}},
            confirm=plan["confirm"], ok=False,
        ))
        self.assertFalse(self.agents.exists())

    def test_stale_plan_after_another_valid_apply_preserves_new_settings(self):
        plan = self.run_setup()
        update = {"roles": {BUILDER: {"model": "verified"}}, "verified_models": {"verified": []}}
        self.apply(update)
        self.assertIn("plan changed", self.run_setup(confirm=plan["confirm"], ok=False))
        self.assertEqual(self.read_role(BUILDER)["model"], "verified")

    def test_bad_request_validates_every_role_before_mutation(self):
        for other, message in [
            ({"model": "unverified"}, "model lacks"),
            ({"model": "verified", "model_reasoning_effort": "unsupported"}, "effort lacks"),
            ({"model_reasoning_effort": "high"}, "effort lacks"),
            ({"unexpected": "field"}, "use model"),
        ]:
            with self.subTest(other=other):
                req = {"roles": {BUILDER: {"model": "verified"}, VERIFIER: other},
                       "verified_models": {"verified": ["high"]}}
                self.assertIn(message, self.run_setup(req, confirm="irrelevant", ok=False))
                self.assertFalse(self.agents.exists())
        self.assertIn("duplicate key", self.run_setup('{"roles": {}, "roles": {}}', ok=False))

    def test_custom_or_edited_role_blocks_the_whole_plan(self):
        self.agents.mkdir(parents=True)
        role = self.agents / f"{VERIFIER}.toml"
        role.write_text('name = "custom verifier"\n')
        self.assertIn("unmanaged", self.run_setup(ok=False))
        self.assertEqual(set(self.agents.iterdir()), {role})
        role.unlink()
        self.apply()
        body = role.read_text() + "# user edit\n"
        role.write_text(body)
        self.assertIn("manually edited", self.run_setup(ok=False))
        self.assertEqual(role.read_text(), body)

    def test_rejects_symlink_config_directory_agents_directory_and_role(self):
        target = self.root / "outside"
        target.mkdir()
        sentinel = target / "keep"
        sentinel.write_text("untouched")
        config = self.project / ".codex"
        config.symlink_to(target, target_is_directory=True)
        self.run_setup(ok=False)
        config.unlink()
        config.mkdir()
        self.agents.symlink_to(target, target_is_directory=True)
        self.run_setup(ok=False)
        self.agents.unlink()
        self.agents.mkdir()
        role = self.agents / f"{VERIFIER}.toml"
        role.symlink_to(sentinel)
        self.run_setup(ok=False)
        self.assertEqual(set(self.agents.iterdir()), {role})
        self.assertEqual(sentinel.read_text(), "untouched")
        self.assertEqual(set(target.iterdir()), {sentinel})

    def test_refuses_native_duplicate_role_under_a_different_path(self):
        plan = self.run_setup()
        nested = self.agents / "custom"
        nested.mkdir(parents=True)
        other = nested / "different.toml"
        other.write_text('name = "  mirage-agent  "\ndescription = "custom"\ndeveloper_instructions = "custom"\n')
        for confirm in (None, plan["confirm"]):
            error = self.run_setup(confirm=confirm, ok=False)
            self.assertIn("mirage-agent", error)
            self.assertIn("custom/different.toml", error)
            self.assertEqual(list(self.agents.rglob("*.toml")), [other])

    def test_refuses_role_declared_in_project_codex_config(self):
        plan = self.run_setup()
        config = self.agents.parent / "config.toml"
        config.parent.mkdir()
        text = '[agents.mirage-verifier]\ndescription = "custom verifier"\n'
        config.write_text(text)
        for confirm in (None, plan["confirm"]):
            error = self.run_setup(confirm=confirm, ok=False)
            self.assertIn("mirage-verifier", error)
            self.assertIn("config.toml", error)
            self.assertEqual(config.read_text(), text)
            self.assertFalse(self.agents.exists())

    def test_refuses_project_config_alias_to_managed_role_path(self):
        plan = self.run_setup()
        config = self.agents.parent / "config.toml"
        config.parent.mkdir()
        config.write_text('[agents.custom]\nconfig_file = "./agents/mirage-verifier.toml"\n')
        error = self.run_setup(confirm=plan["confirm"], ok=False)
        self.assertIn("mirage-verifier.toml", error)
        self.assertIn("config.toml", error)
        self.assertFalse(self.agents.exists())

    def test_refuses_symlinks_in_native_role_discovery_without_following_them(self):
        plan = self.run_setup()
        nested = self.agents / "custom"
        nested.mkdir(parents=True)
        outside = self.root / "outside"
        outside.mkdir()
        role = outside / "external.toml"
        text = 'name = "mirage-agent"\ndescription = "external"\ndeveloper_instructions = "external"\n'
        role.write_text(text)
        for link, target in [(nested / "other-dir", outside), (nested / "other.toml", role)]:
            with self.subTest(link=link.name):
                link.symlink_to(target, target_is_directory=target.is_dir())
                for confirm in (None, plan["confirm"]):
                    error = self.run_setup(confirm=confirm, ok=False)
                    self.assertIn("symlink", error)
                    self.assertIn(f"custom/{link.name}", error)
                    self.assertEqual(list(self.agents.iterdir()), [nested])
                    self.assertEqual(list(nested.iterdir()), [link])
                link.unlink()
        self.assertEqual(role.read_text(), text)

    def test_refuses_global_codex_home_and_project_symlink(self):
        alias = self.root / "project-link"
        alias.symlink_to(self.project, target_is_directory=True)
        self.assertIn("canonical", self.run_setup(project=alias, ok=False))
        self.assertIn("global Codex configuration", self.run_setup(
            env=os.environ | {"CODEX_HOME": str(self.project / ".codex")}, ok=False,
        ))
        self.assertFalse(self.agents.exists())


if __name__ == "__main__":
    unittest.main()
