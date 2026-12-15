"""Connector contracts: SKIN and LENS schemas, validation, and edition matching.

Sprint 10 makes LENS and SKIN connectors authorable, testable, and
distributable. This module is the runtime half of that contract:

* ``validate_skin`` / ``validate_lens`` enforce the canonical envelope
  (``ucode-skin/1`` / ``ucode-lens/1``) with structured, actionable
  diagnostics rather than fail-fast errors.
* ``match_edition`` verifies that a connector's declared compatible editions
  match the exact edition the catalogue is about to launch, using version
  metadata and optional deterministic SHA-256 fingerprints.

The declarative JSON Schema sources live in ``schemas/skin/`` and
``schemas/lens/``. This validator intentionally has no third-party
dependency (``jsonschema`` is not part of the product-owned environment), so
the checks here mirror the schema and are exercised by
``tests/test_connector_schema.py``.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

SKIN_FORMAT = "ucode-skin/1"
LENS_FORMAT = "ucode-lens/1"

LENS_COVERAGE_LEVELS = (
    "framebuffer-only",
    "input-aware",
    "state-observed",
    "world-extracted",
    "fully-semantic",
)

FILESYSTEM_MODES = ("read_only", "scoped_write", "none")

# Recognised ``extractor.kind`` values (Sprint 10 mirror): the LENS schema
# enum and this tuple are one list stated twice, pinned by
# ``tests/test_connector_schema_mirror.py``.
EXTRACTOR_KINDS = (
    "emulator-memory-map",
    "printed-snapshot",
    "container-snapshot",
)
SKIN_INDEX_KEYS = {str(i) for i in range(8)}

# Connector permission policy (Sprint 10 productisation).
#
# Every ``permissions`` block in a ``ucode-skin/1`` / ``ucode-lens/1`` manifest
# is checked against this policy **downstream** of validation: :func:`validate_skin`
# and :func:`validate_lens` pin the *shape* (filesystem mode, boolean network,
# non-negative budgets), while :func:`check_permissions_policy` enforces the
# *ceiling* the Library will actually grant. The numbers mirror
# :class:`ucode_runtime.capsule_package.CapsulePermissions` (64 MB / 30 s) so a
# connector and the capsule it ships inside share one vocabulary: the
# ``pack_capsule`` defaults and the permissive end of the ceiling are the same
# values, which keeps every committed connector inside policy.
#
# Fields a manifest omits fall back to the safe defaults in
# ``DEFAULT_CONNECTOR_PERMISSIONS`` — a connector that declares nothing gets
# ``read_only``, no network, and the default budgets, never the ceiling.
DEFAULT_CONNECTOR_PERMISSIONS: Dict[str, Any] = {
    "filesystem": "read_only",
    "network": False,
    "max_memory_mb": 64,
    "timeout_sec": 30.0,
}

# The widest grant the Library will honour for a connector. A manifest that
# asks for more is refused at the launch gate (see
# ``ucode_runtime.software_library._connector_failure``), not silently trimmed.
PERMISSION_POLICY_CEILING: Dict[str, Any] = {
    "filesystem": "scoped_write",
    "network": True,
    "max_memory_mb": 256,
    "timeout_sec": 120.0,
}

# Filesystem modes ordered narrowest to widest, for ceiling comparison.
_FILESYSTEM_RANK = {"none": 0, "read_only": 1, "scoped_write": 2}

_HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
_SHA256 = re.compile(r"^[0-9a-fA-F]{64}$")


@dataclass
class Diagnostic:
    """One structured finding: a severity, a JSON-path, and a message."""

    level: str  # "error" | "warning"
    path: str
    message: str

    def to_dict(self) -> Dict[str, str]:
        return {"level": self.level, "path": self.path, "message": self.message}


@dataclass
class ValidationResult:
    """Aggregated validation outcome with actionable diagnostics."""

    valid: bool
    diagnostics: List[Diagnostic] = field(default_factory=list)

    def errors(self) -> List[Diagnostic]:
        return [d for d in self.diagnostics if d.level == "error"]

    def warnings(self) -> List[Diagnostic]:
        return [d for d in self.diagnostics if d.level == "warning"]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "valid": self.valid,
            "errors": [d.to_dict() for d in self.errors()],
            "warnings": [d.to_dict() for d in self.warnings()],
        }


@dataclass
class EditionMatch:
    """Result of matching a connector against a candidate edition."""

    matched: bool
    diagnostics: List[Diagnostic] = field(default_factory=list)
    edition: Optional[str] = None
    version: Optional[str] = None
    fingerprint_verified: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "matched": self.matched,
            "edition": self.edition,
            "version": self.version,
            "fingerprint_verified": self.fingerprint_verified,
            "diagnostics": [d.to_dict() for d in self.diagnostics],
        }


def _error(path: str, message: str) -> Diagnostic:
    return Diagnostic("error", path, message)


def _warning(path: str, message: str) -> Diagnostic:
    return Diagnostic("warning", path, message)


def _require_str(data: Dict[str, Any], key: str, diags: List[Diagnostic]) -> None:
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        diags.append(_error(f"/{key}", f"{key} must be a non-empty string"))
    elif value != value.strip():
        diags.append(_warning(f"/{key}", f"{key} has leading/trailing whitespace"))


def _optional_str(data: Dict[str, Any], key: str, diags: List[Diagnostic]) -> None:
    if key in data and not isinstance(data.get(key), str):
        diags.append(_error(f"/{key}", f"{key} must be a string"))


def _validate_palette(palette: Any, diags: List[Diagnostic]) -> None:
    if not isinstance(palette, dict) or not palette:
        diags.append(_error("/palette", "palette must be a non-empty object"))
        return

    named_keys = [k for k in palette if str(k) not in SKIN_INDEX_KEYS]
    if named_keys:
        diags.append(
            _warning(
                "/palette",
                "palette uses named keys instead of BBC colour indices 0-7; "
                "named palettes are the legacy SKIN shape and should migrate to "
                "an index palette (see docs/SOFTWARE_LIBRARY_CAPSULE_SPEC.md)",
            )
        )

    for key, value in palette.items():
        if not isinstance(value, str) or not _HEX_COLOR.match(value):
            diags.append(
                _error(f"/palette/{key}", f"palette value must be a #RRGGBB colour, got {value!r}")
            )


def _validate_character_mappings(mappings: Any, diags: List[Diagnostic]) -> None:
    if mappings is None:
        return
    if not isinstance(mappings, list):
        diags.append(_error("/character_mappings", "character_mappings must be a list"))
        return
    for index, mapping in enumerate(mappings):
        base = f"/character_mappings/{index}"
        if not isinstance(mapping, dict):
            diags.append(_error(base, "must be an object"))
            continue
        for key in ("source", "target_char"):
            if not isinstance(mapping.get(key), str) or not mapping.get(key):
                diags.append(_error(f"{base}/{key}", f"{key} must be a non-empty string"))
        for key in ("target_fg", "target_bg"):
            value = mapping.get(key)
            if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= 7:
                diags.append(_error(f"{base}/{key}", f"{key} must be an integer 0..7"))
        for key in ("description",):
            if key in mapping and not isinstance(mapping.get(key), str):
                diags.append(_error(f"{base}/{key}", f"{key} must be a string"))
        for key in ("bold", "double_height", "flash"):
            if key in mapping and not isinstance(mapping.get(key), bool):
                diags.append(_error(f"{base}/{key}", f"{key} must be a boolean"))


def _validate_teletext_overrides(overrides: Any, diags: List[Diagnostic]) -> None:
    if overrides is None:
        return
    if not isinstance(overrides, dict):
        diags.append(_error("/teletext_overrides", "teletext_overrides must be an object"))
        return
    for row_name, row in overrides.items():
        base = f"/teletext_overrides/{row_name}"
        if not isinstance(row, dict):
            diags.append(_error(base, "must be an object"))
            continue
        for key in ("fg", "bg"):
            value = row.get(key)
            if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= 7:
                diags.append(_error(f"{base}/{key}", f"{key} must be an integer 0..7"))
        for key in ("bold", "double_height", "flash"):
            if key in row and not isinstance(row.get(key), bool):
                diags.append(_error(f"{base}/{key}", f"{key} must be a boolean"))


def _validate_edition_consistency(data: Dict[str, Any], diags: List[Diagnostic]) -> None:
    """Cross-check a manifest's top-level ``edition`` against its candidates.

    ``compatible_editions`` is the authoritative match list; the optional
    top-level ``edition`` string is a convenience label some manifests carry
    (e.g. the golden LENS fixture). When both are present they must agree —
    a top-level edition that is not among the declared candidates matches
    nothing, and the launch gate would refuse it for reasons the label
    contradicts. Reported paths are JSON-pointer style, like every other
    diagnostic here.
    """
    declared = data.get("compatible_editions")
    top_level = data.get("edition")
    if not isinstance(declared, list) or not declared or not isinstance(top_level, str) or not top_level:
        return
    candidates = [
        entry.get("edition")
        for entry in declared
        if isinstance(entry, dict) and isinstance(entry.get("edition"), str)
    ]
    if top_level not in candidates:
        diags.append(
            _error(
                "/edition",
                f"edition {top_level!r} is not among compatible_editions "
                f"{candidates!r}; the top-level label must name a declared compatible edition",
            )
        )


def _validate_permissions(permissions: Any, diags: List[Diagnostic], base: str = "/permissions") -> None:
    if permissions is None:
        return
    if not isinstance(permissions, dict):
        diags.append(_error(base, "permissions must be an object"))
        return
    filesystem = permissions.get("filesystem")
    if filesystem is not None and filesystem not in FILESYSTEM_MODES:
        diags.append(
            _error(
                f"{base}/filesystem",
                f"filesystem must be one of {', '.join(FILESYSTEM_MODES)}",
            )
        )
    if "network" in permissions and not isinstance(permissions.get("network"), bool):
        diags.append(_error(f"{base}/network", "network must be a boolean"))
    max_memory = permissions.get("max_memory_mb")
    if max_memory is not None and (
        not isinstance(max_memory, int) or isinstance(max_memory, bool) or max_memory < 0
    ):
        diags.append(_error(f"{base}/max_memory_mb", "max_memory_mb must be a non-negative integer"))
    timeout = permissions.get("timeout_sec")
    if timeout is not None and (isinstance(timeout, bool) or not isinstance(timeout, (int, float)) or timeout < 0):
        diags.append(_error(f"{base}/timeout_sec", "timeout_sec must be a non-negative number"))


def normalize_permissions(permissions: Any) -> Dict[str, Any]:
    """Fill a manifest's declared ``permissions`` out to the full vocabulary.

    Shape is assumed already checked (:func:`validate_skin` /
    :func:`validate_lens`); a non-mapping ``permissions`` value, or an
    individual field of the wrong type, falls back to its safe default in
    ``DEFAULT_CONNECTOR_PERMISSIONS``. The result always carries all four
    keys, which is what the policy check and the catalogue status report.
    """
    declared = permissions if isinstance(permissions, dict) else {}
    normalized: Dict[str, Any] = {}
    filesystem = declared.get("filesystem")
    normalized["filesystem"] = (
        filesystem if filesystem in _FILESYSTEM_RANK else DEFAULT_CONNECTOR_PERMISSIONS["filesystem"]
    )
    network = declared.get("network")
    normalized["network"] = network if isinstance(network, bool) else DEFAULT_CONNECTOR_PERMISSIONS["network"]
    max_memory = declared.get("max_memory_mb")
    normalized["max_memory_mb"] = (
        max_memory
        if isinstance(max_memory, int) and not isinstance(max_memory, bool) and max_memory >= 0
        else DEFAULT_CONNECTOR_PERMISSIONS["max_memory_mb"]
    )
    timeout = declared.get("timeout_sec")
    normalized["timeout_sec"] = (
        timeout
        if isinstance(timeout, (int, float)) and not isinstance(timeout, bool) and timeout >= 0
        else DEFAULT_CONNECTOR_PERMISSIONS["timeout_sec"]
    )
    return normalized


def check_permissions_policy(permissions: Any) -> List[Diagnostic]:
    """Check declared connector permissions against the Library grant ceiling.

    Returns one error per field that asks for more than
    ``PERMISSION_POLICY_CEILING`` allows (empty when the grant is inside
    policy). Omitted fields are judged at their safe defaults, so a manifest
    that declares nothing is always inside policy. This is enforcement, not
    validation: callers that gate launch (the catalogue predicate) must treat
    any returned diagnostic as a refusal.
    """
    effective = normalize_permissions(permissions)
    diags: List[Diagnostic] = []
    if _FILESYSTEM_RANK[effective["filesystem"]] > _FILESYSTEM_RANK[PERMISSION_POLICY_CEILING["filesystem"]]:
        diags.append(
            _error(
                "/permissions/filesystem",
                f"filesystem {effective['filesystem']!r} exceeds the connector policy "
                f"ceiling {PERMISSION_POLICY_CEILING['filesystem']!r}",
            )
        )
    if effective["network"] and not PERMISSION_POLICY_CEILING["network"]:
        diags.append(
            _error(
                "/permissions/network",
                "network access exceeds the connector policy ceiling (network disabled)",
            )
        )
    if effective["max_memory_mb"] > PERMISSION_POLICY_CEILING["max_memory_mb"]:
        diags.append(
            _error(
                "/permissions/max_memory_mb",
                f"max_memory_mb {effective['max_memory_mb']} exceeds the connector policy "
                f"ceiling {PERMISSION_POLICY_CEILING['max_memory_mb']}",
            )
        )
    if effective["timeout_sec"] > PERMISSION_POLICY_CEILING["timeout_sec"]:
        diags.append(
            _error(
                "/permissions/timeout_sec",
                f"timeout_sec {effective['timeout_sec']} exceeds the connector policy "
                f"ceiling {PERMISSION_POLICY_CEILING['timeout_sec']}",
            )
        )
    return diags


def _validate_compatible_editions(editions: Any, diags: List[Diagnostic]) -> None:
    if editions is None:
        return
    if not isinstance(editions, list):
        diags.append(_error("/compatible_editions", "compatible_editions must be a list"))
        return
    for index, edition in enumerate(editions):
        base = f"/compatible_editions/{index}"
        if not isinstance(edition, dict):
            diags.append(_error(base, "must be an object"))
            continue
        for key in ("edition", "version"):
            if not isinstance(edition.get(key), str) or not edition.get(key):
                diags.append(_error(f"{base}/{key}", f"{key} must be a non-empty string"))
        fingerprints = edition.get("fingerprints")
        if fingerprints is not None:
            if not isinstance(fingerprints, dict):
                diags.append(_error(f"{base}/fingerprints", "fingerprints must be an object"))
                continue
            sha256 = fingerprints.get("sha256")
            if sha256 is not None and (not isinstance(sha256, str) or not _SHA256.match(sha256)):
                diags.append(_error(f"{base}/fingerprints/sha256", "sha256 must be a 64-character hex digest"))


def validate_skin(data: Any) -> ValidationResult:
    """Validate a ``ucode-skin/1`` manifest and return structured diagnostics."""
    diags: List[Diagnostic] = []
    if not isinstance(data, dict):
        return ValidationResult(False, [_error("/", "SKIN manifest must be a mapping")])

    fmt = data.get("format")
    if fmt != SKIN_FORMAT:
        diags.append(_error("/format", f"format must be {SKIN_FORMAT!r}, got {fmt!r}"))

    for key in ("id", "name", "version"):
        _require_str(data, key, diags)

    _optional_str(data, "description", diags)
    _optional_str(data, "author", diags)
    _optional_str(data, "edition", diags)

    _validate_palette(data.get("palette"), diags)
    _validate_character_mappings(data.get("character_mappings"), diags)
    _validate_teletext_overrides(data.get("teletext_overrides"), diags)

    # Legacy glyphs/sounds are string-valued maps in the schema; sprites
    # stays an untyped legacy map (anything goes) on both sides.
    for key in ("glyphs", "sounds"):
        value = data.get(key)
        if value is not None:
            if not isinstance(value, dict):
                diags.append(_error(f"/{key}", f"{key} must be an object"))
            else:
                for name, entry in value.items():
                    if not isinstance(entry, str):
                        diags.append(_error(f"/{key}/{name}", f"{key} value must be a string"))

    if "sprites" in data and not isinstance(data.get("sprites"), dict):
        diags.append(_error("/sprites", "sprites must be an object"))

    teletext_glyphs = data.get("teletext_glyphs")
    if teletext_glyphs is not None:
        if not isinstance(teletext_glyphs, dict):
            diags.append(_error("/teletext_glyphs", "teletext_glyphs must be an object"))
        else:
            for name, code in teletext_glyphs.items():
                if not isinstance(code, int) or isinstance(code, bool) or not 0 <= code <= 255:
                    diags.append(_error(f"/teletext_glyphs/{name}", "must be an integer 0..255"))

    _validate_compatible_editions(data.get("compatible_editions"), diags)
    _validate_edition_consistency(data, diags)
    _validate_permissions(data.get("permissions"), diags)

    return ValidationResult(not any(d.level == "error" for d in diags), diags)


def validate_lens(data: Any) -> ValidationResult:
    """Validate a ``ucode-lens/1`` manifest and return structured diagnostics."""
    diags: List[Diagnostic] = []
    if not isinstance(data, dict):
        return ValidationResult(False, [_error("/", "LENS manifest must be a mapping")])

    fmt = data.get("format")
    if fmt != LENS_FORMAT:
        diags.append(_error("/format", f"format must be {LENS_FORMAT!r}, got {fmt!r}"))

    for key in ("id", "name", "version"):
        _require_str(data, key, diags)

    _optional_str(data, "description", diags)
    _optional_str(data, "edition", diags)

    coverage = data.get("coverage")
    if coverage not in LENS_COVERAGE_LEVELS:
        diags.append(
            _error(
                "/coverage",
                f"coverage must be one of {', '.join(LENS_COVERAGE_LEVELS)}, got {coverage!r}",
            )
        )

    extractor = data.get("extractor")
    if not isinstance(extractor, dict):
        diags.append(_error("/extractor", "extractor must be an object"))
    else:
        if not isinstance(extractor.get("module"), str) or not extractor.get("module"):
            diags.append(_error("/extractor/module", "module must be a non-empty string"))
        for key in ("class", "source"):
            if key in extractor and (
                not isinstance(extractor.get(key), str) or not extractor.get(key)
            ):
                diags.append(_error(f"/extractor/{key}", f"{key} must be a non-empty string"))
        if "kind" in extractor and extractor.get("kind") not in EXTRACTOR_KINDS:
            diags.append(_error("/extractor/kind", "kind is not a recognised extractor kind"))

    _validate_compatible_editions(data.get("compatible_editions"), diags)
    _validate_edition_consistency(data, diags)
    _validate_permissions(data.get("permissions"), diags)

    output = data.get("output")
    if output is not None:
        if not isinstance(output, dict):
            diags.append(_error("/output", "output must be an object"))
        else:
            if output.get("kind") != "semantic-state":
                diags.append(_error("/output/kind", "output.kind must be 'semantic-state'"))
            fields = output.get("fields")
            if fields is not None and (
                not isinstance(fields, list)
                or not all(isinstance(field, str) and field for field in fields)
            ):
                diags.append(_error("/output/fields", "output.fields must be a list of non-empty strings"))
            if "target" in output and not isinstance(output.get("target"), str):
                diags.append(_error("/output/target", "output.target must be a string"))

    return ValidationResult(not any(d.level == "error" for d in diags), diags)


def _load_yaml(path: Path) -> Dict[str, Any]:
    try:
        import yaml
    except ImportError as exc:  # pragma: no cover - product environment ships PyYAML
        raise RuntimeError("PyYAML is required to load connector manifests") from exc

    with open(path, "r", encoding="utf-8") as handle:
        payload = yaml.safe_load(handle) or {}
    if not isinstance(payload, dict):
        raise ValueError(f"{path} does not contain a YAML mapping")
    return payload


def load_manifest(path: Path) -> Dict[str, Any]:
    """Load a connector manifest (YAML) into a dict.

    Raises the same errors as :func:`_load_yaml`; use :func:`validate_skin_file`
    or :func:`validate_lens_file` first when the input may be untrusted.
    """
    return _load_yaml(Path(path))


def validate_skin_file(path: Path) -> ValidationResult:
    """Load and validate a ``*.skin.yaml`` file on disk."""
    try:
        data = _load_yaml(Path(path))
    except (OSError, ValueError, RuntimeError) as exc:
        return ValidationResult(False, [_error("/", f"failed to load SKIN manifest: {exc}")])
    return validate_skin(data)


def validate_lens_file(path: Path) -> ValidationResult:
    """Load and validate a ``*.lens.yaml`` file on disk."""
    try:
        data = _load_yaml(Path(path))
    except (OSError, ValueError, RuntimeError) as exc:
        return ValidationResult(False, [_error("/", f"failed to load LENS manifest: {exc}")])
    return validate_lens(data)


def discover_skin_files(root: Path) -> List[Path]:
    """Every ``*.skin.yaml`` manifest beneath ``root``, in stable order."""
    return sorted(path for path in Path(root).rglob("*.skin.yaml") if path.is_file())


def discover_lens_files(root: Path) -> List[Path]:
    """Every ``*.lens.yaml`` manifest beneath ``root``, in stable order."""
    return sorted(path for path in Path(root).rglob("*.lens.yaml") if path.is_file())


def match_edition(
    connector: Dict[str, Any],
    edition: str,
    version: Optional[str] = None,
    sha256: Optional[str] = None,
) -> EditionMatch:
    """Check whether a connector declares compatibility with an exact edition.

    Matching is strongest-first: an explicit ``compatible_editions`` entry with
    a SHA-256 fingerprint is required to satisfy the ``verified`` treatment; a
    connector that declares no compatible editions is accepted on version alone
    (the ``configured`` treatment) and reports a warning saying so.
    """
    if not isinstance(connector, dict):
        return EditionMatch(False, [_error("/", "connector must be a mapping")])

    declared = connector.get("compatible_editions")
    if not declared:
        return EditionMatch(
            matched=True,
            edition=edition,
            version=version,
            diagnostics=[
                _warning(
                    "/compatible_editions",
                    "connector declares no compatible_editions; "
                    "accepted on version metadata only (configured, not verified)",
                )
            ],
        )

    candidates: List[Dict[str, Any]] = []
    for entry in declared:
        if not isinstance(entry, dict):
            continue
        if edition and entry.get("edition") == edition:
            candidates.append(entry)

    if not candidates and version:
        candidates = [entry for entry in declared if entry.get("version") == version]

    if not candidates:
        return EditionMatch(
            False,
            edition=edition,
            version=version,
            diagnostics=[
                _error(
                    "/compatible_editions",
                    f"no compatible edition matches edition={edition!r} version={version!r}",
                )
            ],
        )

    candidate = candidates[0]
    fingerprints = candidate.get("fingerprints") if isinstance(candidate.get("fingerprints"), dict) else {}
    expected_sha = fingerprints.get("sha256")

    if expected_sha:
        if not sha256:
            return EditionMatch(
                matched=True,
                edition=edition,
                version=version,
                diagnostics=[
                    _warning(
                        "/compatible_editions/0/fingerprints/sha256",
                        "connector requires a SHA-256 fingerprint but none was supplied; "
                        "version matched, fingerprint not verified",
                    )
                ],
            )
        if sha256.lower() != expected_sha.lower():
            return EditionMatch(
                False,
                edition=edition,
                version=version,
                diagnostics=[
                    _error(
                        "/compatible_editions/0/fingerprints/sha256",
                        f"fingerprint mismatch: expected {expected_sha}, got {sha256}",
                    )
                ],
            )
        return EditionMatch(
            True,
            edition=edition,
            version=version,
            fingerprint_verified=True,
        )

    return EditionMatch(
        True,
        edition=edition,
        version=version,
        diagnostics=[
            _warning(
                "/compatible_editions/0",
                "compatible edition matches by version but declares no SHA-256 fingerprint",
            )
        ],
    )
