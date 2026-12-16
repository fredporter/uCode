# uCode Delivery Sprints — Compatibility to Spatial Handoff

**Status:** Active plan  
**Date:** 2026-08-26

This plan supersedes completion claims based only on generated scaffolds. A
sprint closes when its acceptance evidence passes in a clean environment.

The detailed post-backend frontend sequence and its interaction/character
contracts are defined in `GRIDCORE_INTERACTION_AND_CHARACTER_SPRINTS.md`.
GridCore work is executed and certified through the longer outcome gates in
`GRIDCORE_COMPLETION_MACRO_SPRINTS.md`; delivery advances to the Software
Library under the execution rules in
`UCODE1_COMPLETION_LONG_SPRINT_2026-08.md`. Catalogue infrastructure,
redistributable fixtures, and non-launchable research records may advance
before the GridCore release freeze. Production legacy compatibility claims,
emulator-backed enhancement, stable SKIN/LENS contracts, and the uCode 2
handoff remain gated by that freeze.

## Sprint 0 — Architecture and drift guard

**Goal:** Establish the two-generation, lattice-first source of truth.

- Publish `UCODE_ARCHITECTURE.md`.
- Publish the Software Library and Runtime Capsule contract.
- Align active indexes, runtime, adaptation, manual, and Minecraft documents.
- Mark contradictory uCode1/uCode2/uCode3/uCode4 material as historical.
- Add documentation checks for the non-regression statements.

**Exit:** active docs have one meaning for uCode 1, uCode 2, lattice, AMOS,
Teletext, capsule, LENS, SKIN, control, and `.uvox`.

**Exit checkpoint (2026-12-11):** Sprint 0 exit can be ticked term-by-term.

- `UCODE_ARCHITECTURE.md` **v1.0 LOCKED (2026-08-20)** is the single source of
  truth: two generations only (uCode 1 = product "uCode"; uCode 2 =
  experimental spatial), lattice-first GridCore (lattice → dot → cell
  register; square 2x2 / reading 3x5), 9 non-regression statements, and the
  `control -> capsule -> runtime events/state -> LENS -> GridCore -> SKIN`
  boundary. No Sprint 0 edit amended the locked body.
- `SOFTWARE_LIBRARY_CAPSULE_SPEC.md` **v0.2 (2026-08-30)** is the Software
  Library / Runtime Capsule contract (`ucode-library/1`, `ucode-capsule/1`,
  `ucode-lens/1`, `ucode-skin/1`), reconciling SKIN/LENS shape.
- Guard: `scripts/check_docs_drift.py` rules **R1–R6** (index links,
  coverage, architecture vocabulary, non-regression bullets kept,
  generation tokens, home paths). Exit terms verified green locally:
  `check_docs_drift.py → OK`; `tests/test_docs_drift.py` — 5 passed (repo
  clean, 3 negative controls, `is_historical()` closeout test). CI
  `docs-drift` job runs both the script and the tests. CI repair: run
  `154a9c1` failure `48334177792` was the macOS-generated lockfile missing
  Linux rollup optionals; fix commit `b35e0a1` (lockfile only, CI yaml
  untouched) → green run `48562890332` (build-and-test 20/22, docs-drift,
  connector-tests).
- Historical (guard `HISTORICAL` + `SUPERSEDED` banners pointing at the
  architecture): `UCODE_SPRINT0_BASELINE_2026-11-28.md`,
  `spatial/GRID_ALGEBRA_ARCHITECTURE.md`, `spatial/GRIDUI_SPEC.md`,
  `spatial/UDOS_SPATIAL_ALGEBRA_LOCKED_v1.2.md`,
  `spatial/UDOS_UCELL_VOXEL_MAPPING_v1.md`,
  `gridcore/GRID_ALGEBRA_COLUMN_SPECS_DRAFT_2026-07-01.md`,
  `gridcore/TERMINAL_TELETEXT_GRID_WORK_TAG.md`,
  `gridcore/12_v2_render_theme_and_gui_pipeline.md`,
  `gridcore/TERMINAL_BACKEND_UNIFICATION_PLAN.md`, plus `archive/`.
  `spatial/grid-spatial-event-model-candidate.md` stays active-as-candidate
  (not yet roadmapped, defines no contract).
- Manual aligned: MODE 7 40x25 = authentic compatibility view, modern
  reader default 74x25 reading register; chapter 4 lattice-first;
  chapter 5 `capsule.yaml` illustrative with canonical spec pointer;
  monolith targeted qualifiers + pointer to `docs/manual/` chapters.
- Minecraft/uCode 2 wording: datapacks are a **Sprint 11** target fed by
  frozen `uvox/2`, never direct BASIC translation; in-repo `uCode2/` is
  prototype/reference until Sprint 11.
- Deferred (explicitly out of Sprint 0): `uvox/2` freeze → Sprint 4;
  Minecraft correctness + `uCode2/RESET_AND_RESCAFFOLD_PLAN.md` creation →
  Sprint 11; SKIN/LENS productisation → Sprint 10; code-level `ucode3`
  lane in `runtimes/basic/core_py/snack_container/manifest.py` and legacy
  `runtimes/amos/ucode2/` package → follow-up cards (persisted manifest
  vocabulary needs a migration story); guard R7 affirmative-claim scanner
  and full-subdirectory index coverage → hardening follow-up; full manual
  rewrite → manual-enhancement work; uCore-side baseline items → Sprint 1
  series. Sprint 0 touched docs/CI only — no `packages/` source, hence no
  seed-asset change.

## Sprint 1 — BBCSDL runtime proof

**Goal:** Run real BBC BASIC through a stable uCode session.

**Status (2026-12-11, Sprint 1 bounded pass S1–S6):** In progress — the
orchestration half is closed; the SDL-visual half remains open. Canonical
engine discovery (manifest + size + SHA-256 verified, Console pinned),
`ucode-session/1` lifecycle, BBC BASIC Console PTY support, and the
source-loading adapter (text via verified `basrun`, tokenised direct) are
implemented with fixture coverage. This pass adds: constructor-injected
program-path allowlist + 1–512 dimension validation for SDL/Console
sessions; `BBCSDLProcessSession` lifecycle completion proven with a fake
engine through `ucode-session/1` (startup/stop timeouts, broken-pipe error
state, `engine:"sdl"` in status, idempotent stop, reader cleanup); the
library-mount contract (`cwd`/`UCODE_BBCLIB` + `libraryDir` status,
`requiresLibraries` gating); retirement of the obsolete mock
`/api/bbcsdl/*` bridge routes (410 Gone); and the orphan smoke fixture wired
as an opt-in real-engine test. **Blocked on Depot packaging (D2):** no
`bbcbasic-sdl-native-<profile>` or `bbcbasic-sdl-basrun` artifact exists yet,
so the real-engine marker test is recorded as skipped, not passed. SDL
frame/grid/audio capture and native pointer/touch/controller/resize remain
deferred (capabilities honestly `false`) to the frame-bridge work.

- Remove obsolete uCode1 bridge paths and correct engine discovery.
- Define `shell` and `bbcsdl` session protocols.
- Run immediate commands and both tokenised and plain-text `.bbc` files through
  an explicit source-loading/bootstrap adapter; do not assume they are the same
  on-disk format.
- Mount configured BBCSDL libraries.
- Forward keyboard, pointer, touch-equivalent, controller, and resize events.
- Add process, stop, timeout, and error integration tests.

**Exit:** uCore launches a BBCSDL fixture, accepts input, and receives
structured output without developer-only wiring.

**Gate:** process launch alone is not acceptance. The real-engine fixture must
write a deterministic marker or expose deterministic display state, and the
Terminal must receive that evidence through `ucode-session/1`.

## Sprint 2 — Terminal completion

**Goal:** Make the square-register 16:9 Terminal a dependable console.

- Present one unified PTY: normal shell commands at the prompt and `basic` /
  `bbcbasic` entering BBC BASIC Console in-process, with `QUIT` returning to
  the shell. Do not expose this as a manual runtime-mode switch.
- Complete navigation/control key handling, history, and scrollback.
- Visible connection state, reconnect, clear, run, stop, and restart.
- Align ANSI/VDU handling with canonical uCode terminal primitives.
- Add terminal WebSocket and visual regression coverage.

**Decisions frozen (Sprint 2 T0):** D1-A raw stream everywhere,
`PromptOwnership` retained only when the client declares BBC-prompt state via
the `mode` message; D2 trusted-localhost shell-first route
`/api/terminal/runtime/ws` (reverses the old close-1008 policy deliberately);
D3 default surface 48x27 exact square 16:9 (backend 40x25 pre-resize winsize,
observer-driven resize); D4 darwin-arm64 engine pinned, 127 stub elsewhere;
D5 Run=start/connect, Restart=stop+fresh process under the same session id
(backlog discarded), Clear=local view only, host-supplied session id;
D6 grid-snapshot goldens now, Playwright deferred to F5/uCore;
D7 VDU subset = 17 (colour) + 31 (TAB) + safe skip with correct arities;
D8 scrollback 1000 lines, server backlog 120k chars, WS cap 16384 bytes.

**Implementation checkpoint (2026-12-11, T1-T6):** C1 server unification
(shell-first unified PTY, restart, engine-missing 127-stub degradation,
inbound cap; real-engine tests skip-if-unresolved) → C2 gridcore stream
surface + stateful ANSI parser + VDU subset + raw WS transport → C3
widget keyboard/paste/IME/controls/state + TabHost 48x27 wiring → C4 CI
terminal-tests job, golden grid-snapshots, probe
shell→`basic`→`QUIT`→shell sequence, specs updated. `ucode-session/1`
unchanged (`session:"shell"` still declines). Remaining Sprint 2 scope is
the deferred list in the plan (Playwright matrix, SDL frame bridge, full
VDU semantics, uCore host mounting) — all outside this snapshot.

**Completion checkpoint (2026-12-12, T7):** the in-repo remainder closed
with regression evidence — bash parity for `basic()`/`bbcbasic()` (was
zsh-only; interactive bash now gets the minimal rcfile via `--rcfile` and
`BASH_ENV`), an in-repo `register_terminal_routes` registrar mounting
`/api/terminal/runtime/ws` (the uCore host adapter keeps resolving
`handle_terminal_runtime_ws` directly), real-WS integration tests
(shell→`basic`→`QUIT`→shell against a fake engine, oversized-frame cap,
120k-char backlog slice), stream-aware `clear()` (the legacy `clear()`
left stream scrollback intact, so cleared output resurrected on the next
feed), extended-colour SGR consumption (`38;5;n`/`48;5;n`/`38;2;r;g;b` no
longer misread trailing params as blink/foreground 0), Ctrl-D/Z/H keys,
and the `restart` terminal event in the runtime-info inventory. Sprint 2
is **complete in this repository**; the deferred list stands (Playwright
pixel matrix → F5/uCore harness, SDL frame bridge, full VDU semantics,
uCore host mounting/TS parity) — each needs its own out-of-repo or
engine-bound round, so no Sprint 2 claim is made for them here.

**Residual audit (2026-12-14, `[63722]`):** a bounded truth-up against
the T7 completion claim — geometry single-sourced at D3 48×27 (surface
default, transport mirror, `TERMINAL_COLS/ROWS`; 80×24 kept as
`LEGACY_TERMINAL_*` opt-in; Python 40×25 annotated pre-resize), the
local `defaultDispatcher` keep-and-labelled as a canned local demo (T1
verb inventory; retire/wire remains the `[e35fe]` narrow residual),
double-width deferred probe-only (no `dw` field; VDU 28/29 arity-safe
skip pinned by test), blink proven end-to-end (SGR 5 → cell → DOM
`.ucode-blink`), rendering-contract 42×27 row corrected to 48×27, and a
live demo acceptance run (48×27: shell → `basic` → `PRINT 6*7` → `42` →
`QUIT` → shell). No Sprint 2 claim changes; the deferred list stands
unchanged.

**Successor pass (2026-12-16, CP1–CP4) — T3/Q2 deferral closed:** the
shared cell contract gains additive `dw` (`left`/`right`) and `concealed`
fields (`13fb6bb`); the Terminal stream stores wide graphemes as dw pairs
and SGR 8/28 conceal→reveal, consuming VDU 14 as the zero-param page-mode
(`baec389`); teletext CONCEAL and viewport hide-ink landed in `ed7075e`;
this truth-up records it. VDU 13/28/29 window semantics stay arity-safe
skips. No Sprint 2 claim changes beyond the named deferral.


## Sprint 3 — Modern Teletext reader and graphics

**Goal:** Complete the 74x25, 16:9 reading-register vault experience.

- Move page state and builders out of the monolithic Vue surface.
- Add semantic lattice regions for mouse, touch, keyboard, and keypad actions.
- Complete FASTEXT, history, subpages, loading, error, and offline states.
- Add mosaic drawing, shapes, templates, reusable mastheads, and image-to-
  mosaic conversion.
- Maintain authentic 40x25 MODE 7 as a runtime compatibility view.
- Add editorial-quality golden pages.

**Implementation checkpoint (2026-12-12, S3-1–S3-5):** the in-repo reader core
is complete at the 74x25 reading register —

- **S3-1 geometry default:** `reading` (74×25) is the sanctioned default
  profile; `wide` (80×25, After Hours) and `classic` (40×25 MODE 7) remain
  runtime views. `DEFAULT_TELETEXT_COLS` now derives from the reading
  profile. The one pinned geometry that must not move — the layer lattice's
  classic page measure (`PAGE_CELLS`, 40×25) — now derives from
  `teletextGeometry('classic')` instead of the default constant, so the
  reader default never redefines the 80×96 canvas.
- **S3-2 actions:** one `dispatchTeletextAction` machine resolves page,
  FASTEXT, subpage, back, and keypad-input actions from mouse, touch, pen,
  keyboard, and keypad alike; FASTEXT lattice regions share the renderer's
  remainder-aware tiling (74 cols = 19/19/18/18), and the viewport widget's
  timed entry resolves through the same validity rules instead of a local
  copy.
- **S3-3 graphics:** reusable masthead slots (the write half of the After
  Hours slots), page templates, and midpoint ellipse/circle drawing join
  the existing paint/line/rectangle/fill/stamp/image-to-mosaic tools.
- **S3-4 host:** `TeletextWidget` defaults to the reading profile (explicit
  `profile: 'classic'` keeps the MODE 7 view; an After Hours edition still
  opens at 80 columns).
- **S3-5 goldens:** pages 101/102/103/104/199/888 render deterministically
  at 74×25 with full-width FASTEXT tiling, verified by
  `test/reader-golden.test.ts`; the classic view stays golden at 40×25.

Remaining for Sprint 3 close (uCore host side, tracked outside this repo):
the Vue surface adopting the extracted builders/state, the on-canvas
keypad, and browser goldens at desktop/touch breakpoints. No Sprint 3 claim
is made for those here.

## Sprint 4 — Lattice-first GridCore and `uvox/2`

**Goal:** Make all render and interchange models derive from the lattice.

- Promote lattice, dot, register, free-rectangle, and conversion types.
- Define `uvox/2`, behavior/state references, and the version 1 migration.
- Round-trip mixed square/reading layers, sprites, BOBs, interaction regions,
  assets, provenance, and geography.
- Freeze version 2 only after fixtures pass.

**Implementation checkpoint (2026-12-12, S4-1–S4-6):** the in-repo lattice
contract is complete —

- **S4-1 promotion:** `packages/gridcore/src/lattice/` names the lattice
  types: `LatticeRegister` bridges cell-layer `'tall'` and catalogue
  `'reading'` spellings (same 3×5-dot register), `latticeRegisterDots`
  derives from the register objects, and `freeRectFromDotRect` /
  `dotRectFromLatticeRect` convert the two free-rectangle spellings.
- **S4-2 schema + exporter:** `uvox/2` manifests state their lattice block
  (derived from `coordinates/dot` + `layers/layer-grid`), keep source-map
  identity per layer, carry grid-composer layers with registers, sprite/
  BOB definitions with live placements, teletext pages with profile,
  interaction regions, behavior/state refs, asset refs and elevation
  metadata. Export is deterministic (pinnable id/timestamp, computed
  SHA-256 provenance) and refuses duplicate layer ids inside one map.
- **S4-3 validator + importer:** the freeze gate never throws and reports
  path-addressed problems (lattice agreement, in-grid/range/duplicate
  cells, unique ids, BOB frames/budgets, reference resolution); the
  importer refuses invalid manifests and rebuilds layer maps, composer
  layers, BOB blitters, pages and regions.
- **S4-4 migration:** `uvox/1.0` → `uvox/2` is explicit, deterministic and
  lossless for what v1 holds (layer-derived ids, shared sextant table,
  `migratedFrom` provenance); migrated manifests pass the same gate.
- **S4-5 fixtures:** mixed square/reading maps (same layer id in two
  maps), sprite, live BOB placement, FASTEXT region, catalogue asset,
  elevation `z`, behavior/state refs and `placeRef` round-trip
  field-identically; 11 tamper cases are refused.
- **S4-6 freeze:** `docs/UVOX_V2_SPEC.md` records the frozen contract
  (spec version 1). The uCode 2 importer (Sprint 11) consumes it as-is.

Remaining for Sprint 4 close (consumer side, tracked outside this repo /
later sprints): the uCode 2 importer itself (Sprint 11) and semantic
state expansion (Sprint 10). No Sprint 4 claim is made for those here.

## Sprint 5 — Pixel, Grid, Layer, glyphs, and emoji

**Goal:** Finish the creation workflow over one shared project state.

- Unified searchable glyph/symbol/emoji catalogue and deterministic atlases.
- Pixel selection, transforms, zoom, animation frames, and previews.
- Grid selection, clipboard, region tools, pan, zoom, and gridline controls.
- Real LayerComposer CRUD, order, visibility, locks, opacity, blend, and merge.
- Project persistence, dirty state, undo boundaries, import, and export.

**Reconciliation (2026-08-27):** The searchable Unicode index is useful but is
not a finished visual library. Pixel and Grid consume the same catalogue panel.
Release requires separately versioned, reviewed asset packs for deterministic
icons, emoji, Teletext graphics, sprites and BOBs; host-font fallbacks remain
discoverable but cannot be counted as polished assets.

**Implementation checkpoint (2026-12-10):** The creation-workflow spine landed
in this repo (`packages/gridcore` + `packages/viewport-renderer`):

- `ucode-project-v1` (`surface/project.ts`): one versioned, lossless document
  embedding the grid buffer, the pixel animation (`ucode-pixel-animation-v1`)
  and the layer project (`ucode-layer-project-v2`, which preserves
  `dh/blink/bold/width` that v1 dropped; v1 documents still load). Validated
  deserialize with cell caps refuses bad format/dimensions/truncated cells.
- `SurfaceStore` now owns `PixelAnimation` (live-synced to the active frame),
  selected layer and catalogue pick, emits on any editor mutation, and exposes
  unified `dirty` / `markAllSaved()`; undo-to-save-point restores clean state.
- Grid editing is grapheme-safe (`placeCharacter` keeps the first grapheme
  cluster; ZWJ/modifier emoji are no longer truncated); selection is clamped;
  `placeText`/`drawLine` added.
- `LayerComposer`: revision/dirty, deterministic counter ids, locked layers
  reject content mutations, mixed-size `compose()` is deterministic against
  `composeSize()`.
- Viewport pan/zoom/gridlines: `calculateViewportLayout` (anchored, clamped
  zoom; clamped pan), `viewportPointToCell`, `zoomPanAtAnchor`; `CanvasViewport`
  forwards `pan`/`zoom`/`drag` `GridAction`s via `TabHost.applyGridAction`.
- Interactive `PixelWidget`/`GridWidget`/`LayerWidget` in `TabHost` (pointer
  paint/select, animation frames + onion skin + playback, layer CRUD) sharing
  one `GlyphPanelWidget` (search, 4-family collection default, honest
  deterministic-vs-platform-fallback badges; deterministic bitmaps to Pixel,
  grapheme-safe stamp to Grid, new-layer-with-glyph).

Remaining for Sprint 5 close: reviewed deterministic asset packs (F4) and
uCore Vue host parity (eight-tab host, lossless `ucode-grid/1`) — both tracked
outside this checkpoint; platform-fallback labelling stays the interim state.

## Sprint 6 — uCode 1 sprites, BOBs, and AMOS compatibility

**Goal:** Complete the enhanced 2D runtime without forking BBC BASIC.

- Versioned sprite banks, animation clock, collision, clipping, and z-order.
- Background-save/mask behavior for BOBs where required.
- Native BBCSDL examples first; optional AMOS-compatible library aliases.
- Separate CPU, simulation, and presentation timing.
- Keyboard, touch, and controller mappings.

**Implementation checkpoint (2026-12-13, Sprint 6a contract pass):** the
engine contract half is complete; the native-engine half (6b) is deferred
until Depot D2 provides pinned SDL + `basrun` + library bundles.

- **6a-1 Engine (`coordinates/bob.ts`, Python mirror):** versioned sprite
  banks (`SPRITE_BANK_VERSION=1`, `createSpriteBank`/`defineBank`), per-instance
  `zIndex` blit order `(zIndex, insertion)`, per-instance background
  save/restore on pixel + grid blits (documented overlap artifact), AABB-only
  collision, negative-origin clipping, and a timing split — CPU time is
  engine-owned and never read here; simulation is `step`-driven; `deltaMs`
  paces presentation, with an opt-in `fixedStepMs` accumulator. Legacy
  per-step velocity remains the default.
- **6a-2 Convergence:** Python `bob()` now raises on undefined BOBs (matching
  TS; the `bob_parade` parser fixture defines its BOBs first). The viewport
  renderer's `DOT_PX` re-exports GridCore's single authority and
  `SpriteAnimator` gained a presentation `update(deltaMs)` clock.
- **6a-3 Interchange:** `uvox/2` gains additive optional `bobs[].bankId` and
  `bobPlacements[].zIndex` (specVersion stays 1; absent fields unchanged).
  The `uCode2` JSON schema drift (sprite `width`/`height`, missing
  `bobPlacements`) is fixed.
- **6a-4 Shim single-source:** canonical `runtimes/basic/core_py/bbc/amos_shim.bbc`
  (duplicate deleted); header states true `PROC_*` syntax, frame-indexed
  BOB signature, and the `gfxlib`/`imglib` unverified caveat; sound wrappers
  renamed `PROC_sound_amos`/`PROC_music_amos` to avoid shadowing native
  `SOUND`. Both user-guide copies synced.
- **6a-5 Native-first source example:** `runtimes/basic/tests/fixtures/sprite-smoke.bbc`
  (pure BASIC, no `gfxlib` dependency) with a skip-gated test — skipped,
  never passed, until D2. `bob_parade`'s `verified` status is caveated as
  parser-verified (its `BOB` lines are not native BBC BASIC statements).
- **Board order:** 6a precedes 6b; `[c2e2d]`-6b and Sprint 8 wait on
  `[e35fe]`/`[381b5]` + D2. Cite sprint cards by ID, not colliding titles.

**Not proven by Sprint 6a:** real SDL frame capture or native
pointer/touch/controller/resize, GIF BOBs or hardware sprites, pixel-perfect
mask collision, CPU-speed control, or any AMOS surface running. Those are
6b, gated on the Depot SDL artifacts.

## Sprint 7 — Software Library and first capsule

**Goal:** Let a non-developer discover, verify, configure, and launch a title.

- Catalogue index, title/edition pages, filters, status, and learning links.
- Capsule probe, media verification, install, launch, status, and stop.
- Guided user-supplied media flow with licence/provenance display.
- Original/corrected SKIN toggle and basic LENS status.
- Deliver one redistributable BBC fixture end to end.

**Reconciliation (2026-08-27):** Keep the existing `ucode-library/1` and
`ucode-capsule/1` hierarchy: title → exact edition → capsule + LENS + SKIN +
controls + learning + compatibility evidence. Do not treat generated program
skeletons or the old Snack examples as verified library titles. Seed research
records may cover Eamon, Repton, Elite, NetHack and a later Amiga adapter, but
the first verified vertical slice remains a small redistributable BBC fixture;
proprietary media is user-supplied and checksum-verified through normal UI.

**Implementation checkpoint (2026-08-30):** `library/catalogue.json` is now the
canonical catalogue index. The uCode runtime exposes catalogue and launch-plan
routes, and the GridCore Library tab can browse, select and launch configured
BBC adaptations into the single Terminal surface. Pointer and narrow
touch-equivalent selection are covered by browser acceptance tests. Elite is a
non-launchable research record with a user-supplied-media policy; Repton remains
research. Apple Panic, Eamon, Knight Orc, NetHack and uConstruct are marked
`configured`, not `verified`: their source and console launch paths exist, but
they still require per-title smoke evidence, manifests and connector validation.
At this checkpoint the full lifecycle and verified fixture were still pending;
the following checkpoint supersedes that limitation. Guided install/media
import, edition pages, filters, learning links and snapshot/restore remained.

**Verified vertical slice (2026-08-30):** `basic-lab` is the first `verified`
catalogue-owned capsule. It includes redistributable source, a versioned program
manifest, SHA-256 compatibility evidence and deterministic smoke assertions.
The Library exposes probe and verify actions, then launches the catalogue ID
through `ucode-session/1` into the unified Terminal. The capsule adapter owns
BBC Console prompt negotiation, `LOAD`/`RUN`, start/status/stop and mixed
touch/keyboard-equivalent input. The live probe asserts `HELLO CODEX`,
`2 + 2 = 4` and `CAPSULE_SMOKE_OK`. Remaining Sprint 7 work is guided media
import, edition/learning pages, filtering and per-title evidence for the five
configured adaptations; snapshot/restore begins with the emulator vertical
slice.

**Completion checkpoint (2026-12-13, S7 CP1–CP5):** the in-repo remainder is
closed with replayed evidence —

- **Per-title evidence (CP1–CP2):** `eamon`, `apple-panic` and `uconstruct`
  now carry recorded compatibility evidence and verified catalogue records,
  proven by replaying each recorded smoke script on the Depot-pinned BBC
  BASIC Console (`UCODE_TEST_DEPOT_BASIC=1`). The replays exposed and fixed
  real listing defects: unreachable monster-state assignments after `END`
  (eamon), `LOCAL` mid-procedure (eamon/apple-panic), silent `msg$`
  outcomes (eamon), `INKEY` reads that abort or spin over a pipe (all
  three; now `GET$`), `NEXT ELSE` guards, and missing trailing newlines
  the loader needs. All seven catalogue-owned BBC adaptations now launch
  (seven verified, four research; no configured titles remain).
- **Guided media + SKIN/LENS status (CP3):** `POST
  /api/ucode/library/{id}/media-import` verifies user-supplied media
  (extension, SHA-256 against pinned checksums when recorded,
  licence/provenance notice in the response, nothing written, no host
  path). `elite` honestly reports `not-pinned` until an exact edition is
  selected. `title_detail` exposes LENS coverage/validity/edition-match
  and per-SKIN validity, with `originalAvailable` always true. Manual
  chapter 8 documents the flow and keyboard/pointer/touch equivalents.
- **Pagination + filters (CP4):** the teletext library pages paginate past
  six titles (P600/P610 indexes, P601–606/P611+ title pages in snapshot
  order), bounded so help/index pages are never swallowed; the index
  carries per-status counts and a filter note.
- **Not claimed:** snapshot/restore (begins with the Sprint 8 emulator
  slice), published teletext pages, and any container/elite/amiga launch
  (research records, blocked reasons shown instead).

## Sprint 8 — Enhanced legacy vertical slice

**Goal:** Prove preservation plus reversible enhancement.

- Add a pinned emulator capsule adapter.
- Select a tractable tile-based title or lawful fixture.
- Version-fingerprint its media and LENS connector.
- Provide original, corrected, and enhanced SKINs.
- Demonstrate save/restore, controls, state inspection, learning mode, and
  deterministic replay.

**Implementation checkpoint (2026-12-13, S8 CP1–CP3):** the in-repo slice is
complete, on the lawful-fixture route the goal allows —

- **CP1 pinned adapter + fixture:** `ucode_runtime/tile_emulator.py` is the
  first pinned emulator capsule adapter: a deterministic tile machine
  (10×6, dig/collect/locked-exit rules, no clock/RNG) running the CC0-1.0
  fixture media `programs/tile-fixture/src/level1.tiles`, behind the full
  capsule lifecycle (`probe`/`verify`/`start`/`input`/`pause`/`resume`/
  `snapshot`/`restore`/`status`/`stop`). The engine is pinned by the
  SHA-256 of its source in `programs/tile-fixture/capsule.yaml`, the same
  way the Depot BBC Console digest pins the console engine; the Library
  launch predicate (`pinned-tile-emulator`) refuses launch on a stale pin.
- **CP2 fingerprinting + SKINs:** media (`0d6cdab3…`) and the
  `world-extracted` LENS connector (`programs/tile-fixture/lens/`,
  extractor kind `emulator-memory-map`) carry the media SHA-256 in their
  `compatible_editions`; all three SKIN levels validate as `ucode-skin/1`
  and fingerprint the same edition (`original` 1:1 preserved presentation,
  `corrected` palette/aspect framing + HUD as the catalogue default,
  `enhanced` high-contrast counters/hints, opt-in). Rendering is pure and
  reversible: `original_presentation` always recovers the stored map from
  the same LENS state. Evidence:
  `programs/tile-fixture/evidence/compatibility.json` records the replayed
  solve (13 moves, final snapshot `8f72b928…`, score 39).
- **CP3 catalogue + contract tests:** `tile-fixture` is catalogued as
  `enhanced` / `catalogue-owned` with `missingCapabilities: []` (eight
  launchable titles now: seven verified BBC BASIC + this enhanced slice).
  `tests/test_tile_fixture_capsule.py` proves verify/launch agreement,
  stale-pin and tamper refusal, LENS/SKIN validation and fingerprints,
  controls (dig/collect/wall-block), state inspection, learning-mode hints,
  save/restore round-trip and deterministic replay against the evidence
  hashes; `tests/test_tile_emulator_adapter.py` pins the adapter itself.

**Not claimed by Sprint 8:** any commercial title running in an emulator.
No BBC Micro/Amiga emulator binary, ROM set or proprietary media exists on
the authoring host (see the Sprint 9 probes in
`programs/elite/research/probes.py` and `programs/amiga/probe.py`), so
`elite` and `amiga` stay research records; the playable vertical slice is
the lawful fixture. Pointer/gamepad mappings are declared but only the
keyboard/command path is engine-proven; presentation is text-from-LENS, not
an SDL framebuffer, audio or video capture.

## Sprint 9 — Elite and Amiga research capsules

**Goal:** Validate harder engines without overclaiming compatibility.

- Elite edition/build selection, emulator choice, memory map, and LENS proof.
- Wireframe/status SKIN experiment with original presentation preserved.
- Amiga emulator/core spike, Kickstart/media policy, input/video/audio probes.
- Publish compatibility and performance results before scheduling production.

**Implementation checkpoint (2026-12-12, S9-1–S9-4):** the bounded in-repo
research pass is complete; no production compatibility is claimed.

- **S9-1 Elite research:** `programs/elite/research/edition-selection.md`
  records that no 6502 edition is selected, no BBC emulator is pinned, and
  `lens/elite_lens.py` is not a memory map (its addresses were invented by the
  scaffold). `programs/elite/research/probes.py` proves the host facts
  mechanically: no emulator binary, no `elite.ssd`, prototype entry still
  SHA-256-matched to its evidence. The verified `elite-basic-prototype`
  printed-snapshot LENS proof is unchanged; the 6502 `elite` record has no
  connector until a verified map exists.
- **S9-2 SKIN experiment:** `programs/elite/skin/wireframe-status.skin.yaml`
  (`enhanced-wireframe`, validated `ucode-skin/1`, targeting only
  `elite-basic-prototype`) plus `wireframe_status.py`, a deterministic
  renderer over the proven printed snapshot. The capsule/catalogue defaults
  stay `teletext-classic`; the experiment is opt-in and reversible, and the
  original presentation is always derivable from the same snapshot line.
- **S9-3 Amiga spike:** `programs/amiga/research.md` + `probe.py` publish the
  host verdict `blocked-no-emulator-no-media`: no core is pinned, Kickstart
  and disk media are user-supplied only and never committed, and
  input/video/audio probes are explicitly blocked until a Depot-pinned core
  and fingerprinted media run. A research-only `amiga` catalogue record
  (empty entry, `framebuffer-only`, five `missingCapabilities`) carries the
  same facts into the Library; it does not launch.
- **S9-4 tests:** `tests/test_elite_research.py` pins the negative proofs
  (blocked/unselected `elite`, absent media and emulators, invented-address
  guard, SKIN validation/determinism/reversibility, Amiga spike honesty).

**Not proven by Sprint 9:** 6502 Elite emulator compatibility, performance,
save/restore, or memory-map LENS; any Amiga core/Kickstart/media/input/
video/audio result. Production scheduling for either engine waits for a
Depot-pinned artefact and user-supplied, fingerprinted media.

## Sprint 10 — SKIN/LENS productisation

**Goal:** Make connectors authorable, testable, and distributable.

- Schemas, SDKs, validators, version matching, fixtures, and diagnostics.
- Connector permissions and resource policies.
- Catalogue packaging and update rules.
- Stable semantic runtime-state export for uCode 2.

**Implementation checkpoint (2026-12-14, S10 CP1–CP4):** the connector
contract predates this round (`394243b` schemas + validator, `e8c4266`
reconciliation + catalogue wiring, `83ae24f` semantic-state uvox/2 export);
this pass closes the productisation gaps on top of it —

- **CP1 permission policy (enforcement, not just validation):**
  `DEFAULT_CONNECTOR_PERMISSIONS` (read_only / no network / 64 MB / 30 s —
  the exact values the GridSmith `SKIN-Weaver`/`LENS-Craft` SDK emits and
  `CapsulePermissions` uses) and `PERMISSION_POLICY_CEILING` (scoped_write /
  network / 256 MB / 120 s) in `ucode_runtime/connector.py`;
  `normalize_permissions` fills omitted fields to the safe defaults,
  `check_permissions_policy` reports every field asked beyond the ceiling.
  The catalogue launch gate (`_connector_failure`) refuses an over-policy
  connector with a named reason instead of launching it, and `title_detail`
  reports each connector's effective grant plus `permissionsPolicy` verdict.
  Every committed connector (9 SKIN + 8 LENS) sweeps inside policy.
- **CP2 version-matching consistency + schema mirror:**
  `_validate_edition_consistency` rejects a top-level `edition` label that is
  not among the declared `compatible_editions` (`/edition`, structured).
  `tests/test_connector_schema_mirror.py` pins the JSON Schema sources and
  the hand-written validator to each other (required keys, format constants,
  coverage enum, permissions vocabulary, regex shapes, numeric ranges) so
  the two statements of the contract cannot drift apart.
- **CP3 authoring SDK:** `python3 scripts/check_connectors.py <path|dir>`
  (or `--all`) runs the validator plus the policy check with JSON-pointer
  diagnostics and a pass/fail exit code; `docs/CONNECTOR_AUTHORING.md`
  documents both manifests, version matching, the permission policy, and
  packaging/update rules for third-party authors.
- **CP4 closeout:** this checkpoint; the spec's Connector contracts section
  now states the permission policy alongside the shape reconciliation.

**Not claimed by Sprint 10:** a distribution/store channel for third-party
connectors (catalogue references stay repository-relative), or enforcement
inside `pack_capsule` beyond the shared permissions vocabulary (the capsule
integrity/quarantine gate is unchanged). LENS coverage honesty is still
asserted, not proven, for research records — the Sprint 9 guards stand.

**Closeout / reactivation (after the 2026-12-14 checkpoint):** the card was
sent back on failed Actions run `48331099362`. Diagnosis (Subtask S0): the
failure was `build-and-test` (node 20) at “Build gridcore” —
`Cannot find module @rollup/rollup-linux-x64-gnu` (the known lockfile-pruning
issue; the workflow now guards it and the committed lockfile carries the
rollup Linux optionals). No connector defect was implicated, so CP1–CP4
stand as built; this pass closed the proof gaps instead:

- **CI coverage:** the `connector-tests` job now also runs
  `tests/test_connector_schema_mirror.py` (CP2),
  `tests/test_software_library.py` (CP1 launch gate), and
  `tests/test_check_connectors.py` (CLI scope) alongside the schema,
  reconciliation, roundtrip, and semantic-export suites — 60 tests locally.
- **`--all` scope reconciled (option a):** `scripts/check_connectors.py
  --all` scans `programs/` plus the valid `tests/fixtures/connectors/`
  (22 manifests, exit 0); `malformed.*` fixtures are excluded there and
  remain asserted-invalid (exit 1 when passed explicitly).
- **Mirror extended:** schema↔validator parity now also pins SKIN
  `glyphs`/`sounds` string values, the SKIN top-level `edition` label
  (declared in the schema; validator agrees), the `extractor.kind` enum
  (`EXTRACTOR_KINDS`), `extractor.class`/`source` non-empty, and
  `output.target`. No committed manifest needed editing.

Fingerprint-at-launch enforcement, the distribution/store channel, and
capsule-internal enforcement remain deferred follow-ups, as above.

## Sprint 11 — uCode 2 handoff

**Goal:** Begin spatial experiments only on frozen uCode 1 contracts.

- Import `uvox/2` and semantic state.
- Prototype height/depth and entity mapping.
- Target Minecraft datapacks first, then schematics and mods as required.
- Keep original runtime execution in the uCode 1 capsule.

The uCode 2 implementation begins with `uCode2/RESET_AND_RESCAFFOLD_PLAN.md`,
created in the in-repo `uCode2/` workspace at Sprint 11 (not yet created;
Sprint 0 creates no code moves). Existing uCode4-named and multimedia
prototype code is reference material until audited; it is not an implicit
runtime dependency. Minecraft datapacks are a Sprint 11 target fed by
frozen `uvox/2` — never direct translation of arbitrary BASIC into
Minecraft commands (architecture non-regression statement 6).

HomeNest is a separate project and is not scheduled in these sprints. Its
documentation reset is tracked independently in
`HomeNest/docs/RESET_AND_RESCAFFOLD_PLAN.md`.

## Program status vocabulary

All classic-program reporting uses:

1. research;
2. manifest/scaffold;
3. generated skeleton;
4. mechanics demonstrator;
5. runtime-integrated;
6. compatibility-tested;
7. playable adaptation;
8. release candidate.
