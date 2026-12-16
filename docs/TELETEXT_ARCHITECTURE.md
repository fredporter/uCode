# Teletext-Style Vault Reader — Architecture

**Status**: current (2026-08-17)
**Purpose**: The Teletext tab is uCode's **own Ceefax-inspired teletext-style
view** for published vault content. It does **not** repurpose BBC Ceefax pages —
it renders vault libraries/docs in a teletext visual language (double-height
titles, separated-graphics bars, 2×3 mosaics, fastext, rotating subpages).

## Implementation

In-repo implementation (this repository):

- GridCore owns the canonical reader model/renderer/state in
  `packages/gridcore/src/teletext/` (`reader-model.ts`, `reader-renderer.ts`,
  `reader-state.ts`, re-exported from `@udos/gridcore`).
- The viewport `TeletextWidget`
  (`packages/viewport-renderer/src/widgets/TeletextWidget.ts`) consumes it
  behind an injected `BuilderContext` (F2 S2): pages come from
  `teletextContent` + `renderReaderTeletextPage`, never from widget-local
  fetching. Live `/api/library/search` fetching stays in the uCore host
  (`[00afe]`); the widget only renders what the injected context describes.
- Builds pages: index `100`, news `101`, sub-index `199`, help `888`, and
  doc list/content pages (`200+`, `300+`, `400+` in the reader shelves).
- Renders through `CanvasViewport` with the Bedstead (SAA5050) font,
  74×25 native cells at 16:9 (`fit-exact`) — the **tall** cell register
  (3×5 dots) of `docs/GRID_CELL_ALGEBRA.md`. The host Vue shell
  (`uCore/frontend-vue/.../UCodeSurface.vue`) is the host-side consumer and
  convergence target under `[00afe]`, not an in-repo file.

### Page anatomy

- **Row 0** — header bar (always blue, bg 4; page, channel, clock). Per-library
  tint currently reaches only the separated bar and the boxed-title border;
  row-0 tint is deferred to F5.
- **Row 1** — flashing NEWFLASH banner or a separated-graphics colour bar
  (`page.colour`/`lib.colour`).
- **Rows 2–5** — boxed double-height title (2×3 sextant edges).
- **Rows 6+** — body lines (vault content, doc titles/previews), always fg 7.
- **Row −2** (row 23 at 74×25) — fastext (4 colour-coded F1–F4 links), written
  for every reader page and tiling the full width (19/19/18/18 at 74 cols).
- **Row −1** — status bar (page, channel, subpage, clock).

### Controls

- Number keys `0–9` — 3-digit page entry (100–899) with a pending `P2··`
  label announced live and shown in the status row; 1.5 s entry timeout.
- `F1–F4` — fastext shortcuts.
- `ESC` / `B` — back (navigating to a new page clears any subpage hold).
- `H` — hold/resume subpage auto-rotation; the status text announces “Held.”.
- `PageDown` / `PageUp` — subpage step on a paged page, page delta otherwise
  (widget-local routing; the global key bindings are unchanged).
- Subpages auto-rotate (default 4000 ms, `subpageRotationMs: 0` disables)
  when the page is paged, not held, not in graphics mode, and the motion
  policy allows it (no auto-rotation under reduced motion). Multi-screen
  docs paginate into subpages. Surface-mode pages are excluded from
  rotation (they carry a subpage count but no subpage bodies to re-render).

### Flash / steady

`CanvasViewport.ensureBlink` toggles blink cells every 500 ms unless the
motion policy forbids a blink timer (reduced motion ⇒ steady). The blink
check precedes the mosaic branch, so flash is honoured on mosaic cells too
(`[11d1a]` S1). `DOMViewport` honours reduced motion via its
`(prefers-reduced-motion)` media query (verified in the `[11d1a]` S0 audit;
blink-timing parity with canvas remains F5 work, and `TeletextWidget` uses
canvas only).

Double-height rendering (`[11d1a]` S2): the top cell of a `dh` pair draws
the glyph once, stretched over two rows (`scaleY=2`); the bottom cell is
background-only rather than a second stretched copy. Model unchanged
(`reader-model` still emits both halves).

## Font

Bedstead (SAA5050, CC0, bjh21.me.uk/bedstead) is the **sole** Teletext face.

- BDF vendored at `uCore/frontend-vue/public/fonts/bedstead-20.bdf` (12×20).
- Baked to `glyph-atlas.bedstead.json` (394 glyphs; the seed JSON, the
  `BEDSTEAD_ATLAS` keys and the `BEDSTEAD_PIXELS` rows agree exactly —
  verified in the `[11d1a]` S0 audit) by
  `uCode/scripts/bake-bedstead-atlas.mjs`: ASCII + box-drawing (U+2500–257F) +
  block elements (U+2580–259F) + 2×3 sextants (U+1FB00–1FB3B).
- MODE7GX3 is removed.

## Deprecated / deferred

- The Python `/api/ceefax/*` store (`ucode_runtime/ceefax.py`) is no
  longer the content path — vault libraries via `/api/library/*` are
  (Decision 2 in `SPRINT_E_PLAN.md`). E3 (shared page JSON in Python) and
  feed-backed pages are superseded/deferred with it.
- `packages/gridcore/src/teletext/` (canonical TypeScript page model) **is**
  consumed in-repo by `TeletextWidget` behind the injected `BuilderContext`
  seam (F2 S2). The `TeletextPageProvider` is the static/demo surface-mode
  provider; host adoption of the Vue shell is owned by `[00afe]`.
- Reader shelves (200/300/400) and the static provider's shelves
  (300/400/500) are separate modes; this is documented, not “fixed” by
  renumbering.
- Search page, mosaic logo/Test Card page, and row-0 per-library tint are
  deferred (see `SPRINT_E_PLAN.md`). `CONCEAL` is implemented (CP3,
  2026-12-16): the shared contract carries per-cell `concealed`,
  `interpretTeletextLine` flags cells from CONCEAL onward (reset at each
  row start, per authentic MODE 7), and both viewports render concealed
  ink as background. There is no in-page REVEAL code in MODE 7 — reveal
  is the next row, or a host-side clear of the flag.

## Verification

In-repo gate (this repository):

- `python3 scripts/check_docs_drift.py` +
  `python3 -m pytest tests/test_docs_drift.py -q`.
- Focused suites: gridcore `reader-state`, `reader-model`,
  `reader-renderer`, `reader-golden`, `bedstead-atlas`; viewport-renderer
  `teletext-widget`, `accessibility-widgets`.
- `cd packages/gridcore && npx tsc --noEmit && npx vitest run` and root
  `npm test`.

`vue-tsc --noEmit` and `pnpm test:golden` (Playwright baselines
`glyphs-terminal.png`, `glyphs-bedstead.png`) are uCore-host gates, listed
here only as host evidence.
