# Mode 7 — Teletext

The broadcast-page surface: teletext/viewport renderer, broadcast
pages and the AMOS bridge ([docs/UCODE_MODES.md](../../docs/UCODE_MODES.md)).
Architecture: [docs/TELETEXT_ARCHITECTURE.md](../../docs/TELETEXT_ARCHITECTURE.md).

## Geometry — three registers, do not mix them

- **74x25 reading register** — the vault reader's native cells at
  16:9 (`fit-exact`), tall 3x5-dot cell register. This is the modern
  default reading surface.
- **40x25 classic profile** — authentic MODE 7 geometry. It is the
  compatibility view and never the default (surface contract
  `classic-mode7-geometry`; geometry lives in
  `packages/gridcore/src/teletext/page.ts` as the single source).
- **80x24 authored page sets** — library page-set JSON such as
  [teletext/after-hours](../teletext/after-hours/manifest.json)
  (p700-p705, 2x3 mosaics, per-page sha256 in the manifest) is
  authored at 80 columns x 24 rows and rendered into whichever
  register the host selects.

## Surface sizing — the edition wins

How `TeletextWidget`
(`packages/viewport-renderer/src/widgets/TeletextWidget.ts`) sizes
its surface, pinned by
`packages/viewport-renderer/test/teletext-widget.test.ts`:

- **In-memory edition passed in:** the edition is the geometry
  truth. Its `columns`/`rows` size the surface, and the profile
  follows the sanctioned register matching its width — 40
  `classic`, 74 `reading`, 80 `wide`. An explicit `profile`
  option does not override a measurable edition: a classic set
  mounted with a conflicting profile still opens 40 wide, never
  stretched to the wide 80-column surface. Rows come from the
  edition too, so the wide After Hours set (80x24 authored)
  opens a 24-row surface, not the 25-row profile default.
  Non-finite or non-positive edition dimensions are ignored and
  the profile geometry stands.
- **Edition fetched by URL:** it cannot be measured before the
  fetch, so the surface opens at the explicit `profile` if the
  host gave one, else `wide` (80 columns). A host mounting a
  classic set by URL must pass `profile: 'classic'`; there is
  no post-fetch resize.
- **No edition:** the explicit `profile`, else the default
  74x25 `reading` register.

Measured against the library at 0172263: 19 manifests, 18 at
40x25 and 1 at 80x24, so 18 of 19 sets are classic-width and
depend on the edition-wins rule to open at their authored size.

## Page anatomy (reader)

Row 0 header bar (page, channel, clock); row 1 NEWFLASH banner or
separated-graphics colour bar; rows 2-5 boxed double-height title;
rows 6+ body; row -2 fastext (four colour-coded F1-F4 links tiling
the full width); row -1 status bar. Controls: 3-digit page entry
(100-899), F1-F4 fastext, ESC/B back, H hold, PageUp/PageDown
subpage step; subpages auto-rotate unless held or reduced motion
forbids it.

## Homes in this repo

- `packages/gridcore/src/teletext/` — canonical reader
  model/renderer/state.
- `packages/viewport-renderer` — `TeletextWidget` consumer; pages
  arrive via injected context, never widget-local fetching.
- `mode7/` — teletext tree (mapping, minecraft, spatial, uvox).
- `library/teletext/` — page sets with manifests; After Hours is
  the reference example for page authoring.

## Authoring notes

- Bedstead (SAA5050) is the sole teletext face; do not substitute.
- Double-height: the top cell of a pair draws the glyph stretched
  over two rows; the bottom cell is background-only. The model
  still emits both halves.
- Craft and patterns (fastext, mosaics, page numbering) live in
  global-knowledge `teletext/` — sync, never duplicate.
