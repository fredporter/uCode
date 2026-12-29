"""Resolve verified native BBC BASIC artifacts from the visible Sonic Depot."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import platform
from typing import Mapping

from .depot_status import MANIFEST_NAME, resolve_depot_root

CONSOLE_ARTIFACTS = {
    "darwin-arm64": (
        "bbcbasic-console-darwin-arm64-6c302988",
        "006131ae403e037865fc4e0ac2398d06bd405bb0bdc4cebbe1c92ad2d944a5a4",
    ),
    "linux-x86_64": (
        "bbcbasic-console-linux-x86_64-6c302988",
        "0ac4a88e2c86d1448bb741efc8ca2165e0e39f73dabf88bfdb3899914615a024",
    ),
}


def host_profile() -> str:
    machine = platform.machine().lower()
    arch = {"aarch64": "arm64", "amd64": "x86_64"}.get(machine, machine)
    return f"{platform.system().lower()}-{arch}"


def resolve_artifact(
    artifact_id: str,
    env: Mapping[str, str] | None = None,
    *,
    executable: bool = False,
    expected_sha256: str | None = None,
) -> Path:
    root = resolve_depot_root(env).resolve()
    try:
        manifest = json.loads((root / MANIFEST_NAME).read_text(encoding="utf-8"))
        artifact = manifest[artifact_id]
        declared_digest = artifact["sha256"]
        if expected_sha256 and declared_digest != expected_sha256:
            raise ValueError("manifest SHA-256 differs from the pinned build")
        path = (root / artifact["relative_path"]).resolve(strict=True)
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError("artifact must be a file inside Depot")
        if executable and (
            artifact["kind"] != "tool"
            or host_profile() not in artifact["target_profiles"]
            or not os.access(path, os.X_OK)
        ):
            raise ValueError("artifact is not an executable for this host")
        with path.open("rb") as source:
            if os.fstat(source.fileno()).st_size != artifact["size_bytes"]:
                raise ValueError("artifact size differs from the Depot manifest")
            digest = hashlib.sha256()
            for block in iter(lambda: source.read(65536), b""):
                digest.update(block)
        if digest.hexdigest() != declared_digest:
            raise ValueError("artifact SHA-256 differs from the Depot manifest")
        return path
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise FileNotFoundError(f"Depot BASIC artifact {artifact_id} is unavailable: {exc}") from exc


def resolve_console_executable(env: Mapping[str, str] | None = None) -> Path:
    profile = host_profile()
    artifact = CONSOLE_ARTIFACTS.get(profile)
    if artifact is None:
        raise FileNotFoundError(f"No pinned Depot BBC BASIC Console build for {profile}")
    artifact_id, expected_sha256 = artifact
    return resolve_artifact(artifact_id, env, executable=True, expected_sha256=expected_sha256)


def resolve_bbcsdl_executable(env: Mapping[str, str] | None = None) -> Path:
    return resolve_artifact(f"bbcbasic-sdl-native-{host_profile()}", env, executable=True)


def resolve_bbcsdl_library_dir(env: Mapping[str, str] | None = None) -> Path | None:
    """Resolve the optional BBCSDL library bundle from Depot, or None.

    Unlike `resolve_artifact` (which requires a single verified file), the
    library set ships as a directory bundle (`kind: "bundle"`), so the
    manifest entry is checked for existence and containment only — Depot
    retains the bundle hash-verified at registration time. Returns None when
    no bundle is registered; callers treat that as "no mount configured",
    not an error, unless a program actually requires the libraries.
    """
    try:
        root = resolve_depot_root(env).resolve()
        manifest = json.loads((root / MANIFEST_NAME).read_text(encoding="utf-8"))
        artifact = manifest.get("bbcbasic-sdl-libraries")
        if not isinstance(artifact, dict):
            return None
        path = (root / str(artifact.get("relative_path", ""))).resolve()
        if not path.is_relative_to(root) or not path.is_dir():
            return None
        return path
    except (OSError, ValueError, TypeError):
        return None
