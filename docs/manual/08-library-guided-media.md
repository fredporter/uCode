# Library guided media import and keyboard equivalents

Sprint 7 — Software Library and first capsule: guided user-supplied media
flow with licence/provenance display, plus the original/corrected SKIN
toggle and basic LENS status exposed to non-developers.

## Discover, verify, configure, launch

A non-developer works in this order, in the Library tab / catalogue UI:

1. **Discover** — the catalogue index (`ucode-library/1`) lists every title
   with status (`research`, `configured`, `verified`, `enhanced`,
   `release`), edition, runtime adapter, media policy, compatibility
   evidence, missing capabilities and next owner. Teletext pages P600
   (index) and P601+ (one page per title, snapshot order) mirror the same
   facts for the reading surface.
2. **Verify** — `probe` reports entry/evidence availability; `verify`
   checks the entry SHA-256 against the compatibility evidence record.
   The single launch predicate decides all three, so list, probe and
   launch plan cannot disagree.
3. **Configure** — the title/edition page shows exact edition, runtime,
   media policy and checksums, licence/provenance notice, LENS coverage
   and validity, available SKINs, controls, learning links and
   compatibility evidence.
4. **Launch** — a launchable title opens through `ucode-session/1` into
   the unified Terminal. A blocked title shows its exact reason instead
   of a dead button.

## Guided user-supplied media

Proprietary media is never distributed and never silently downloaded.
For a `user-supplied` edition (for example the `elite` research record):

1. The Library shows the licence/provenance notice first: original media
   is not distributed by uCode; the user must provide a lawfully held
   image.
2. The user picks their own file. The Library checks the extension
   against the edition's accepted list (`.ssd`, `.dsd` for `elite`) and
   computes the SHA-256.
3. If checksums are pinned for the exact edition, the digest must match;
   a mismatch stops the flow with the exact reason. If no checksum is
   pinned yet, the flow reports `not-pinned` and the next step (select
   and document one exact edition) instead of pretending success.
4. Nothing is written to the repository and no host path is exposed;
   the import result is verification evidence only.

Route: `POST /api/ucode/library/{title_id}/media-import`
(`multipart/form-data`, file field `media`, 64 MiB cap). Response format
`ucode-library-media/1` carries `ready`, `extensionOk`, `checksumState`,
`sha256`, `licenceNotice` and `nextStep`.

## Original vs corrected SKIN, basic LENS status

Every title detail now carries:

- `lens.coverage` (framebuffer-only → fully-semantic), connector validity
  and edition-match diagnostics when a connector file is referenced, and
  `originalAvailable: true` — the original presentation is always
  derivable when the engine exposes it.
- `skins[]` with per-skin validity (`valid: true/false` for file-backed
  connectors under `ucode-skin/1`, `reason: builtin` for catalogue-\n  builtin skins such as `teletext-classic`). Toggling original/corrected
  is therefore a data-driven choice in the UI, never an invented claim:
  a skin only appears selectable when its connector validates.

## Keyboard equivalents (non-developer input)

Capsule console input is keyboard-first. Pointer and touch are mapped to
terminal keys, so every launchable title is fully operable without a
physical keyboard attached to the BBC side:

| Action | Keyboard | Pointer / touch equivalent |
| ------ | -------- | -------------------------- |
| Confirm / advance | Enter | Tap the highlighted control |
| Back / cancel | Escape | Tap Back |
| Commands | Type, then Enter | On-screen keypad / command chips |
| Stop a running title | Terminal Stop control | Same control (touch) |

The Library tab itself is pointer- and narrow-touch-selectable:
browsing, selecting a title, and launching are covered by the existing
browser acceptance tests for pointer and narrow touch-equivalent
selection.
