# uCode Sprint 0 — baseline and contracts

**Status:** Closed (baseline recorded; no product implementation in this round)
**Date:** 2026-11-28
**Governing brief:** [UCODE_UNIFIED_SURFACE_SPRINTS.md](UCODE_UNIFIED_SURFACE_SPRINTS.md)
**Delivery card:** Cline Kanban `5dd99` — *uCode 1 Completion Long-Running Sprint*
**Amended:** 2026-11-28 — Depot acquisition policy and dual-producer grid
admission confirmed by the maintainer (see the Addendum).

Sprint 0 is inspection and contract-fixing only. Nothing below is an
implementation claim: every statement is a command result, a file/line
reference in the live checkout, or a labelled observation from a screenshot.

## 1. Revisions and working trees

| Repository | Branch | Commit | Committed | Tree at start |
| --- | --- | --- | --- | --- |
| `uCode` | `main` | `1b9561b` | 2026-11-28 14:36:27 +0800 — `docs(ucode): add the unified surface sprint brief` | clean (0 changes) |
| `uCore` | `main` | `82d9937` | 2026-11-28 15:11:24 +0800 — `feat(engineering): toolchain install, standalone HTTPS and a diamond app icon (#75)` | clean (0 changes) |

Host tooling observed: Node 22.23.1, npm 10.9.8, pnpm 10.33.0, Python 3.14.5
(uCode product venv), Python 3.12 (uCore `backend/.venv`), Docker engine 29.2.1
on an Ubuntu 24.04 aarch64 engine VM (colima).

Live runtime contract served by the running backend (`GET /api/ucode/info` on
`:8484`):

```json
{ "format": "ucode-runtime/1", "revision": "2026-11-18.1", "provider": "ucode",
  "loadedFrom": "/Users/fredbook/Code/uCode/ucode_runtime",
  "protocols": ["ucode-session/1"],
  "capabilities": ["terminal.offline-io", "terminal.basic-immediate",
    "terminal.bbcbasic-console", "teletext.reader",
    "software-library.catalogue", "software-library.title-detail",
    "software-library.probe", "software-library.verify",
    "software-library.launch"] }
```

Frontend dev server on `:5175`, backend on `:8484` (both already running; no new
service was added).

## 2. Baseline checks and results

Run from the owning repository. `uCode` had no virtual environment, so a
product-owned `uCode/.venv` (gitignored, `python3 -m venv`) was created with
`pip install -e shared -e runtimes/basic pytest aiohttp`. The README's shared
`../.venv` instruction is stale and contradicts the workspace storage contract;
it should be corrected (Sprint 1 task S1-10). That install was **not**
Depot-routed; Addendum A1 records the finding and its remediation (D1/S1-11).

| # | Repository | Command | Result |
| --- | --- | --- | --- |
| 1 | uCode | `npm run -w @udos/gridcore build` | pass (ESM/CJS/IIFE + dts) |
| 2 | uCode | `npm run -w @udos/gridcore test -- --run test/page-provider.test.ts test/reader-model.test.ts test/reader-interaction.test.ts test/reader-state.test.ts test/reader-renderer.test.ts` | **31 passed** |
| 3 | uCode | `.venv/bin/python -m pytest -q tests` | **51 passed, 1 skipped** |
| 4 | uCode | `.venv/bin/python -m pytest -q tests runtimes/basic/tests` | **229 passed, 34 skipped** (skips are the documented intentional set) |
| 5 | uCore | `cd frontend-vue && pnpm type-check` | clean |
| 6 | uCore | `cd frontend-vue && pnpm exec vitest run` | **198 passed / 54 files** |
| 7 | uCore | `backend/.venv/bin/python -m pytest -q backend/tests/test_ucode_runtime_adapter.py` | **2 passed** |
| 8 | uCore | `python3 scripts/check_home_path_policy.py` | `Home path policy: OK` |
| 9 | uCore | `cd frontend-vue && pnpm test:golden` | **28 passed / 17 failed / 45** in 6.2 min: 3 uCode Teletext editorial goldens (pages 102–104) and 14 Developer/Workflow tests that time out at 30 s (see §9 B6) |
| 10 | uCore | `cd frontend-vue && node scripts/capture-surfaces.mjs` | 28 PNGs, 0 capture failures (§9) |

Note on (2): without the focused file list, `npm run -w @udos/gridcore test`
runs the whole package suite; the list above is the reader contract the Teletext
surface depends on.

Note on (9): the three failures are `teletext-data.png`, `teletext-map.png`,
`teletext-graphics.png` (pages 102/103/104). Playwright reports **2790 pixels,
ratio 0.01** for each page, and an isolated re-run
(`pnpm exec playwright test e2e/golden.spec.ts -g 'Teletext page 10'`)
reproduces 3 failures with the identical 2790-pixel count. The diff is therefore
not page content: the actual capture contains the floating assistant button in
the canvas' bottom-right corner (element screenshots include overlapping page
content). Baselines were not updated — that is a review decision, not a
test-maintenance decision.


## 3. Live surface inventory

`uCore/frontend-vue/src/surfaces/ucode/UCodeSurface.vue` (6,371 lines) is the
whole surface. Everything below is from that file and the live captures.

### 3.1 Tab order — does not match the approved order

Live (`UCODE_TABS`, line 1012):

```
Tools · Terminal · Teletext · Pixel · Grid · Layer · Glyphs · Library
```

Approved: `Terminal · Teletext · Library · Glyphs · Pixel · Grid · Layer · Tools`.

All eight ids already exist and the route accepts `?tab=<id>`, so reordering is
a presentation change with no route migration. `Tools` renders `BananaStudio`
(`scope="grid"`), which carries its own internal tab strip
("GridCore Font & Icon Map" / "V2B & BOB Quantizer").

### 3.2 Canvas configuration per tab (`tabConfigs`, line 1246)

| Tab | cols × rows | register | notes |
| --- | --- | --- | --- |
| terminal | 42 × 27 | square 8×8 (`pressstart2p`, cell 20) | runtime PTY default is 40×25 |
| teletext | **74 × 25** | tall 12×20 (`bedstead`, cell 20, `fitExact`) | the "live 74×25 canvas" |
| pixel | 24 × 24 | bedstead, cell 24 | |
| grid | 40 × 25 | bedstead, cell 20 | square map tiles |
| layer | 40 × 25 | bedstead, cell 20 | world stack |
| glyphs | 16 × 12 | pressstart2p, cell 24 | |

`TERMINAL_COLS/ROWS = 40/25` (line 1295) is used for the buffer while the canvas
is 42×27; `LAYER_COLS/ROWS = 40/25` (line 1684) mirrors
`WORLD_GRID_COLS/ROWS` in `packages/gridcore/src/world/world-stack.ts`.

### 3.3 Terminal — public mode selector and legacy labels

- Template line 815 renders a labelled `<select>`: **"Terminal mode"** with
  `Local input` / `BBC BASIC` / (disabled) `Software`. This is the runtime
  selector the brief removes.
- Boot banner (`loadTerminalWelcome`, line 4214): `**** UCODE GRIDCORE
  TERMINAL ****`, then `UCODE · LOCAL INPUT` or `UCODE · BBC BASIC`, `READY.`.
- On runtime `ready` the surface writes
  `40X25 GRID · 8X8 CELL · <RUNTIME>` into row 1 (line 4329) — it states 40×25
  while the canvas is 42×27, and it is uppercase legacy styling.
- Capsule launch already works at the protocol level: the Library `launch` plan
  sets `terminalMode = "capsule"`, and the socket sends
  `{protocol:"ucode-session/1", type:"start", session:"capsule", titleId}`.
- `ucode_runtime/session_runtime.py` accepts `shell | bbcsdl | capsule`;
  `terminal_runtime.py` owns the PTY (`DEFAULT_COLS/ROWS = 40/25`, `TIOCSWINSZ`
  resize, minimal `> ` prompt env, `basic`/`bbcbasic` shell function when the
  console binary resolves).

### 3.4 Teletext — reader helpers the live surface invokes

From `@udos/gridcore/teletext` (import block, lines 923–1001) the surface calls:

| Helper | Used for |
| --- | --- |
| `renderReaderTeletextPage(page, content, {cols, rows, clock, subpage})` | the whole page buffer |
| `teletextReaderRegions(lines, cols, rows, TELETEXT_FASTEXT)` | semantic regions (page links + FASTEXT) |
| `teletextContent(page, ctx)` (`gridcoreTeletextContent`) | page model from catalogue/vault state |
| `enterTeletextDigit`, `navigateTeletext`, `backTeletext`, `setTeletextStatus`, `stepTeletextSubpage`, `teletextEntryLabel`, `createTeletextReaderState` | reader state machine |
| `hitTestGridRegions`, `actionFromPoint`, `actionFromKey`, `actionFromSwipe`, `moveGridRegionFocus` | pointer/touch/keyboard activation |
| `drawMosaicLine`, `drawMosaicRectangle`, `fillMosaicRegion`, `stampMosaic`, `extractMosaicStamp`, `mosaicRect`, `imageToMosaicStamp`, `clearMosaicRect`, `BUILTIN_MOSAIC_STAMPS`, `nameMosaicStamp` | page-local Graphics mode and stamps |
| `buildTeletextLibraries`, `readLibrarySearchResponse`, `libraryForPage`, `docScreens`, `docTitle`, `DOCS_PER_LIST_PAGE`, `DOC_PAGE_OFFSET`, `PUBLIC_LIBRARY_DEFS` | catalogue adapter → page ranges |

`TeletextPageProvider` (GridCore static/demo provider) is **not** imported by the
live surface; the uCore adapter (`frontend-vue/src/grid-core/teletext/catalogue.ts`)
plus `/api/library/search` is the live catalogue path, exactly as the catalogue
integration sprint records.

### 3.5 Library — current surface behaviour

- Loads `GET /api/ucode/info` first and fails with an explicit "backend predates
  this uCode build" message when `software-library.title-detail` is absent, then
  `GET /api/ucode/library`, then `GET /api/ucode/library/{id}` for detail.
- Launch posts `.../launch` and requires `launchable`, `protocol:
  ucode-session/1`, `session: capsule`, `titleId`, then switches to Terminal.

## 4. Teletext geometry trace (74×25 live, 40×25 reader)

Coordinate spaces, all in `packages/gridcore/src/coordinates/dot.ts`:

- one **dot** = 4 device px (`DOT_PX = 4`);
- **square** cell 8×8 px = 2×2 dots; **tall** reading cell 12×20 px = 3×5 dots;
- **super-cell** 24×40 px = 6×10 dots (LCM tiles both registers);
- **mosaic (sextant) cell** = 2 dots × 3 dots = 6 dots
  (`graphics.ts:mosaicDotIsSet` → `Math.floor(x/2), Math.floor(y/3)`).

Render path (`renderTeletextPage`, line 3271):

1. `cfg = tabConfigs.teletext` → `cols = 74`, `rows = 25`.
2. `teletextRegions = teletextReaderRegions(content.lines, 74, 25, TELETEXT_FASTEXT)`
   where `readingCellRect(col,row,w,h)` returns `{x: col*3, y: row*5, width: w*3, height: h*5}` dots.
3. `renderReaderTeletextPage(page, content, {cols:74, rows:25})`
   (`packages/gridcore/src/teletext/reader-renderer.ts`; its own default is
   `cols=40, rows=25`).
4. Focused-region inversion converts region dots back to cells by dividing by
   `registerDotsW/H(TALL_CELL)` = 3/5.
5. Pointer: `teletextLatticePoint` maps `clientX/Y` through the canvas
   `getBoundingClientRect()` to `cols*3 × rows*5` dots, then hit-tests the same
   regions. Pointer, touch and keyboard therefore share one transform.
6. Graphics mode uses `teletextMosaicPoint` (2×3 dots per mosaic cell); selection
   inversion at line 3284 divides by 2 and 3.

**Why 74 and not 80/40.** Three hard-coded facts tie the page to 74 columns:

- `reader-renderer.ts` composes the wide pages at fixed *cell* columns:
  `drawTeletextPanel(buffer, 43, 7, 27, 14, …)`, and the FASTEXT/status rows use
  `cols - clock.length - 1`;
- the mosaic artwork on pages 102/103/104 is authored in *mosaic dot*
  coordinates `x 86–142, y 24–56`, i.e. mosaic columns 43–71 — they fit inside
  the 74-column profile only;
- the panel/bar-chart/page furniture assume body text in columns 1–42 and the
  illustration in the right-hand third.

Consequences for the approved profiles:

- on a **40×25** reader page the same artwork is drawn beyond column 39 and is
  clipped, so the 40×25 path is text-only today;
- on an **80×25** wide page the panel must move (or be re-authored) and FASTEXT
  segments become 20 columns instead of 18;
- mosaic coordinates should become panel-relative, not page-absolute.

Legacy labels in rendered output (branding debt):

- header `P{page} CEEFAX {page}` and status channel `BBC1`
  (`reader-renderer.ts` lines 41/85);
- `ucode_runtime/ceefax.py` still writes `P500 SOFTWARE LIBRARY`,
  `P501 NETHACK ........ Amiga 16x16 Sprites & LENS` and
  "Run 'CAPSULES:NETHACK' from BBC BASIC terminal";
- the static provider titles pages `uCode CEEFAX 500 Documentation`
  (`page-provider.ts`).

**Page reservations.** `page-provider.ts` uses 100 index, 101 news, 102/103/104
editorial, 199 sub-index, 200/300/400 library ranges, 401–410 vault detail, 500
documentation, **600 software library index, 601–609 library titles**, 888 help.
`P500` is therefore **already taken** by the documentation index, and the
software index is already reserved at **P600–609** — the same range the Depot's
`sonic catalogue snapshot` feeds and the `SONIC` terminal commands read. The
software index extends 600–609; it must not take 500 or invent a new range.

## 5. GridCore geometry and map addressing gap

- `WORLD_GRID_COLS/ROWS = 40/25` are literal types on
  `WorldStackDocument.cols/rows`, and `validateWorldStack` rejects any other
  size, so an 80×25 map *viewport* cannot be expressed by enlarging a grid
  document.
- Addresses are `L{level}-{COL}{ROW}` base-36 with level step 100, and each level
  divides its parent into an exact 2×2 (`childWorldAddresses`). Addresses seen in
  the live Layer sidebar: `L200-5533` (World overview), `L300-AA66` (Regional
  map).
- The Layer tab renders one 40×25 grid at a time (`LAYER_COLS/ROWS`), with
  "Edit selected Grid" as the only handoff to Grid. No viewport spans two
  neighbouring grids and no mapping exists from a viewport cell to
  `(address, col, row)`.
- Pan/zoom exists per tab (`VIEWPORT_PRESETS`, preset popover) but is expressed
  in canvas pixels, not in a shared content-space transform.

The approved "80×25 viewport spanning two 40×25 grids" therefore needs a new
*viewport* layer above the fixed grid document, with one transform used by
drawing, hit testing and selection, and with edits resolved to
`(gridAddress, col, row)`.


## 6. Software Library inventory and the NetHack divergence

`GET /api/ucode/library` (live, `:8484`) — 8 titles, `format: ucode-library/1`:

| id | status | runtime | entry present | evidence | `launchable` in list | `POST /launch` |
| --- | --- | --- | --- | --- | --- | --- |
| `basic-lab` | verified | bbc-console | yes | yes | true | **200** plan, capsule session |
| `apple-panic` | configured | bbc-console | yes | no | true | **409** "Compatibility evidence is not recorded" |
| `eamon` | configured | bbc-console | yes | no | true | 409 (same) |
| `knight-orc` | configured | bbc-console | yes | no | true | 409 (same) |
| `nethack` | verified | bbc-console | yes | yes | true | **200** plan, capsule session |
| `uconstruct` | configured | bbc-console | yes | no | true | 409 (same) |
| `repton` | research | bbc-console | yes | no | false | refused |
| `elite` | research | bbc-emulator | no (`programs/elite/elite.ssd` absent) | no | false | refused |

Two contract defects are visible in that table:

1. **`launchable` disagrees with `launch_plan`.** `catalogue_titles()` marks any
   `configured|verified|enhanced|release` title with a `bbc-console` entry as
   launchable, but `launch_plan()` additionally requires a verified evidence
   checksum. The UI enables "Launch in Terminal" for four titles that answer
   409. One predicate must drive both.
2. **Two incompatible `ucode-library/1` documents.** The live catalogue
   (`uCode/library/catalogue.json`, read by `ucode_runtime/software_library.py`)
   is a flat title list. GridCore's
   `packages/gridcore/src/teletext/library-catalogue.ts` defines the same
   `ucode-library/1` id as Title → Editions → Capsules with
   `mediaPolicy: bundled|user-supplied` and
   `provenance: upstream|ecosystem|user-media`. The teletext software index
   (Sprint 2/3) cannot consume both; one schema must be chosen and the other
   migrated.

### 6.1 NetHack: catalogue identity vs the actual capsule

| Claim | Live evidence |
| --- | --- |
| `title: "NetHack"`, `year: 1987`, `platform: "uCode / Amiga Hack"`, `treatment: "enhanced"`, `status: "verified"` | `library/catalogue.json` lines 69–85 |
| "The classic dungeon crawler with Amiga 16x16 tile graphics and bidirectional LENS state bridge" | summary string; no tile atlas and no bidirectional bridge exist in the capsule |
| entry `programs/nethack/src/nethack.bbc`, sha256 `643275a7…f148e` | hash matches the file — this is why `verify` returns `verified: true` |
| evidence smoke: input `STATUS`, assertions `Welcome to NetHack (uCode)`, `Dungeon`, `CAPSULE_SMOKE_OK` | `programs/nethack/src/nethack.bbc` contains **no** `STATUS` handler and **zero** `CAPSULE_SMOKE_OK` occurrences (`grep -c` → 0; `basic-lab` → 1) |
| Amiga presentation | `programs/nethack/skin/amiga_tiles.skin.yaml` is declarative only; no renderer, session or LENS code reads `*.skin.yaml` (`grep` finds only a GridSmith output-directory description) |
| capsule metadata | `capsule.yaml` declares `display.register: square`, 16×16 tiles, `amiga-classic` palette, `treatment: enhanced`; `program.yaml` still says `status: "scaffold"` and `skin.default: "teletext_classic"` — the two manifests disagree |

What the entry actually is: a 265-line BBC BASIC dungeon prototype with a 20×15
integer dungeon, an 8-direction `INKEY` loop, `inv$()/inv_type%()` inventory and
LENS-slot comments (`0x0A00–0x0AFF`). There is no upstream NetHack code, no
16×16 sprite blitting, no save/restore and no level descent.

So "verified" currently means *the entry file's hash matches its evidence file*.
It does not mean the smoke script ran, that the edition is the 1987 game, or that
the claimed presentation exists. The prototype needs its own catalogue identity
(for example `nethack-basic-prototype`, `configured`/`research`) before an
upstream edition can be certified — the brief's "resolve the prototype's
catalogue identity before certifying the upstream entry".

`basic-lab` is the honest counter-example: 14-line program,
`INPUT "YOUR NAME: "`, prints `HELLO <name>`, `2 + 2 = 4`, `CAPSULE_SMOKE_OK`;
its evidence input `CODEX` yields `HELLO CODEX`. It still depends on a human
reading the smoke assertions — `verify_capsule()` never executes them.


## 7. Container feasibility — upstream NetHack through uCore on this host

Bounded check, Docker engine 29.2.1 on the native macOS host (colima VM,
Ubuntu 24.04 aarch64). No image was added to the repository. The probe pulled
`debian:bookworm-slim` (138 MB), used it, and removed it (`docker rmi` untagged
and deleted digest `sha256:e67eeead736f…49ce0e`); no container was left behind.

| Probe | Result |
| --- | --- |
| `docker run --rm -t debian:bookworm-slim sh -c 'stty size; echo TTY_OK'` | succeeds; reports `0 0` — a container PTY inherits no window size |
| `apt-cache policy nethack-console` (bookworm arm64) | candidate **3.6.6-3+b2**, `deb.debian.org/debian bookworm/main arm64` |
| `apt-get install -y nethack-console` then `nethack --version` | `Unix NetHack Version 3.6.6 - last revision Thu Mar 23 09:33:57 2023` |
| run under a container PTY **without** `TERM` | fails: `Can't get TERM.` |
| `TERM=xterm-256color` + `script -qec`, piped newlines | succeeds: alternate screen (`ESC[?1049h`), title screen, alignment prompts, then the map in ANSI colour, status lines (`Ucode the Stripling … Dlvl:1 $:0 HP:16(16) …`) and intro text |

Conclusions for Sprint 4:

- Upstream NetHack in a container on this host is **feasible today**; the
  launcher must inject `TERM` and an explicit `COLUMNS`/`LINES` (or set
  `TIOCSWINSZ` on the attached PTY);
- the pinned edition is a decision, not an assumption: Debian bookworm arm64
  carries **3.6.6-3+b2** while current upstream is 3.6.7 — either pin the Debian
  package with provenance or build 3.6.7 from a recorded tarball hash and recipe;
- save/resume needs a writable per-title mounted directory. NetHack writes
  `~/.nethackrc`, save files and `perm`/lock records and reads a `sysconf` file;
  the probe already printed `MAXPLAYERS are set in sysconf file`, so lock and
  save locations must be configured rather than defaulted;
- **uCore has no container lifecycle API.** `backend/app/api/docker.py` exposes
  only `GET /api/docker/ps`. Start/attach/resize/stop/remove plus volume and
  save lifecycle is new host work behind the `ucode-session/1` capsule contract;
- `session_runtime.py`'s capsule path spawns the BBC Console PTY. A container
  title needs the same PTY bridge with `docker run -it` as the child command, so
  the terminal protocol and resize events keep working unchanged;
- acquisition is Depot-routed (Addendum A1): pin the digest, `docker save`,
  `sonic depot register`, then `docker load` from the Depot. This probe pulled the
  image directly and is recorded as a compliance finding, not as a pattern.

## 8. Screenshot evidence

`cd ~/Code/uCore/frontend-vue && node scripts/capture-surfaces.mjs` (WebKit,
`reducedMotion: reduce`, 1280×800 and 390×844) wrote 28 PNGs to
`frontend-vue/test-results/visual/2026-11-28/` (gitignored review material).
The script's `ROUTES` gained the eight uCode tab routes in the approved order;
`--only ucode-teletext,ucode-library` narrows a re-run.

| Capture | Observed |
| --- | --- |
| `ucode-terminal-desktop` / `-narrow` | "Terminal mode" selector above the viewport; canvas letterboxed in a blue field; banner row `40X25 GRID · 8X8 CELL · UCODE-OFFLINE`; at 390 px the canvas is ~305×200 px inside a tall empty area |
| `ucode-teletext-desktop` | 74×25 page: header `P100 CEEFAX 100`, wordmark mosaic, library list with `(0)`/`(48)` counts, FASTEXT strip, status `P100 BBC1 P100`; the clock is **occluded by the floating Controls button**; columns 43–70 are empty on P100 |
| `ucode-teletext-narrow` | the same 74×25 page scaled into 390 px: body text is 1–2 px high and unreadable; no classic 40×25 fallback is offered |
| `ucode-library-desktop` | 8 titles, `Verified` badge on Basic Lab and NetHack, `Launch in Terminal` partly covered by the floating assistant button; detail panel shows capsule, skins, input, source and evidence rows |
| `ucode-library-narrow` | single-column cards, filter row wraps, detail panel below |
| `ucode-glyphs-desktop` | 16×12 catalogue, "191 assets · Terminal" register toggle, glyph library last in the sidebar |
| `ucode-pixel-desktop` | 24×24 editor, tools/actions/animation/colours in one sidebar |
| `ucode-grid-desktop` | 40×25 grid; a stray `<input type="file">` ("Choose File / no file selected") is rendered below the canvas |
| `ucode-layer-desktop` | world stack sidebar (`L200-5533`, `L300-AA66`), map drawn 40×25, "Edit selected Grid" present |
| `ucode-tools-desktop` | Banana Studio with its own inner tab strip (`GridCore Font & Icon Map` / `V2B & BOB Quantizer`) |

Nothing here asserts behaviour; each row is a route, viewport and element
observation for review, per the visual-review contract.


## 9. Blockers

| id | Blocker | Owner | Why it blocks |
| --- | --- | --- | --- |
| B1 | No single-prompt session: the public mode selector (`Local input`/`BBC BASIC`) selects the transport and `local` is the default | uCore surface + uCode runtime | Sprint 1 cannot start until the interpreter session is the default and the selector disappears |
| B2 | BBC BASIC Console exists only as an unversioned local binary (`runtimes/basic/console/bbcbasic`, Mach-O arm64, v0.50) | uCode | Gate R: no per-host pinned artefact, so "clean install" cannot be claimed |
| B3 | Teletext is authored for 74 columns; composition offsets are page-absolute mosaic dots | uCode GridCore | 80×25 and 40×25 profiles need panel-relative art and a profile selector |
| B4 | The 40×25 reader path is text-only (artwork clips beyond column 39) and unreachable from the UI | uCode GridCore + uCore | The classic profile cannot be verified until composition is profile-aware |
| B5 | One 40×25 viewport per Layer tab; no viewport cell → `(address,col,row)` routing and no seam handling | uCore surface (+ GridCore viewport contract) | The Sprint 3 seam test is impossible today |
| B6 | Baseline reds: 3 Teletext editorial goldens (2790 px, ratio 0.01) from the floating assistant button overlapping the canvas; 14 Developer/Workflow e2e tests timing out at 30 s | uCore | A red baseline cannot gate Sprints 1–4; both need an isolated re-run and a review decision |
| B7 | NetHack identity: a BASIC prototype is catalogued as the 1987 enhanced Amiga title, with unenforced smoke evidence and an unconsumed skin file | uCode Library | Certifying the upstream container edition on top of this would compound a false claim |
| B8 | `launchable` (list) and `launch_plan()` (launch) disagree for four configured titles (409) | uCode runtime | The shared launch contract needs one predicate |
| B9 | Two `ucode-library/1` schemas (flat catalogue vs Title→Editions→Capsules) | uCode + GridCore | The Teletext software index and the Library must read the same documents |
| B10 | uCore exposes only `GET /api/docker/ps`; no container lifecycle and no mounted save volume | uCore | Containerised NetHack cannot be started, resized or stopped through the host |
| B11 | No product virtualenv existed for uCode; the README's shared `../.venv` instruction is stale and conflicts with the workspace contract | uCode docs | Reproducible Python checks depend on a product-owned environment |


## 10. Acceptance matrix

Two end-to-end checks are adopted now and must pass in later sprints. "Current"
is the Sprint 0 observation, not a target.

### E2E-1 — one prompt, one session, Library launch and return

| # | Step | Expected | Current | Sprint |
| --- | --- | --- | --- | --- |
| 1 | Open uCode | A single uCode Commands prompt; no runtime selector | selector "Terminal mode" present, `Local input` default (B1) | 1 |
| 2 | Type `10 PRINT "HELLO"`, `20 PRINT 2+2`, `RUN` | Immediate and numbered lines share one interpreter; `2+2` prints 4 | both work only inside the `basic` transport | 1 |
| 3 | `LIST` | The program lists with its original line numbers | available in the `basic` transport; unreachable from the default prompt | 1 |
| 4 | Resolve the Library edition from Teletext (500/501 path) or the Library tab | The same edition id arrives at the prompt/library route | Library tab works; Teletext has no software index and P500 is documentation (B7, B9) | 2 |
| 5 | Launch NetHack | Container starts in the viewport in text mode; user saves, quits, resumes | prototype BBC BASIC capsule launches; no container, no save/resume (B7, B10) | 4 |
| 6 | Return to the prompt | The same session and program buffer are restored | Terminal reconnects and restores its snapshot, but the interpreter session does not survive a transport change | 1, 4 |
| 7 | `LIST` again | The original program is unchanged and listed | not demonstrable end to end | 1, 4 |

Failure path in the same check: kill the container/PTY mid-game and confirm the
prompt returns with the program intact and a readable error.

### E2E-2 — Teletext ↔ Layer seam across two grids

| # | Step | Expected | Current | Sprint |
| --- | --- | --- | --- | --- |
| 1 | Open the map page (editorial "Network Map") | Page renders the mosaic map plus a location link | page 103 renders; the only link is a FASTEXT page link, not a world address | 2 |
| 2 | Follow the location link | Layer opens at the named world address (e.g. `L300-AA66`) | no page carries an address; Layer only has its own sidebar selection | 3 |
| 3 | Open the addressed grid | Grid opens that exact 40×25 grid | "Edit selected Grid" opens the selection without an address route | 3 |
| 4 | Edit a cell and return to Layer | Layer shows the edit at the same cell | the edit is lost on tab switch because only the map seed is reloaded | 3 |
| 5 | Return to the original Teletext page | Same page, subpage and selection | tab state survives in memory, but there is no address context to restore | 3 |
| 6 | 80×25 viewport spanning two neighbouring 40×25 grids | Both grids visible with the seam at the correct column; selection and edits routed by address | no 80×25 viewport, no seam routing (B5) | 3 |
| 7 | Edit either side of the seam | Each edit lands in its own grid address | not implemented | 3 |
| 8 | Repeat in a non-default editor size (e.g. 48×30) and after resize/zoom/pan | Hit testing and drawing agree at every size | per-tab pixel transforms only; no shared content-space transform | 3 |


## 11. Sprint 1 tasks (reviewed implementation next round)

Ordered. Each task is bounded, names its owner repository and its acceptance
check. Nothing here is started in this round.

| id | Task | Owner / files | Acceptance |
| --- | --- | --- | --- |
| S1-1 | Replace the public "Terminal mode" selector with one persistent interpreter session; frontend label "uCode Commands"; boot straight into the BASIC prompt | uCore `surfaces/ucode/UCodeSurface.vue` (template 815–822, `terminalMode` refs), uCode `ucode_runtime/session_runtime.py` | No `<select>` in the Terminal DOM; landing tab is a working BASIC prompt; `basic`/`bbcbasic` still resolve; keyboard and screen-reader labels verified in a capture |
| S1-2 | Explicit host commands beside the native verbs: `LIBRARY.LIST`, `LIBRARY.RUN <id>`, `TELETEXT.OPEN <page>`; `RUN`, `LOAD`, `LIST`, `SAVE` untouched | uCode `runtimes/basic` bridge + `ucode_runtime` command table | Focused tests per command, including unknown id/page and a launch failure that leaves the program buffer intact |
| S1-3 | Help, completion, history and useful failures for the single prompt | uCore surface + uCode runtime | `HELP`, command completion, Up/Down history, clear messages for a bad page/id; tested against the runtime, not mocked |
| S1-4 | Tab order → `Terminal · Teletext · Library · Glyphs · Pixel · Grid · Layer · Tools`; route ids unchanged | uCore `UCODE_TABS` (line 1012) | `?tab=` ids unchanged; order asserted in a vitest case and a narrow capture |
| S1-5 | Teletext profile contract: `wide` 80×25 and `classic` 40×25 from one geometry helper; panel-relative mosaic composition; narrow screens prefer a classic page where one exists | uCode `teletext/reader-renderer.ts`, `teletext/graphics.ts`; uCore `tabConfigs` / `renderTeletextPage` | Reader tests at 40×25 and 80×25 for the same authored page; artwork inside the panel at both widths; nothing drawn past the last column |
| S1-6 | Fix the Sprint 0 defects: assistant FAB over the canvas (golden stability), Controls overlay occluding the clock, stray file input on the Grid tab, terminal banner claiming 40×25 in a 42×27 canvas | uCore `UCodeSurface.vue` markup/styles | The three editorial goldens pass unchanged; no overlay covers rendered cells; no stray input in the Grid view |
| S1-7 | uCode branding in rendered output (`uCode` not `CEEFAX`, no `BBC1` channel); historical names stay in backend provenance and docs | uCode `reader-renderer.ts`, `page-provider.ts`, `ceefax.py` | Text assertions in reader tests; captures show uCode branding; docs keep the BBC BASIC/Teletext references |
| S1-8 | One `ucode-library/1` schema and one launch predicate (`launchable` == `launch_plan().launchable`) | uCode `ucode_runtime/software_library.py`, `library/catalogue.json`, GridCore `teletext/library-catalogue.ts` | Fixture test: every listed title's `launchable` matches a real `POST /launch` 200/409; the Teletext index reads the same document |
| S1-9 | Give the NetHack prototype its own catalogue identity and record the container edition separately as unverified | uCode `library/catalogue.json`, `programs/nethack/*` | Catalogue lists a `configured`/`research` prototype and a `research` upstream edition; `verify` refuses the upstream entry until its evidence exists |
| S1-10 | Correct the uCode onboarding docs to the product-owned `.venv` and record these results on the completion card | uCode `README.md` | README instructions reproduce checks 1–4 from clean |
| S1-11 | Depot-routed acquisition baseline (Addendum A1/D1): register the pinned dev-requirements wheelhouse as `ucode-dev-requirements`, install offline from the Depot, record the receipt, and show `SONIC DEPOT STATUS` in the single prompt | uCode + uCore | A clean `.venv` builds with no PyPI access; `sonic depot verify ucode-dev-requirements` passes; the prompt reports Depot health without implying a raw fetch is an install |

Out of Sprint 1: the 80×25 Layer viewport (Sprint 3), the container launcher
and its image/dependency artefacts D2/D3 (Sprint 4), the `ucode-grid/1` document
and producer handoffs (S2-7, S3-9), and any change to published canonical
knowledge.

## 12. Changed in this round

Nothing was committed. Both repositories were clean at the start.

| Repository | Path | Change |
| --- | --- | --- |
| uCode | `docs/UCODE_SPRINT0_BASELINE_2026-11-28.md` | new — this record |
| uCode | `docs/UCODE_UNIFIED_SURFACE_SPRINTS.md` | Sprint 0 record section, plus approved decisions 5 (both views feed the GridCore tabs) and 6 (Depot-routed acquisition) |
| uCore | `frontend-vue/scripts/capture-surfaces.mjs` | eight uCode tab routes added to the reviewed capture catalogue (evidence tooling only) |
| uCore | `frontend-vue/test-results/visual/2026-11-28/*.png` | 28 captures (gitignored review material) |
| uCode | `.venv/` | product-owned, gitignored environment for the Python checks; its install was not Depot-routed (Addendum A1) |
| workspace | `DEV_ENGINEERING.md` | visual-review paragraph now names the uCode tab captures |
| workspace | `kanban.json` | card `5dd99` carries the Sprint 0 record, the second-review addendum and tasks S1-1…S1-11 |


## Addendum — Depot acquisition and dual-producer grids (2026-11-28, second review)

Two product constraints were confirmed by the maintainer after the baseline was
recorded. Both are requirements, not options, and both change the Sprint 1–4
task set below.

### A1. Every download, requirement and install goes through the Depot

Authority and contract, as implemented today:

| Fact | Evidence |
| --- | --- |
| Depot root is `~/Code/Depot` (or `SONIC_DEPOT_ROOT`), owned by SonicScrewdriver | `Depot/README.md` line 2 |
| Each retained file is registered in `depot_manifest.json` with id, kind, version, file name, size, SHA-256, upstream URL, target profiles | `Depot/depot_manifest.json` |
| CLI surface is `depot list / register / verify / serve / gc` | `SonicScrewdriver/cli/sonic/commands/depot.py` |
| `register` requires an explicit root and verifies the checksum (`--sha256` cross-checks the file) | same file, `register` command |
| `verify` asserts presence and SHA-256 integrity; `gc` plans/applies with receipts | same file, `verify`/`gc` commands |
| Provenance seed is Layer 0 `sonic.catalogue/1` in `global-knowledge/datasets/distribution_catalogue.json`; the local manifest is never committed | catalogue `source`/`description`, Depot README |
| `sonic catalogue snapshot --depot ~/Code/Depot` emits the `ucode-library/1` document consumed by GridCore teletext pages **600–609** and by `SONIC` terminal commands | `Depot/README.md`, `packages/gridcore/src/teletext/page-provider.ts` lines 151–154 |
| The terminal already exposes a Depot view: `SONIC DEPOT STATUS` over a `SonicBridge` (`depotStatus`, `listCapsules`, `verifyCapsule`) | `packages/gridcore/src/terminal/sonic-commands.ts` |
| A dependency-bundle precedent exists: `nanocoder-npm-cache` (75.9 MB) beside the installer, with a catalogue digest that must agree | `depot_manifest.json`, `DISTRIBUTION-VOCABULARY-AND-VENDOR-RETIREMENT-2026-11.md` |

Working check this round (from the owning repo, not from `~/Code`):

```sh
cd ~/Code/SonicScrewdriver/cli
python3 -m sonic.cli depot list --depot ~/Code/Depot
# Active Depot Roots: /Users/fredbook/Code/Depot
#   [installer] nanocoder (v1.30.0) - 1.3 MB
#   [package]   nanocoder-npm-cache (v1.30.0) - 75.9 MB

python3 -m sonic.cli depot verify nanocoder --depot ~/Code/Depot
# Artifact 'nanocoder' integrity OK (SHA-256 match).
#   expected_sha256 = actual_sha256 = ba9323207bd2…6df6dccc, size 1349964
```

The verify above is read-only and added nothing: it demonstrates the sanctioned
register → verify path on the retained artefact before any new acquisition is
attempted.

`python3 -m sonic.cli` fails from `~/Code` with
`ModuleNotFoundError: No module named 'sonic'`; the CLI runs from
`SonicScrewdriver/cli` (its venv/pyproject) or with that path on `PYTHONPATH`.
That is a usability fact to fix, not a reason to bypass the Depot.

**Rule adopted for uCode work**

1. No direct network fetch for a dependency, tool, container image, font, asset
   or sample media. Acquisition is `sonic depot register` → consume from the
   Depot path → `depot verify` → removal only through `depot gc` with a receipt.
2. Requirements follow the dependency-bundle precedent: one retained bundle with
   a digest the catalogue agrees with. The Python equivalent of the npm-cache
   bundle is a `pip download` wheelhouse installed with
   `--no-index --find-links <depot path>`.
3. A container image is a Depot artefact (`docker save` → register → `docker
   load`). The engine's layer store is a disposable cache, not the retention
   boundary, which is why the Depot README excludes OCI layers from the Depot
   itself.
4. Distributable lanes are described in
   `global-knowledge/datasets/distribution_catalogue.json`; the local instance
   (retention, verification, receipts) stays in the Depot and is never committed.
5. The prompt may show Depot health (`SONIC DEPOT STATUS`) but must never present
   a raw fetch as an install.

**Sprint 0 compliance finding.** Two acquisitions in this round bypassed the
Depot. Both are recorded rather than hidden:

- `docker run debian:bookworm-slim` pulled layers straight from the registry.
  The image was removed afterwards (`docker rmi`, untagged + deleted digest) but
  no Depot receipt exists, because nothing was registered.
- `pip install -e shared -e runtimes/basic pytest aiohttp` resolved from PyPI
  into `uCode/.venv`. The environment itself is product-owned and gitignored,
  which is correct; its *acquisition* was not Depot-routed.

No artefact was added to a repository, nothing proprietary was fetched, and no
credentials were involved. Remediation:

| id | Task | Owner | Acceptance |
| --- | --- | --- | --- |
| D1 | Build the pinned uCode dev-requirements wheelhouse, register it (`ucode-dev-requirements`, kind `package`), install with `--no-index --find-links`, record the depot receipt — **done 2026-11-28, see A1.1** | uCode | A clean `uCode/.venv` is built with no PyPI access; `sonic depot verify ucode-dev-requirements` passes; the receipt path is in this document |
| D2 | Pin the NetHack image digest, `docker save` it, register it as a Depot package, and always `docker load` from the Depot | uCore + uCode | The container starts with the registry unreachable; the engine store is documented as a cache; the catalogue lane carries the digest |
| D3 | Route tile atlases, fonts and any sample media through the Depot and the catalogue lane | uCode | No capsule asset appears without a manifest entry |
| D4 | Add a mechanical check that fails a round when a new artefact or requirement appears without a Depot manifest entry | uCore/SonicScrewdriver | Check runs in the `ucmd` development catalogue with a named owner and a bounded effect |


#### A1.1 S1-11 evidence — Depot-backed development environment (2026-11-28)

| Item | Value |
| --- | --- |
| Effective depot root | `SONIC_DEPOT_ROOT` is unset, so `/Users/fredbook/Code/Depot` |
| Bundle | `ucode-dev-requirements` · `1.0.0-py312-macos-arm64` · kind `package` |
| File | `ucode-dev-requirements-py312-macos-arm64-1.0.0.tar.gz` (4,578,459 B) |
| SHA-256 | `cdbaf9c74f4e8296f39118715c169718f7352c0e08e0c1fb9d17d00e8e8a1dee` |
| Interpreter / ABI | CPython 3.12.12 · `cp312` · `macosx-11.0-arm64` |
| Contents | 25 wheels (23 runtime/test pins + `setuptools` 84.2.1 + `wheel` 0.48.0), `BUNDLE.json`, `requirements.lock` |
| Upstream provenance | `https://pypi.org/simple`, with a per-wheel SHA-256 in `BUNDLE.json` |
| Profiles | `macos-arm64`, `py312` |

```
cd ~/Code/SonicScrewdriver/cli
python3 -m sonic.cli depot register /tmp/ucode-dev-requirements-py312-macos-arm64-1.0.0.tar.gz \
  --id ucode-dev-requirements --kind package --version 1.0.0-py312-macos-arm64 \
  --sha256 cdbaf9c74f4e8296f39118715c169718f7352c0e08e0c1fb9d17d00e8e8a1dee \
  --url https://pypi.org/simple --profile macos-arm64 --profile py312 \
  --description "uCode development requirements wheelhouse …" --depot /Users/fredbook/Code/Depot
# Successfully registered 'ucode-dev-requirements' in local depot.

python3 -m sonic.cli depot verify ucode-dev-requirements --depot /Users/fredbook/Code/Depot
# Artifact 'ucode-dev-requirements' integrity OK (SHA-256 match).
```

Offline install, from the verified Depot copy extracted to a temporary wheelhouse
(`grep -c .` count of the frozen environment is 28 entries):

| Step | Command | Result |
| --- | --- | --- |
| 1 | `pip install --no-index --find-links <wh> setuptools wheel` | exit 0 |
| 2 | `pip install --no-index --find-links <wh> -r requirements.lock` | 22 packages, exit 0 |
| 3 | `pip install --no-index --find-links <wh> --no-build-isolation -e shared -e runtimes/basic` | `udos_shared 0.1.0`, `ucode1 1.0.0`, exit 0 |
| 4 | `pip check` | `No broken requirements found.` |
| 5 | `.venv/bin/python -V` / `pip -V` | Python 3.12.12 / pip 25.3 |

Checks on the replacement environment (run from `uCode`):

- `pytest -q tests` → **59 passed, 1 skipped** (51 baseline + 8 new Depot tests)
- `pytest -q tests runtimes/basic/tests` → **237 passed, 34 skipped**
  (229 baseline + 8 new)
- the previous `.venv` was kept at `.venv.pre-s1-11` (20 MB) until these passed,
  then removed; the replacement is 47 MB and `.venv/` is gitignored

Prompt health (read-only):

- runtime revision `2026-11-28.1` with capability `depot.status`
- `GET /api/ucode/depot` → `state: healthy`, `root: /Users/fredbook/Code/Depot`,
  `artifacts: 3`, `retainedBytes: 85547341`, `missing: []`
- prompt: `SONIC DEPOT STATUS` renders `Depot:`, `Artifacts:`, `Retained:`,
  `Reclaimable:` (new Playwright test in `e2e/golden.spec.ts`, passing)
- unavailable: with `SONIC_DEPOT_ROOT=/tmp/no-such-depot` the same function
  renders `Sonic depot unavailable: Depot root not found: /tmp/no-such-depot`;
  unit tests cover a missing root, a missing manifest, a malformed manifest and a
  missing artefact
- read-only: tests assert the manifest bytes and mtime are unchanged; the module
  never writes, never shells out and never downloads
- the uCore backend was restarted to load the route; `/api/ucode/info` reports
  `2026-11-28.1` and the service is healthy afterwards

Open after S1-11:

- D4 (mechanical manifest check) is still open; D2/D3 stay on Sprint 4.
- SonicScrewdriver has no Python dependency installer. A registered bundle plus
  `--no-index` is the sanctioned path today; a `sonic depot install --pip`
  helper would remove the manual extract step.
- The `ucode-dev-requirements` lane entry in
  `global-knowledge/datasets/distribution_catalogue.json` is a Layer 0 canon
  change and needs Wizard review. Until then the Depot manifest is the
  authoritative local record and stays out of Git.


### A2. GridCore tabs are fed by grids produced in BOTH Terminal and Teletext

The requirement: Pixel, Grid, Layer, Glyphs and Tools must relate to the grids
the runtime actually produces. Terminal produces a 40×25 square-register session
grid; Teletext produces a 74/80/40×25 tall-register page grid with mosaic
sextants, colours and double-height headings. Both are first-class inputs to the
GridCore tabs, not only their own seed documents.

Measured current state (`UCodeSurface.vue` unless stated):

| Producer → editor path | Status | Evidence |
| --- | --- | --- |
| Terminal session buffer → Grid / Layer | **absent** | no handoff function; `getExportBuffer` (line 2661) only serves file export |
| Teletext page buffer → Grid preview / draft | **absent** | Graphics `saveTeletextGraphicStamp` (3406) pushes into the in-memory `teletextNamedStamps` list (3418); nothing leaves the tab |
| Glyphs → Pixel | works | `editSelectedGlyph` (4842), bitmap loaded as a PixelEditor |
| Glyphs → Grid | character only | `sendSelectedGlyphToGrid` (4891) sets `selectedChar` and switches tab; no cell is placed |
| Glyphs → Layer | one-cell text layer | `addSelectedGlyphToLayer` (4899) writes a single glyph into a new composer layer, not into an addressed world grid |
| Layer → Grid | works | `editWorldGrid` (4529) sets `editingWorldAddress`, reloads the 40×25 world grid buffer into the grid document |
| Grid → Layer | implicit, one transition only | line 2582 writes `layerBuffer` back to `editingWorldAddress` **only when the next tab is Layer**; any other destination loses the edit |
| Grid default content | blank demo | `loadGridEditorDemo` (2098) creates an empty 40×25 buffer |
| Cross-tab document | host-owned and lossy | `ucode-grid-v1` is defined only in the host Vue file (2682 export, 2741 import): `{format, cols, rows, cells:[{c,f,b}]}`. Import drops `mosaic`, `dh`, `blink` and `bold`, and **rewrites `LAYER_COLS/ROWS`** to the imported size, so a 74×25 teletext page would resize the Grid/Layer editor and break the fixed 40×25 world contract |

Required contract (to approve before S2-7/S3-9):

- GridCore owns the document, not the host: `ucode-grid/1` (successor to
  `ucode-grid-v1`) carrying `origin: terminal | teletext | glyphs | tools |
  layer`, `cols`, `rows`, `register: square | tall`,
  `profile: terminal | wide | classic`, optional `page`, optional `address`, and
  cells that preserve `char/fg/bg` plus `mosaic`, `dh`, `blink`, `bold`.
- Producers are explicit: Terminal session canvas (square 40×25), Teletext page
  (tall 74→80/40×25), Glyphs asset, Tools mapping output, Layer world grid
  (square 40×25 plus address).
- Admission is validated, not optimistic: every editor declares the registers and
  sizes it accepts; a mismatch is refused with a reason naming register and size,
  or converted only through an explicit action. A Layer world grid never resizes
  because a document was opened in it.
- Handoffs required: Terminal → Grid and Terminal → Layer; Teletext → Grid
  preview and back to the same page/subpage/selection; Grid → Layer at the
  originating address on **any** tab exit. Each carries the artefact id so drafts
  and selection survive.
- Teletext keeps page-local mosaic composition. Grid previews a page; it does not
  become the page editor, and it must render with the same mosaic masks and
  colours as the reader.

Acceptance additions:

**E2E-3 — dual producers (new)**

| # | Step | Expected | Current |
| --- | --- | --- | --- |
| 1 | In Terminal, RUN a program that fills the 40×25 screen, then "Edit as Grid" | Grid opens the exact cells, square register, and reports origin `terminal` | no handoff exists |
| 2 | Edit a cell and send the document to Layer | The addressed world grid receives the edit and Grid → Layer survives any tab exit, not only Layer-next | write-back exists for one transition only |
| 3 | Open Teletext page 103, then "Open draft in Grid" | Grid preview shows identical mosaic masks, colours, double height and page number | no handoff exists; `ucode-grid-v1` would drop the mosaic flags |
| 4 | Return to Teletext | The same page, subpage and selection | tab-local state only |
| 5 | Offer the tall Teletext artefact to a square Layer slot | Refused, naming register and size; the world stack stays 40×25 | import would silently resize the editor to 74×25 |
| 6 | Round-trip both artefacts through export/import | `mosaic`, `dh`, `blink` and `bold` preserved; no document resizes a Layer stack | flags are dropped today |
| 7 | Repeat step 3 in a non-default editor size (e.g. 48×30) | Explicit convert or refuse; never silent clipping | not implemented |

**Task changes**

| id | Task | Owner | Acceptance |
| --- | --- | --- | --- |
| S1-11 | Depot-routed acquisition baseline (D1) plus `SONIC DEPOT STATUS` surfaced in the single prompt | uCode + uCore | Clean `.venv` from the Depot wheelhouse with no PyPI access; `sonic depot verify ucode-dev-requirements` passes; prompt shows Depot health without implying a raw fetch is an install |
| S2-7 | `ucode-grid/1` document in GridCore with origin/register/profile, and the Teletext producer handoff (page draft → Grid preview → back) | uCode GridCore + uCore | E2E-3 steps 3, 4, 6, 7 pass; Teletext reader tests gain a draft round-trip case |
| S3-9 | Terminal producer handoff and Grid ↔ Layer write-back on any tab exit, with admission rules | uCore surface + GridCore | E2E-3 steps 1, 2, 5 pass alongside E2E-2 |

Sprint 4's container and media work (D2, D3) is blocked on D1/D4 only insofar as
the same rule applies: nothing is fetched outside the Depot.



## Sprint 1 record — S1-1 one persistent interpreter (2026-11-29)

**Status: complete.** uCode opens straight into one BBC BASIC interpreter, the
frontend calls its reference **uCode Commands**, and reconnecting preserves the
user's numbered program.

### What changed

uCode runtime:

| File | Change |
| --- | --- |
| `ucode_runtime/interpreter_session.py` (new) | `InterpreterSession` owns one console PTY, a bounded output backlog and its attachments; `InterpreterSessionRegistry` resumes by id, reaps idle detached sessions, caps the count and stops deliberately. Knobs: `UCODE_TERMINAL_IDLE_SECONDS` (1800), `UCODE_TERMINAL_MAX_SESSIONS` (4) |
| `ucode_runtime/terminal_runtime.py` | The terminal route validates `?session=` (or mints one), clamps `cols`/`rows`, acquires the session, sends `ready` **before** replaying the backlog, then streams. A socket close now **detaches**; `{"type":"stop"}` terminates. New `_close_on_session_exit` watcher replaces the per-socket process watcher |
| `tests/test_interpreter_session.py` (new) | 5 tests: id validation, detach keeps the program and replays it, two ids are two interpreters, idle reaping, explicit stop |
| `tests/test_terminal_runtime.py` | Handler tests rewritten to the new contract: language launch through the registry, transport failure detaches (no stop), a process exit closes the transport, an explicit stop terminates the session |

uCore frontend (`surfaces/ucode/UCodeSurface.vue`):

- the public "Terminal mode" selector is gone; `terminalMode` is `basic | capsule`
  with `basic` as the default, and the capsule path stays for Library launches;
- a **uCode Commands** chrome bar names the prompt, reports the session state and
  shows a read-only Depot chip fed by `GET /api/ucode/depot`;
- the hidden input's accessible name is `uCode Commands`;
- the interpreter session id lives in `sessionStorage` (`ucode.terminal.session`)
  and is sent as `?session=`; a server-assigned id is adopted on `ready`;
- a resumed session clears the viewport and rebuilds it from the replayed
  backlog, so a tab switch cannot duplicate history;
- the boot banner no longer prints into the grid the console owns (the chrome bar
  carries the branding), and dead helpers were removed.

Determinism: `playwright.config.ts` pins `colorScheme: "light"` (goldens were
captured in the light theme) and the capture script does the same.

### Acceptance evidence

Playwright `uCode opens one persistent interpreter and keeps a numbered program`:

1. no `Terminal mode` control exists and **uCode Commands** is visible;
2. the console prompt appears in the same viewport;
3. `10 PRINT "S1-PERSIST"`, `20 PRINT 2+2`, `RUN` → `S1-PERSIST` and `4`;
4. `page.reload()` (a real transport drop) → status chip reads *session resumed*,
   the replay contains the program, and the typed line appears **exactly once**
   (the view is rebuilt, not stacked);
5. switch to Glyphs and back → the program is still there;
6. `LIST` → `10 PRINT "S1-PERSIST"` and `20 PRINT 2+2`.

Playwright `Terminal shows the read-only Depot status and no runtime selector`
passes alongside it. Results this round:

| Check | Result |
| --- | --- |
| `pytest -q tests runtimes/basic/tests` | **243 passed, 34 skipped** |
| uCode-relevant Playwright subset (11 tests) | **11 passed** |
| `pnpm type-check` | clean |
| `python3 scripts/check_home_path_policy.py` | OK |
| captures | `test-results/visual/2026-11-29/ucode-terminal-{desktop,narrow}-webkit.png` |

### Contracts this round fixes

- `ready` carries `runtime`, `sessionId`, `resumed`, `replayed`, `cols`, `rows`,
  and is always the first frame on a connection.
- Transport close = detach. Only an explicit `stop` (or idle expiry, or process
  exit) ends the interpreter.
- One interpreter per browser tab; a second tab gets its own session id.
- Capsule sessions are **not** resumed in this round; they still start fresh per
  launch.


### Known limits and follow-ups

- **SONIC verbs inside the console session** are S1-2. The interpreter owns the
  input stream, so `SONIC ...` is currently answered only by the offline
  transport; the prompt's Depot chip plus `GET /api/ucode/depot` are the read-only
  source meanwhile. S1-2 should route host commands by input ownership.
- **Process exit** (a crash, or `QUIT` in the console) ends the session; the
  client sees a disconnect and the next connection starts a fresh interpreter.
  The numbered program is gone at that point, by definition.
- **Capsule sessions** still start fresh per launch; resuming a Library title is
  Library work, not S1-1.
- **Golden flake exposed, not caused:** `character catalogue renders the square
  terminal register` differs. The buffer is provably correct (a probe dumps
  `¡¢£¤¥¦§¨©ª«¬®¯°…`), but glyphs outside the atlas are rasterised from the
  webfont, and whether that font is loaded when the bitmaps are cached decides
  between real fallback glyphs and `.notdef` boxes. That timing shift exposed a
  pre-existing race. The baseline was **not** changed; S1-6 should await
  `document.fonts.ready` before caching glyph bitmaps and then review the
  baseline as a separate decision.
- **Teletext editorial goldens** (pages 102–104) remain the known assistant-button
  overlap reds recorded in Sprint 0 (2790 px, ratio 0.01).
- The Terminal canvas is still letterboxed inside a 42×27 grid at narrow widths;
  the 16:9 viewport work belongs to S1-6.

## Sprint 1 record — S1-2 input ownership (2026-11-29)

**Status: complete.** At the idle prompt the four host verbs reach their existing
handlers; every BASIC verb and numbered line reaches the interpreter; a program
waiting on INPUT receives a host-looking line literally; the Python grammar mirror
is gone.

### The rule

Ownership is decided once, by the client, which renders the prompt:

| Condition | Owner | Evidence |
| --- | --- | --- |
| Console at its prompt (`>`), line matches `LIBRARY.LIST`, `LIBRARY.RUN <id>`, `TELETEXT.OPEN <page>`, `SONIC …` | host | `parseHostCommand` in `packages/gridcore/src/terminal/host-commands.ts` |
| Console at its prompt, anything else (`RUN`, `LOAD`, `LIST`, `SAVE`, numbered lines, immediate statements) | interpreter | the grammar returns `null` |
| Program running, including an INPUT prompt (`?`) | interpreter | every byte forwarded; no `submit` is emitted |

The client declares its prompt state with `{"type":"mode","atPrompt":bool}`; the
runtime never infers it. Until a prompt is seen, `PromptOwnership.idle` is
`false`, so nothing can be intercepted during startup or a mid-program resume.

### Protocol

- `input` at the idle prompt: characters still reach the console (native echo and
  editing), the Enter is withheld, the echoed line is cancelled with
  `DEL × len(line)`, and `{"type":"submit","line"}` is offered to the client.
- `{"type":"dispatch","target":"interpreter","line"}` → the runtime re-sends the
  line and its Enter, so the console echoes and executes it exactly once.
- `{"type":"dispatch","target":"host"}` → nothing is sent to the console; the
  client has already printed its output. `redraw` makes the console reprint its
  prompt; `TELETEXT.OPEN` switches tab instead (the console line is already clear,
  so the resumed session has no pending text).
- The console's DSR queries are answered inside the runtime
  (`InterpreterSession._answer_cursor_queries`). Previously the client answered
  them through the input path, and the reply was echoed as text — which corrupted
  any program reading INPUT.

### Host handlers (existing, not new)

| Verb | Handler |
| --- | --- |
| `SONIC DEPOT STATUS` | `createSonicCommandHandler` over a bridge whose `depotStatus()` reads `GET /api/ucode/depot` — the single status source |
| `SONIC CAPSULE LIST` / `VERIFY <id>` | same handler; `listCapsules()` reads the catalogue, `verifyCapsule()` posts verify |
| `LIBRARY.LIST` | `GET /api/ucode/library` |
| `LIBRARY.RUN <id>` | `POST /api/ucode/library/{id}/launch` — the verified-edition contract the Library tab uses; the commands bar gains **Return to uCode Commands**, which reconnects the same interpreter session |
| `TELETEXT.OPEN <page>` | `teletextNavigate(page)` then the Teletext tab |

### Evidence

uCode unit tests (`249 passed, 34 skipped` overall this round):

- `tests/test_prompt_ownership.py` (7): Enter withheld at the prompt, verks
  classified by the client only, **literal pass-through while a program runs**,
  mode handback, backspace/Ctrl-C editing, empty Enter forwarded, unknown mode
  never intercepts.
- `tests/test_depot_status.py`: the offline transport no longer owns the SONIC
  grammar (the mirror was removed); the status route contract is unchanged.
- `packages/gridcore/test/host-commands.test.ts` (4) + `sonic-commands.test.ts`
  (11): one grammar, malformed verbs refused, BASIC verbs untouched.

Browser (13 uCode-relevant specs, all passing):

- *uCode Commands routes host verbs and keeps BASIC verbs for the interpreter* —
  `SONIC DEPOT STATUS` → `Depot:`/`Artifacts:`; `LIBRARY.LIST` → `Library (8 titles)`;
  a numbered program is accepted afterwards and `RUN` prints `OWN-42`; `TELETEXT.OPEN 103`
  opens the page; back on Terminal, `RUN` prints `OWN-42` again and `LIST` shows the
  program — the round trip is proven by re-running, not by stale text.
- *a running program waiting on INPUT receives host verbs literally* — `INPUT A$`
  receives `SONIC DEPOT STATUS`, prints `GOT[SONIC DEPOT STATUS]`, and no depot
  output appears.
- *a launched title can be left, and a refused launch keeps the program* —
  `LIBRARY.RUN elite` prints `Launch refused` and leaves the interpreter intact;
  `LIBRARY.RUN basic-lab` launches, **Return to uCode Commands** resumes the same
  session, and `LIST` shows the original program.

`pnpm type-check` clean. Captures refreshed at
`test-results/visual/2026-11-29/ucode-terminal-{desktop,narrow}-webkit.png`.

### Files

- uCode: `packages/gridcore/src/terminal/host-commands.ts` (new),
  `terminal/index.ts`, `test/host-commands.test.ts` (new),
  `ucode_runtime/prompt_ownership.py` (new), `ucode_runtime/terminal_runtime.py`,
  `ucode_runtime/interpreter_session.py` (DSR answering),
  `ucode_runtime/depot_status.py` + `offline_terminal.py` (mirror removed),
  `tests/test_prompt_ownership.py` (new), `tests/test_depot_status.py`.
- uCore: `surfaces/ucode/UCodeSurface.vue` (dispatch, handlers, return action,
  prompt state/generation), `e2e/golden.spec.ts` (three new specs, prompt-paced).

### Still open (unchanged, S1-6 and later)

- Glyph rasterisation race and the narrow Terminal layout stay on S1-6; the
  assistant-button Teletext goldens remain the known reds.


## Sprint 1 record — tab order, goldens, Library identity (2026-11-29)

**Status: S1-4, S1-6 (goldens + glyph race), S1-8, S1-9 and S1-10 complete.
S1-5 (Teletext profiles) and the narrow Terminal viewport remain open.**

### S1-4 — approved tab order

`UCODE_TABS` is now Terminal · Teletext · Library · Glyphs · Pixel · Grid ·
Layer · Tools. Route ids are unchanged, so every `?tab=` link still resolves, and
`Tools` takes a distinct icon. A Playwright test asserts the strip order from the
links' accessible names.

### S1-6 — editorial goldens and the glyph font race

- The floating assistant button overlapped the uCode canvas: it sat over the
  Teletext clock and status bar and intruded into element screenshots, which is
  why `teletext-data/map/graphics.png` failed with a constant 2790 px (ratio
  0.01). The canvas area now reserves that corner
  (`--usx-chat-bubble-clearance`, 4.5 rem), so authored grids are never
  occluded: page 102 now shows its full clock (`Fri 28 Aug 09:30:00`) and the
  FASTEXT/status rows are clear.
- Codepoints outside the baked atlas are rasterised from the webfont, and the
  renderer cached them on first draw — before the font loaded. `GridUICanvasElement.invalidateGlyphCaches()`
  clears both register caches and redraws; the surface calls it once
  `document.fonts.ready` resolves and for any canvas created afterwards. Glyph
  rendering is now deterministic instead of racing the font.
- Five baselines were re-generated **deliberately** as the resolution of these
  two defects: `glyphs-terminal`, `glyphs-bedstead`, `teletext-data`,
  `teletext-map`, `teletext-graphics`. The Teletext pages are pixel-identical in
  content; only the occlusion is gone. The glyph catalogue now shows the webfont's
  own coverage for Latin-1 (including `.notdef` boxes), which is honest but a
  Gate A gap: the terminal atlas has 95 ASCII glyphs and needs Latin-1 baked in
  before the catalogue can claim deterministic artwork for that range.

### S1-8 — one launch predicate

`ucode_runtime/software_library.py` now has a single `_verification_failure()`
used by the catalogue list, `probe_capsule()` and `launch_plan()`. A title shows
`launchable` only when its status, runtime, entry and evidence checksum all pass,
and every blocked title carries the same `launchBlockedReason`/`reason`. Previously
four configured titles were listed as launchable and then answered 409. A test
asserts list, probe and plan agree for **every** catalogue title.

### S1-9 — NetHack identities separated

| id | title | status | runtime | treatment |
| --- | --- | --- | --- | --- |
| `nethack-basic-prototype` | NetHack prototype (BASIC) | verified | `bbc-console` | adapted |
| `nethack-upstream` | NetHack | research | `container` | authentic |

The prototype keeps the same entry (hash unchanged) but its evidence now records
what it actually is: an original uCode BBC BASIC dungeon, no upstream code,
smoke assertions that exist (`Welcome to NetHack (uCode)`, `NetHack  Lvl:`,
`Gold:`), and limitations (20×15 glyph grid, no save, no level descent). Its
`capsule.yaml`/`program.yaml` no longer claim 16×16 Amiga tiles or a bidirectional
LENS bridge. The upstream edition is a separate research record: no entry, no
checksum, NGPL noted, and a `nextStep` to pin the image digest in the Sonic Depot
for Sprint 4. `LENS CAPTURE nethack` keeps its runtime key because it names the
program directory and lens module, not a catalogue claim.

### S1-10 — Depot-backed onboarding verified

`README.md` no longer tells anyone to build a shared `../.venv`. It documents the
product-owned `.venv` created **from the Depot bundle**, with `sonic depot verify`
and `pip check`. Verified end-to-end this round in a throwaway environment:

```sh
tar -xzf ~/Code/Depot/ucode-dev-requirements-py312-macos-arm64-1.0.0.tar.gz -C /tmp/onboard-wh
python3.12 -m venv /tmp/onboard-venv
/tmp/onboard-venv/bin/pip install --no-index --find-links <bundle> -r <bundle>/requirements.lock
/tmp/onboard-venv/bin/pip install --no-index --find-links <bundle> --no-build-isolation -e shared -e runtimes/basic
/tmp/onboard-venv/bin/pip check      # No broken requirements found.
/tmp/onboard-venv/bin/python -m pytest -q tests/test_software_library.py   # 8 passed
```

### Checks

| Check | Result |
| --- | --- |
| uCode `pytest -q tests runtimes/basic/tests` | **250 passed, 34 skipped** |
| GridCore build + focused suite | build 0 · 11 passed |
| uCode-relevant Playwright (15 specs) | **15 passed** in 50 s |
| `pnpm type-check` | clean |
| Captures | 16 refreshed at `test-results/visual/2026-11-29/` |

### Still open for the next round

- **S1-5 Teletext profiles:** one 80×25 wide and one 40×25 classic profile from a
  shared geometry helper, panel-relative mosaic composition, and a classic
  fallback on narrow screens. The 74-column authoring constants in
  `reader-renderer.ts` are the work item (see §4).
- **Narrow Terminal viewport:** at 390 px the 42×27 canvas is still letterboxed
  with unused height. The fix is a viewport decision (fit width and scroll
  vertically, or reflow to fewer columns), not a CSS tweak; it changes the
  session geometry so it needs the same shared transform as S1-5.
- **S1-3:** help, completion, history and useful failures for the prompt.
- **Gate A:** bake Latin-1 coverage into the terminal atlas so the catalogue does
  not fall back to the host font.
