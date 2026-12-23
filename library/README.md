# uCode Library

The inspectable library that ships with uCode: catalogue, teletext
page sets and reference material for Modes 1 (terminal), 7 (teletext)
and 9 (spatial). Content here is data, not runtime code — hosts render
it, Sonic distributes it, global-knowledge documents the craft.

## Contents

- `catalogue.json` — library catalogue: 13 titles, covering every
  directory in `programs/` (`bob-parade` catalogued as research
  pending native engine proof; see its `missingCapabilities`).
- `teletext/after-hours/` — After Hours teletext page set
  (p700–p705) with manifest; the reference example for page authoring.

## Related

- Manual and modes: `docs/UCODE_MODES.md`, `docs/UCODE_RUNTIME_SPEC.md`
- Teletext architecture: `docs/TELETEXT_ARCHITECTURE.md`
- Software library capsules: `docs/SOFTWARE_LIBRARY_CAPSULE_SPEC.md`
- Craft and patterns live in global-knowledge `teletext/` and
  `tech/ucode-manual.md`; sync, never duplicate.

## Expansion queue

- More teletext page sets with manifests and 40-column proofs.
- Device reference entries per target (terminal, teletext, spatial).
