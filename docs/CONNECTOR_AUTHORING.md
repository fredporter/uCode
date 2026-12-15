# Authoring SKIN and LENS connectors

**Status:** Active authoring guide
**Contract:** `ucode-skin/1` / `ucode-lens/1` (see `SOFTWARE_LIBRARY_CAPSULE_SPEC.md`)

A SKIN changes how a title *looks*; a LENS changes what the runtime can
*observe* about it. Both ship as one YAML manifest beside the connector code
or assets it describes, and both are validated by the same runtime code no
matter who wrote them. This guide is the third-party authoring entry point
for Sprint 10's productisation: the schemas, the validator, the permission
policy, and the packaging rules an external author needs.

## The two manifests

### SKIN — `*.skin.yaml`

```yaml
format: ucode-skin/1            # required, exact
id: my_skin                     # required, snake_case is conventional
name: My Skin                   # required
version: "1.0"                  # required
description: ...                # optional
author: ...                     # optional

palette:                        # required, non-empty
  '0': '#000000'                # index keys '0'-'7' are canonical (BBC colours)
  # ...                         # named keys validate with a migration warning

character_mappings: []          # optional; source -> target char/colour
teletext_overrides: {}          # optional; per-row fg/bg/bold/double_height/flash
glyphs: {}                      # optional (legacy shape, retained)
teletext_glyphs: {}             # optional; name -> code 0..255
sprites: {}                     # optional (legacy shape, retained)
sounds: {}                      # optional; name -> path string

compatible_editions:            # optional; exact edition + version (+ sha256)
  - edition: my-title-1.0
    version: "1.0"
    fingerprints:
      sha256: "<64 hex chars>"

permissions:                    # optional; see Permission policy below
  filesystem: read_only
  network: false
  max_memory_mb: 64
  timeout_sec: 30.0
```

### LENS — `*.lens.yaml`

```yaml
format: ucode-lens/1            # required, exact
id: my_lens
name: My LENS
version: "1.0"
description: ...                # optional
edition: my-title-1.0           # optional label; must be one of compatible_editions

coverage: state-observed        # required; one of the five levels below

extractor:                      # required; LENS is always code + sidecar
  module: my_lens               # required
  class: MyLensExtractor        # optional
  source: programs/my/lens/my_lens.py   # optional
  kind: printed-snapshot        # optional; emulator-memory-map | printed-snapshot | container-snapshot

compatible_editions: [...]      # same vocabulary as SKIN
permissions: {...}              # same vocabulary as SKIN

output:                         # optional declaration of the semantic shape
  kind: semantic-state          # must be exactly this when present
  fields: [level_state, score]  # semantic field names the extractor produces
  target: uvox/2                # where the export is consumed
```

LENS coverage levels, weakest to strongest: `framebuffer-only`,
`input-aware`, `state-observed`, `world-extracted`, `fully-semantic`. Declare
only the strongest level you have *verified*; the Library refuses a connector
whose declared coverage disagrees with the catalogue record.

## Permission policy

A `permissions` block is a *request*. Shape validation checks the vocabulary
(filesystem mode, boolean network, non-negative budgets); the **policy**
check then judges the request against the ceiling the Library will grant:

| Field | Safe default (omitted) | Ceiling (refused beyond) |
| --- | --- | --- |
| `filesystem` | `read_only` | `scoped_write` |
| `network` | `false` | `true` |
| `max_memory_mb` | `64` | `256` |
| `timeout_sec` | `30.0` | `120.0` |

Omitted fields take the safe default — a connector that declares nothing is
always inside policy. A grant beyond the ceiling is **not silently trimmed**:
the title cannot launch until the manifest is fixed. The numbers mirror
`CapsulePermissions` in `ucode_runtime/capsule_package.py`, so a connector
and the capsule it ships inside share one vocabulary. In code:
`DEFAULT_CONNECTOR_PERMISSIONS`, `PERMISSION_POLICY_CEILING`,
`normalize_permissions`, and `check_permissions_policy` in
`ucode_runtime/connector.py`.

## Validating your manifests

```
python3 scripts/check_connectors.py path/to/my.skin.yaml
python3 scripts/check_connectors.py path/to/my-lens-directory/
python3 scripts/check_connectors.py --all        # every committed connector
```

`--all` (the no-argument default) scans `programs/` **and** the valid
fixtures under `tests/fixtures/connectors/` — 22 manifests at the Sprint 10
closeout (17 committed program connectors + 5 valid fixtures). The
intentionally malformed fixtures (`malformed.*`) are excluded from `--all`
and stay asserted-invalid by the pytest suite; pass them explicitly to see
them fail with exit 1.

The checker runs the runtime validator and the policy check, printing one
diagnostic per problem with its JSON-pointer path (`/palette/0`,
`/permissions/max_memory_mb`, …). Exit code 0 means every manifest is valid
*and* inside policy. From Python:

```python
from ucode_runtime.connector import validate_skin_file, check_permissions_policy

result = validate_skin_file(path)          # shape + structured diagnostics
violations = check_permissions_policy(manifest["permissions"])  # policy ceiling
```

The GridSmith SDK (`agents/gridsmith`, `SKIN-Weaver` / `LENS-Craft`) emits
the same envelopes; the emitted fixtures round-trip through the Python
validator (`tests/test_connector_roundtrip.py`).

## Version matching

`compatible_editions` entries name an exact edition and version, optionally
with a SHA-256 fingerprint of the media. The Library matches
strongest-first: a fingerprinted entry verified against the supplied digest
is the `verified` treatment; a version-only match is `configured`; a
connector that declares no compatible editions at all is accepted on version
metadata alone, with a warning saying so. If a manifest also carries a
top-level `edition` label, it must name one of the declared compatible
editions — the validator rejects a label that contradicts the match list.

## Packaging and updates

- **Placement.** SKINs live beside the assets they restyle
  (`programs/<title>/skin/*.skin.yaml`); LENS sidecars live beside the
  extractor module (`programs/<title>/lens/*.lens.yaml`). One sidecar per
  connector; do not duplicate a manifest into a second directory.
- **Catalogue references.** The catalogue (`library/catalogue.json`) points
  at connectors by repository-relative path. A reference that escapes the
  repository, a manifest that fails validation, an edition mismatch, or a
  permissions grant beyond the ceiling all block launch with a named reason
  — the catalogue list, probe, and launch plan share one predicate, so a
  title is never shown launchable and then refused.
- **Capsule packaging.** `ucode_runtime/capsule_package.py` packs a capsule
  directory into a `.ucapsule` archive with a SHA-256 integrity manifest and
  quarantines it until the user authorizes it. Connector manifests inside a
  capsule are checked like any other file; the capsule's own declared
  permissions travel in its manifest and follow the same vocabulary.
- **Updates.** Bumping a connector `version` re-runs the same gates: shape,
  edition match (re-pin the fingerprint if the media changed), coverage
  agreement, and the policy ceiling. A stale fingerprint refuses launch
  rather than quietly accepting new media under an old connector.

## Diagnostics reference

Every finding is a `Diagnostic` (`level`, `path`, `message`); `error` blocks,
`warning` informs (the one warning authors meet in practice is the
named-palette migration nudge). Common paths: `/format`, `/id`, `/name`,
`/version`, `/palette/<key>`, `/coverage`, `/extractor/module`, `/edition`,
`/output/kind`, `/permissions/<field>`. The full shape contract is the JSON
Schema pair in `schemas/skin/` and `schemas/lens/`; tests pin the schema and
the hand-written validator to each other (`tests/test_connector_schema_mirror.py`)
and sweep every committed manifest (`tests/test_connector_reconciliation.py`).
