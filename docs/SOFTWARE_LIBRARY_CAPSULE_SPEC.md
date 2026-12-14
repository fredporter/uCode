# uCode Software Library and Runtime Capsule Specification

**Status:** Active implementation contract  
**Version:** 0.2  
**Date:** 2026-08-30

## Purpose

The Software Library lets users launch supported modern and legacy software
without developer-mode wiring. A catalogue title references one or more
preconfigured Runtime Capsules, LENS connectors, SKINs, controls, learning
material, and compatibility results.

The catalogue may distribute open and licensed assets. Proprietary ROMs,
system files, disk images, and game media remain user supplied unless explicit
redistribution rights exist. A catalogue entry may describe and verify such
media without bundling it.

## Library model

```text
Software Library
  -> Title
      -> Edition / exact build
          -> Runtime Capsule
          -> LENS connector(s)
          -> SKIN package(s)
          -> Control profile(s)
          -> learning and technical notes
          -> compatibility fixtures
```

A title may offer three treatments:

- **authentic:** original software in a legacy capsule;
- **enhanced:** original software plus reversible LENS/SKIN enhancements;
- **adapted:** a BBCSDL/uCode implementation designed for modification.

## Catalogue record

```yaml
format: ucode-library/1
id: elite
title: Elite
summary: Space trading and combat
tags: [space, simulation, learning]
editions:
  - id: elite-bbc-example
    treatment: enhanced
    capsule: capsules/elite-bbc.capsule.yaml
    lens: [lens/elite-bbc-v1.lens.yaml]
    skins: [original, corrected, enhanced-wireframe]
    controls: [bbc-keyboard, modern-gamepad]
    media:
      distribution: user-supplied
      verification: checksums/elite-bbc.json
    compatibility: compatibility/elite-bbc.yaml
    learning: learning/elite-bbc.md
```

### Closeout fields

The Library closeout review asks every title for six facts: exact edition, launch
adapter, media source, compatibility evidence, missing capabilities, and next
owner. Three of them already had an owner in the record (`runtime`,
`mediaPolicy`, `evidence`); these three fields carry the rest.

| Reviewed fact         | Field                         | Meaning                                                                                                                          |
| --------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Exact edition         | `edition`                     | The exact build the Library would launch. A research record names what is still unselected and lists the gap below.               |
| Launch adapter        | `runtime`                     | The adapter that opens the edition: `bbc-console`, `bbc-emulator` or `container`.                                                  |
| Media source          | `mediaPolicy` (+ `media`)     | `catalogue-owned`, `user-supplied` or `research-only`, with edition, checksums and notices held in `media`.                        |
| Compatibility evidence| `evidence`                    | Path to a `ucode-compatibility-evidence/1` record. Without one, "Compatibility evidence is not recorded" must appear in the list. |
| Missing capabilities  | `missingCapabilities`         | Statements of what the edition cannot do yet. Empty only when the single launch predicate passes.                                  |
| Next owner            | `nextOwner`                   | The person who closes the remaining gap.                                                                                           |

```yaml
id: elite
edition: 1.0 (uCode adaptation; no exact BBC Micro Elite media edition selected)
runtime: bbc-emulator
mediaPolicy: user-supplied
missingCapabilities:
  - Exact BBC Micro Elite media edition is not selected
  - Compatibility evidence is not recorded
nextOwner: Fred Porter / uCode maintainer
```

A title is launchable exactly when `missingCapabilities` is empty: a record that
still owes a capability cannot be shown as playable, and a record shown as
playable must not be contradicting itself. `tests/test_software_library.py`
enforces that invariant and the presence of all three fields, and checks that
`docs/LIBRARY_CLOSEOUT_2026-12.md` names every catalogued title.

## Capsule record

```yaml
format: ucode-capsule/1
id: elite-bbc-example
treatment: enhanced

runtime:
  type: legacy
  engine: bbc-emulator
  engine_version: pinned
  machine: bbc-model-b
  entry: media/elite.ssd

media:
  policy: user-supplied
  verification: checksums/elite-bbc.json

display:
  source: framebuffer
  register: square
  aspect: 16:9
  compatibility_viewport: [320, 256]

input:
  profile: bbc-keyboard
  pointer: optional
  gamepad: optional

lens:
  connector: lens/elite-bbc-v1.lens.yaml
  coverage: state-observed

skin:
  default: corrected
  available: [original, corrected, enhanced-wireframe]

storage:
  saves: program-state

resources:
  network: disabled
  cpu_profile: authentic
  memory_limit: runtime-defined

provenance:
  source: external-user-media
  redistribution: prohibited
```

## Required lifecycle

Capsule engines implement:

- `probe` — report engine and dependency availability;
- `verify` — validate media and connector compatibility;
- `install` — prepare catalogue-owned, redistributable dependencies;
- `start` — launch an isolated session;
- `input` — accept keyboard, pointer, touch-equivalent, and controller events;
- `pause`, `resume`, `reset`, and `stop`;
- `snapshot` and `restore` where supported;
- `status` — report runtime, LENS, SKIN, and media health.

Installation never silently downloads proprietary software. Missing media is
reported in the normal library UI with a guided, non-developer setup flow.

The Library may implement catalogue browsing and redistributable proof
capsules before the GridCore release freeze. A legacy title cannot be promoted
to verified production compatibility until the exact edition, media policy,
runtime, controls, persistence behavior, and connector evidence pass the frozen
GridCore contracts.

## Connector contracts

### LENS coverage

Every edition declares the strongest verified coverage:

1. `framebuffer-only`
2. `input-aware`
3. `state-observed`
4. `world-extracted`
5. `fully-semantic`

LENS connectors identify the exact compatible edition using hashes, version
metadata, symbols, or other deterministic fingerprints.

### SKIN levels

1. `original` — unmodified presentation.
2. `corrected` — accurate scaling, aspect, palette, and latency.
3. `enhanced` — accessibility, typography, colour, controls, audio, and UI.
4. `reinterpreted` — GridCore or modern Teletext presentation from LENS state.
5. `spatial` — uCode 2 presentation from exported semantic state.

All enhancements are opt-in and reversible. The original presentation remains
available whenever the engine can expose it.

### Canonical connector manifests

SKIN and LENS connectors ship as YAML sidecars that conform to a single
envelope. The declarative contracts are `schemas/skin/ucode-skin-1.schema.json`
and `schemas/lens/ucode-lens-1.schema.json`; the runtime validator is
`ucode_runtime/connector.py`, which returns structured diagnostics instead of
failing fast.

```yaml
# *.skin.yaml
format: ucode-skin/1
id: teletext_classic
name: Teletext Classic
version: "1.0"
palette:                 # canonical: BBC colour indices 0-7
  '0': '#000000'
  # ...
character_mappings: []   # source asset -> target char/colour
teletext_overrides: {}   # per-row fg/bg/bold/double_height/flash
compatible_editions: []  # exact edition + optional sha256 fingerprints
permissions: {}          # filesystem/network/max_memory_mb/timeout_sec
```

```yaml
# *.lens.yaml
format: ucode-lens/1
id: repton
name: Repton LENS
version: "1.0"
coverage: state-observed   # one of the five levels below
extractor:
  module: repton_lens
  class: ReptonLensExtractor
  source: programs/repton/lens/repton_lens.py
compatible_editions: []    # exact edition + optional sha256 fingerprints
permissions: {}            # same vocabulary as capsules
output:                    # semantic-state shape, later consumed by uvox/2
  kind: semantic-state
  fields: [level_state, score]
```

#### Shape reconciliation

The repository grew two SKIN shapes and several LENS concepts before Sprint 10.
The canonical envelope reconciles them:

| Concern | Legacy shape A (apple-panic) | Legacy shape B (repton, elite, SKIN-Weaver) | Canonical |
| --- | --- | --- | --- |
| Envelope | `format`, `id`, `name`, `version` at top level | `skin: {name, version}` wrapper | flat `format`/`id`/`name`/`version` |
| Palette | named keys (`background`, `player`, ...) | index keys `'0'`-`'7'` | index keys `'0'`-`'7'`; named keys validate with a migration warning |
| Glyphs | `glyphs`, `teletext_glyphs`, `sprites`, `sounds` | `character_mappings`, `teletext_overrides` | both retained; `character_mappings`/`teletext_overrides` preferred |
| LENS | bare `.py` with no sidecar | `bridge/lens.py`, `bbc/lens.py`, `bbc/lens_rules.py`, `programs/*/lens/*.py` | one `*.lens.yaml` sidecar beside each program's connector, plus the extractor module |

LENS connectors stay **code + sidecar**: memory-map and printed-snapshot
extraction require real code, so the manifest declares the extractor module and
class while the `.lens.yaml` carries edition, coverage, permissions, and the
semantic output shape.

#### Permission policy (Sprint 10 enforcement)

`validate_skin` / `validate_lens` pin the *shape* of a `permissions` block.
The **policy** check (`check_permissions_policy` in `ucode_runtime/connector.py`)
enforces the ceiling the Library will actually grant, and the catalogue launch
gate (`_connector_failure` in `ucode_runtime/software_library.py`) refuses a
title whose connector asks for more — the grant is never silently trimmed:

| Field | Safe default (omitted) | Ceiling (refused beyond) |
| --- | --- | --- |
| `filesystem` | `read_only` | `scoped_write` |
| `network` | `false` | `true` |
| `max_memory_mb` | `64` | `256` |
| `timeout_sec` | `30.0` | `120.0` |

The defaults live in `DEFAULT_CONNECTOR_PERMISSIONS` and are the exact values
the GridSmith SDK emits (`SKIN-Weaver` / `LENS-Craft`) and `CapsulePermissions`
uses, so a connector and the capsule it ships inside share one vocabulary.
Title detail reports each connector's *effective* grant (`permissions`,
normalised through `normalize_permissions`) plus its policy verdict
(`permissionsPolicy.withinPolicy` and any violations). Authors validate with
`python3 scripts/check_connectors.py <path-or-dir>` — see
`docs/CONNECTOR_AUTHORING.md` for the full authoring guide, including the
top-level `edition` label consistency rule (`/edition` must name a declared
`compatible_editions` entry).

## Compatibility evidence

An edition is catalogue-ready only when it records:

- exact engine and software build;
- media/licence policy and provenance;
- required ROMs, libraries, and assets;
- deterministic verification hashes where lawful;
- boot and smoke-test procedure;
- expected screenshots or state assertions;
- input, audio, save, LENS, and SKIN results;
- known limitations and supported platforms.

Library status uses: `research`, `configured`, `verified`, `enhanced`, and
`release`. A generated program skeleton is not a verified or playable title.

## First vertical slice

The first capsule proves the contract with a small redistributable BBC program
or test fixture. Repton-class tile software follows because its map and entity
state make LENS verification tractable. Elite follows after memory/version
fingerprinting, save-state, presentation timing, and connector tests are
proven. An Amiga engine is a later uCode 1 capsule adapter, before any uCode 2
spatial interpretation.
