#!/usr/bin/env python3
"""Plan or apply Mirage's project-local Codex roles. Requires Python 3.11+."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import stat
import tomllib
import uuid

ROLE_NAMES = (
    "mirage-agent",
    "mirage-judgment",
    "mirage-verifier",
    "mirage-comment-sicko",
)
FIELDS = ("model", "model_reasoning_effort")
MARKER = "# Managed by Mirage setup. Use setup-mirage to change model settings.\n"
TEMPLATE_DIR = Path(__file__).resolve().parents[3] / "docs/harness/codex-agents"


def is_value(value):
    return isinstance(value, str) and value.isprintable() and value == value.strip()


def render(template, settings):
    result = MARKER + template.rstrip() + "\n"
    if settings:
        result += "\n" + "".join(
            f"{key} = {json.dumps(settings[key], ensure_ascii=False)}\n"
            for key in FIELDS
            if key in settings
        )
    return result


def read_file(directory, filename):
    if directory is not None:
        try:
            fd = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
        except FileNotFoundError:
            return None
        with os.fdopen(fd, "rb") as stream:
            if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
                raise ValueError(f"{filename} is not a regular file")
            return stream.read().decode("utf-8")
    return None


def managed_settings(body, template, filename):
    if body is None:
        return {}
    try:
        table = tomllib.loads(body)
        settings = {key: table[key] for key in FIELDS if key in table}
        if all(is_value(value) for value in settings.values()) and body == render(template, settings):
            return settings
    except tomllib.TOMLDecodeError:
        pass
    raise ValueError(f"refusing unmanaged or manually edited role: {filename}")


def subdirectory(parent, name, create=False):
    if create:
        os.mkdir(name, dir_fd=parent)
    try:
        return os.open(name, os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
    except FileNotFoundError:
        if create:
            raise
        return None


def reject_discovered_roles(directory, prefix=Path()):
    with os.scandir(directory) as entries:
        for entry in entries:
            path = prefix / entry.name
            if entry.is_symlink():
                raise ValueError(f"refusing symlink in Codex role discovery: .codex/agents/{path}")
            if entry.is_dir(follow_symlinks=False):
                child = subdirectory(directory, entry.name)
                if child is not None:
                    try:
                        reject_discovered_roles(child, path)
                    finally:
                        os.close(child)
            elif path.suffix == ".toml" and entry.is_file(follow_symlinks=False):
                if not prefix.parts and path.stem in ROLE_NAMES:
                    continue
                body = read_file(directory, entry.name)
                if body is not None:
                    name = tomllib.loads(body).get("name")
                    if isinstance(name, str) and name.strip() in ROLE_NAMES:
                        raise ValueError(f"{name.strip()} already declared in .codex/agents/{path}")


def reject_config_roles(config, config_root):
    body = read_file(config, "config.toml")
    if body is None:
        return
    agents = tomllib.loads(body).get("agents")
    if not isinstance(agents, dict):
        return
    destinations = {config_root / "agents" / f"{name}.toml" for name in ROLE_NAMES}
    for name, role in agents.items():
        if name in ROLE_NAMES:
            raise ValueError(f"{name} already declared in .codex/config.toml")
        config_file = role.get("config_file") if isinstance(role, dict) else None
        if isinstance(config_file, str):
            declared = Path(os.path.normpath(config_root / config_file))
            if declared in destinations:
                raise ValueError(f"{declared.name} already referenced by {name} in .codex/config.toml")


def write_role(directory, filename, before, after):
    if read_file(directory, filename) != before:
        raise ValueError(f"{filename} changed during apply; prepare a new plan")
    temp = f".mirage-{uuid.uuid4().hex}.tmp"
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644, dir_fd=directory)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(after.encode("utf-8"))
        if before is None:
            os.link(temp, filename, src_dir_fd=directory, dst_dir_fd=directory)
        else:
            os.replace(temp, filename, src_dir_fd=directory, dst_dir_fd=directory)
    finally:
        try:
            os.unlink(temp, dir_fd=directory)
        except FileNotFoundError:
            pass


def proposed_roles(directory, request):
    if not isinstance(request, dict) or request.keys() - {"roles", "verified_models", "session_model"}:
        raise ValueError("expected an object with roles, verified_models, and optional session_model")
    changes = request.get("roles", {})
    catalog = request.get("verified_models", {})
    session = request.get("session_model")
    if session is not None and not is_value(session):
        raise ValueError("session_model must name the observed parent model")
    if not isinstance(changes, dict) or changes.keys() - set(ROLE_NAMES):
        raise ValueError("roles must use the four bundled Mirage role names")
    if not isinstance(catalog, dict) or any(
        not is_value(model) or not isinstance(efforts, list) or not all(is_value(e) for e in efforts)
        for model, efforts in catalog.items()
    ):
        raise ValueError("verified_models must map each verified model to its supported effort list")

    for name in ROLE_NAMES:
        filename = f"{name}.toml"
        template = (TEMPLATE_DIR / filename).read_text(encoding="utf-8")
        before = read_file(directory, filename)
        settings = managed_settings(before, template, filename)
        patch = changes.get(name, {})
        if not isinstance(patch, dict) or patch.keys() - set(FIELDS) or any(
            value is not None and not is_value(value) for value in patch.values()
        ):
            raise ValueError(f"{name}: use model or model_reasoning_effort with a string or null")
        effective = settings | patch
        model, effort = (effective.get(key) for key in FIELDS)
        if patch.get("model") is not None and model not in catalog:
            raise ValueError(f"{name}: model lacks current runtime verification")
        if effort is not None and patch and effort not in catalog.get(model or session, []):
            raise ValueError(f"{name}: effort lacks current verification for the effective model")
        after = render(template, {key: value for key, value in effective.items() if value is not None})
        yield filename, before, after, {key: effective.get(key) for key in FIELDS}


def setup(project, request, confirm):
    if not project.is_absolute() or project != project.resolve(strict=True):
        raise ValueError("--project must be the canonical absolute path of the intended workspace")
    codex_home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex").resolve()
    if project == Path("/") or project == Path.home().resolve() or project / ".codex" == codex_home:
        raise ValueError("refusing global Codex configuration")

    root = os.open(project, os.O_DIRECTORY | os.O_NOFOLLOW)
    config = directory = None
    try:
        config = subdirectory(root, ".codex")
        directory = subdirectory(config, "agents") if config is not None else None
        reject_config_roles(config, project / ".codex")
        if directory is not None:
            reject_discovered_roles(directory)
        roles = list(proposed_roles(directory, request))
        plan = {
            "project": str(project),
            "settings": {filename: settings for filename, _, _, settings in roles},
            "changes": [
                {"path": f".codex/agents/{filename}", "before": before, "after": after}
                for filename, before, after, _ in roles
                if before != after
            ],
        }
        token = hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()
        if confirm is not None:
            if confirm != token:
                raise ValueError("plan changed or confirmation does not match; review a new plan")
            if plan["changes"]:
                if config is None:
                    config = subdirectory(root, ".codex", create=True)
                if directory is None:
                    directory = subdirectory(config, "agents", create=True)
                for filename, before, after, _ in roles:
                    if before != after:
                        write_role(directory, filename, before, after)
        print(json.dumps(plan | {"confirm": token, "applied": confirm is not None}, indent=2))
    finally:
        for fd in (directory, config, root):
            if fd is not None:
                os.close(fd)


def unique_object(items):
    result = dict(items)
    if len(result) != len(items):
        raise ValueError("JSON request contains a duplicate key")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True, type=Path)
    parser.add_argument("--request", default="{}", help="JSON role changes and runtime capability evidence")
    parser.add_argument("--confirm", help="Apply the exact previously displayed plan hash")
    args = parser.parse_args()
    try:
        if os.name != "posix" or not {"O_DIRECTORY", "O_NOFOLLOW"}.issubset(dir(os)):
            raise ValueError("unsupported platform; follow Install roles manually in the Codex adapter")
        setup(args.project, json.loads(args.request, object_pairs_hook=unique_object), args.confirm)
    except (OSError, ValueError) as error:
        parser.exit(1, f"setup-roles: {error}\n")


if __name__ == "__main__":
    main()
