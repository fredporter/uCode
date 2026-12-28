# Sprint E (Expansion) — Teletext-style Vault Reader

> Status: **complete** (2026-08-17).
> Parent work: Sprint A–E (glyph atlas → sextant seeds → layer maps → terminal → teletext) is complete and pushed.
> Companion doc: `docs/TELETEXT_ARCHITECTURE.md` (teletext-style vault reader).
> Direction: uCode builds its **own** Ceefax-inspired teletext view for
> published vault content — not a repurposing of BBC Ceefax pages.

## Where we are (baseline)

- The Teletext tab reads **published vault content** over `/api/library/*`
  (Documentation / Global Knowledge / Learning libraries), renders boxed
  double-height titles, separated-graphics bars, and rotating subpages with
  fastext navigation. Backend runs from `~/Code/uCore/backend`:
  `python3 -m app --host 127.0.0.1 --port 8484`.
- Tech debt closed today: workspace task commands fixed, Playwright golden
  harness added (`pnpm test:golden`, uCore-host side — not runnable in this
  repo), Ceefax reconciliation doc written.
- Close-out note (Sprint E residual, in-repo): E1/E2 landed in GridCore and
  are consumed by the in-repo viewport `TeletextWidget` behind an injected
  `BuilderContext` (F2 S2, 2026-12-12); live fetching and Vue-duplicate
  deletion remain uCore-host work under `[00afe]`. This repo's reader model
  lives in `packages/gridcore/src/teletext/` (`reader-model.ts`,
  `reader-renderer.ts`, `reader-state.ts`), not the `frontend-vue/...` path
  originally written below.

## Goal

Ship the Teletext tab as a **teletext-style viewer for uCode's own vault
content**: Bedstead (SAA5050) rendering at 16:9, double-height titles,
separated-graphics bars, fastext and subpage rotation — driven by
`/api/library/*` vault libraries rather than external Ceefax content.

## Workstreams

### 1. Unification (from `TELETEXT_ARCHITECTURE.md`)

- [x] **E1** — Extract the Vue teletext page model + helpers from
      `UCodeSurface.vue` into `frontend-vue/src/grid-core/teletext/` with
      identical behaviour (`TeletextPage`, `TeletextBuilder`, control-code
      writers). Verify: golden + vue-tsc + manual page 250.
      *(Landed in GridCore as `reader-model.ts`/`reader-renderer.ts`; the
      in-repo viewport consumer arrived with F2 S2, 2026-12-12.)*
- [x] **E2** — Re-point those types/helpers at the canonical
      `@udos/gridcore` teletext package; delete the local duplicates.
      *(In-repo half landed F2 S2: `TeletextWidget` renders via
      `teletextContent` + `renderReaderTeletextPage` behind an injected
      `BuilderContext`; live `/api/library/search` fetching remains in the
      uCore host per `[00afe]`, so the Vue-side duplicate deletion is a host
      follow-up, not this repo's.)*
- [ ] **E3** — Adopt the shared page JSON schema (rows × cols cells with
      char/fg/bg/doubleHeight/mosaic) in Python `/api/ceefax/*`.
      *(Superseded by Decision 2: the Python `/api/ceefax/*` store is
      deprecated for this surface. Do not implement as written; revive only
      as a separate Python/API card with contract tests if Decision 2 is
      reversed. `ucode_runtime/ceefax.py` has no in-repo caller.)*
- [ ] **E4** — Add a vault-doc `TeletextPageProvider` in gridcore and feed the
      Vue shell from it.
      *(Superseded by the `BuilderContext` seam (F2 S2): `TeletextWidget`
      renders `teletextContent` + `renderReaderTeletextPage` from an injected
      context; host adoption and live fetching are owned by `[00afe]`. The
      static/demo `TeletextPageProvider` remains for surface-mode pages.)*

### 2. Reader polish

- [x] Subpage **hold** (freeze auto-rotation; resume on demand).
      *(Close-out first pass, in-repo: `subpageHold` state in GridCore plus
      widget auto-rotation (default 4000 ms, `subpageRotationMs: 0`
      disables) and the `H` key — see `TELETEXT_ARCHITECTURE.md`.)*
- [ ] **Search page** — type a title, jump to the matching doc page.
      *(Deferred to a follow-up pass: no page allocated — P199 is the
      sub-index in both models — and no entry-key decision yet.)*
- [x] Direct **page-number entry** (3-digit, Ceefax-style).
      *(Done in-repo: `enterTeletextDigit` (100–899) in `reader-state.ts`;
      the widget shows a pending `P2··` label in the live region and the
      status-row overlay, with a 1.5 s entry timeout.)*
- [x] Fastext labels on every page (not just index/help).
      *(Done for the reader path: `renderReaderTeletextPage` writes the
      FASTEXT stripe (row 23 at 74×25) for every page; goldens assert it
      tiles the full width 19/19/18/18.)*

### 3. Content richness

- [ ] **Mosaic logo / Test Card F** (sextant graphics on a dedicated page,
      e.g. page 199 or a uCode logo page).
      *(Deferred: P199 is the sub-index in both models, and the wordmark seed
      (`seeds/gridcore/grids/uCode-wordmark.json`, 8×3 monogram) needs a
      scale/layout decision. Assets exist: `BUILTIN_MOSAIC_STAMPS`,
      `graphicsPage()` at P104.)*
- [ ] More vault sources/sections (decide which in the morning — see open
      questions).
      *(Host page-allocation decision — deferred with `[00afe]`.)*
- [ ] **Feed-backed pages** from `/api/ceefax/feed/latest` (Python store),
      rendered through the shared page JSON.
      *(Deferred with E3: the Python store is deprecated per Decision 2.)*

### 4. Rendering polish

- [ ] Flash/steady animation timing (currently static).
      *(Mostly done for the canvas path: `CanvasViewport.ensureBlink` runs a
      500 ms toggle honoured by the reduced-motion policy
      (`resolveMotionPolicy().allowBlinkTimer`); text cells blink. Caveats:
      mosaic cells are drawn before the blink check, so a flash attribute on
      a mosaic cell is not honoured visually, and `DOMViewport`'s CSS blink
      ignores reduced motion — parity is F5 work; `TeletextWidget` uses
      canvas only.)*
- [ ] Colour-coded section headers per library.
      *(Partial: `page.colour`/`lib.colour` drives the separated-graphics bar
      and the boxed-title border; the row-0 masthead is always blue (bg 4)
      and body always fg 7. Row-0 per-library tint is deferred to F5.)*
- [ ] Double-height split + mosaic verification across all pages.
      *(Goldens cover P100–104/199/200/250/888 + classic P102; the close-out
      adds systematic dh-pair and mosaic round-trip assertions — see
      `reader-golden.test.ts`.)*

### 5. Font fidelity (Bedstead)

MODE7GX3 removed; Bedstead (12×20, true SAA5050, CC0) is now the sole
Teletext face.

- [x] Obtain Bedstead (BDF bitmap + OTF outline from bjh21.me.uk/bedstead);
      vendored at `uCore/frontend-vue/public/fonts/bedstead-20.bdf` and
      `bedstead.otf`.
- [x] Add a **12×20** Bedstead bake: `uCode/scripts/bake-bedstead-atlas.mjs`
      reads the BDF directly (pixel-perfect, no FontForge needed) → writes
      `glyph-atlas.bedstead.json` (12×20, cell 24×40 @2×). Bakes ASCII +
      box-drawing (U+2500–257F) + block elements (U+2580–259F) + 2×3 sextants
      (U+1FB00–1FB3B) so the teletext view renders the same symbols/blocks as
      Terminal.
- [x] Add a renderer for 12×20 (`bedsteadRenderer`, mosaic + atlas) in
      `gridui-canvas` + the Pixel Editor; `renderHalf` 10/10 split confirmed,
      mosaic `subH = glyphH/3` ≈ 6.67 rows.
- [x] Remove MODE7GX3: deleted `MODE7GX3.TTF`, `glyph-atlas.teletext.json`,
      `bake-teletext-atlas.mjs`, the `G0Renderer` class, and all
      `mode7gx3`/`teletextFont` references. Teletext, Grid, Layer and the
      Pixel Editor now use Bedstead; the Glyphs tab has Terminal + Bedstead.
- [x] Regenerate golden baselines (default teletext face changed to Bedstead).

## Verification

In-repo gate (this repository; run from the repo root):

- `python3 scripts/check_docs_drift.py` and
  `python3 -m pytest tests/test_docs_drift.py -q` — documentation drift.
- `npm run -w @udos/gridcore build`, then the focused reader suites
  (`reader-state`, `reader-model`, `reader-renderer`, `reader-golden`,
  `bedstead-atlas`) and
  `npm run -w @udos/viewport-renderer test -- --run test/teletext-widget.test.ts test/accessibility-widgets.test.ts`.
- `cd packages/gridcore && npx tsc --noEmit && npx vitest run`, and
  `npm test` at the root.

Host-side evidence (after `[00afe]`, in uCore — not runnable here):
`pnpm test:golden` Playwright baselines and `vue-tsc --noEmit` remain the
host gate. Manual/host check: long doc at P250 rotates, `H` holds/resumes,
PageDown steps subpages, 3-digit entry, FASTEXT, reduced-motion steady.

## Decisions (resolved 2026-08-17)

1. **Content** — uCode's own vault content (Documentation / Global Knowledge /
   Learning) rendered in a teletext style; not BBC Ceefax pages.
2. **Content authority** — the Vue reader builds pages client-side from
   `/api/library/*`; the Python `/api/ceefax/*` store is deprecated for this
   surface.
3. **Font** — Bedstead (SAA5050) is the default and sole Teletext face;
   MODE7GX3 removed.
4. **Layout** — 74×25 native 12×20 cells at 16:9 (`fit-exact`), no stretching.
5. **Unification (E1–E4)** — deferred at the time; since resolved in-repo
   half by F2 S2 (GridCore reader behind `BuilderContext`), with the host
   half owned by `[00afe]`. E3/E4 as written are superseded (see Workstreams).

## Next steps (optional polish)

- Subpage hold (close-out first pass) and search page (deferred; needs a
  page-number/entry-key decision). 3-digit page entry is done.
- Mosaic logo page (uCode wordmark or a Test Card F style page) — deferred;
  needs a page allocation and artwork scale decision.
- Flash timing and colour-coded section headers — canvas blink verified in
  the close-out; row-0 per-library tint and `DOMViewport` reduced-motion
  parity deferred to F5. Feed-backed pages deferred with E3.
