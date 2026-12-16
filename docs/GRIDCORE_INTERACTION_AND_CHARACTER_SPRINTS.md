# GridCore Interaction and Character Completion Sprints

**Status:** Active frontend completion plan  
**Date:** 2026-08-26

Delivery is now grouped by `GRIDCORE_COMPLETION_MACRO_SPRINTS.md`. The detailed
requirements below remain normative, but individual sections do not authorize
a product-complete claim until the corresponding macro-sprint exit gate passes.

This plan begins after the unified Terminal backend gate. It modernises the
interaction model without losing Ceefax, BBC BASIC, MODE 7, or retro-software
compatibility.

## Decisions that prevent drift

1. A **lattice** is the base spatial unit. A cell is a derived rectangular or
   square register over one or more lattice units.
2. Terminal and Teletext are both 16:9 surfaces. Terminal uses square cells;
   the modern Teletext reader uses rectangular reading cells. Authentic 40x25
   MODE 7 remains a compatibility view, not the modern reader geometry.
3. Traditional keyboard/keypad operations are bindings, not the interaction
   model. Keyboard, mouse, touch, pen and controller input resolve to the same
   semantic `GridAction` commands.
4. A Unicode code point is not always a visible character. The character
   system stores grapheme sequences and presentation metadata explicitly.
5. Fonts, glyphs, symbols, icons, emoji, Teletext mosaics and sprites are
   related but not interchangeable:
   - **font**: a rendering source and metrics;
   - **glyph**: a deterministic bitmap/vector presentation for a grapheme;
   - **symbol/icon**: a semantic glyph with a stable uCode identifier;
   - **emoji**: a Unicode grapheme sequence with monochrome/pixel/colour forms;
   - **Teletext mosaic**: procedural 2x3 block data with contiguous/separated
     presentation;
   - **sprite/BOB**: a multi-lattice asset with frames, origin and behavior.

## Sprint B0 — Backend and Terminal closure

**Status (2026-12-13, in-repo closure):** Complete for the in-repo command
surface. The unified shell-first PTY already landed in Sprint 2
(`terminal_runtime.py` + `interpreter_session.py`: one persistent shell per
session id, raw-stream protocol, backlog replay, bounded registry; the
pinned Depot Console `resolve_console_executable` per host profile —
darwin-arm64 today — is hash-verified at resolve time; `basic`/`bbcbasic`
are injected for zsh and bash, `QUIT` returns to the shell, and a missing
engine degrades to the shell `basic()` 127 stub instead of refusing the
socket). B0 closed the remaining gaps: (B0-1) a standalone host
`python3 -m ucode_runtime.terminal_server` composes the existing registrars
(terminal WS + runtime info + depot status) and serves the demo page, so
the exit sequence needs no developer-only environment wiring; (B0-2)
dedicated text capture in `TerminalWidget` — `input`-event forwarding for
touch/virtual keyboards, IME commit forwarding (the old ASCII-only paste
gate silently dropped non-ASCII IME text), backward-delete via
`deleteContentBackward`, and wheel scrollback; (B0-3) bounded automatic
reconnect in `TerminalTransport` (same session id, `ready` resets the
budget, intentional stop/disconnect never retries); (B0-4) the demo page
derives the same-origin WS URL from `location` — no manual runtime selector
anywhere in the path. Acceptance evidence in-repo: the Python WS
integration tests (`test_terminal_runtime.py`,
`test_terminal_server.py` — real shell → `basic` → statement → `QUIT` →
shell over a real socket with a fake engine, plus the real-engine
lifecycle probe) and `scripts/probe_terminal_runtime.py` against a running
standalone server; the widget/transport suites cover key bytes, resize,
scrollback, reconnect and state. A human clicking through the served page
remains a manual confirmation, not an automated browser gate (no browser
harness runs in this checkout — same caveat as F5).

**Goal:** establish one dependable command surface before frontend expansion.

- One shell PTY and WebSocket; no manual runtime selector.
- Normal shell commands at the prompt.
- `basic` / `bbcbasic` enters BBC BASIC Console; `QUIT` returns to shell.
- Dedicated text-input capture for keyboard, IME, paste and touch keyboards.
- Navigation/control keys, resize, scrollback and disconnect recovery.
- Packaged, pinned Console engine per supported host.
- Browser-level acceptance: click Terminal, type a shell command, enter BASIC,
  execute a BASIC statement, quit, and execute another shell command.

**Exit:** the sequence above passes without developer-only environment wiring.

## Sprint F1 — Shared interaction and character foundation

**Goal:** give every GridCore view one vocabulary for input and visible units.

**Status (2026-08-26):** Complete. Canonical action, lattice-region,
keyboard/keypad/pointer/touch/pen/controller binding, grapheme, glyph-reference,
mosaic and asset-reference types are implemented. Teletext page rows and
FASTEXT links are the first integrated semantic-region consumer. Spatial keyboard
focus, Enter activation, hover focus, accessible region labels, coarse-touch
targets and swipe routing are implemented; the canonical suite and frontend
build gates pass.

**Closure pass (2026-12-12, CP1–CP3):** three gaps between the claim above and
the in-repo code are closed. (1) The local Terminal line editor is
grapheme-safe: `typeChar` accepts one grapheme cluster through the canonical
adapter, backspace drops a whole cluster, and local paste iterates clusters
instead of code units (the remote PTY keeps its ASCII contract — B0 transport
ownership). (2) `TeletextWidget` now consumes `teletextReaderRegions` +
`actionFromKey`/`actionFromPoint`/`actionFromSwipe`/`actionFromControllerButton`
+ `dispatchTeletextAction` directly (digits via the keypad path, arrows/Enter
via spatial focus, pointer/touch/pen hit-testing, controller and swipe), its
document listener leak is fixed by `destroy()` cleanup, extra reader controls
get distinct hittable rects, and one fixture page is proven navigable by
keyboard, pointer, coarse touch, controller and swipe in
`packages/viewport-renderer/test/teletext-widget.test.ts`. (3) All 64 mosaic
patterns are exhaustively round-tripped (`patternToChar↔charToPattern` with
the documented 61/62 snap, `patternToBlock↔blockToPattern` exact), and the
catalogue's inline mosaic type is the canonical `MosaicPattern`. Note on
evidence: the earlier "mouse and document-link navigation have passed visible
browser checks" observation was made in the uCore Vue host, outside this
repository; it remains true there, but the in-repo claim now rests on the
widget tests above, not on browser checks. The F5 golden-screenshot matrix is
not claimed here. Deferred as planned: live Gamepad polling and unified
sprite-frame types stay with F3/Macro D.

- Introduce `GridAction` (`activate`, `back`, `move`, `select`, `paint`, `erase`,
  `pan`, `zoom`, `page`, `subpage`, `fasttext`, `tool`, `context`, `drag`).
- Add input adapters for keyboard/keypad, pointer, touch/pen gestures and
  controller/gamepad.
- Add semantic lattice regions with hit testing, focus order, accessible names,
  selected/disabled state and coarse-pointer target expansion.
- Define `Grapheme`, `GlyphRef`, `GlyphMetrics`, `MosaicPattern`, `AssetRef` and
  sprite-frame types independently of the renderer.
- Replace `charCodeAt(0)` assumptions with code-point/grapheme-safe indexing.
  (Byte-protocol peeks — ANSI/VDU parsing, seed digits, the mosaic seed hash —
  keep `charCodeAt` deliberately.)
- Make square and reading registers consume the same character catalogue while
  retaining their own metrics and presentation rules.

**Exit:** the same fixture is navigable and activatable with keyboard, mouse,
touch and a synthetic controller; grapheme and mosaic round trips pass.

## Sprint F2 — Modern Teletext reader and graphics

**Goal:** make the Ceefax interpretation a polished vault reader, not a static
demo screen.

**Status (2026-08-27, as claimed):** Complete. Reader page, subpage, history,
partial three-digit entry and loading/ready/offline/error state now use a
tested GridCore state model. The uCore surface renders pages through the
canonical GridCore page builder, displays pending page entry and connection
state in the screen status row, retries with `R`, and responds to browser
connectivity changes. Semantic page links, FASTEXT, spatial focus,
pointer/touch activation and swipe navigation are already integrated. GridCore
now also supplies tested 2x3-dot mosaic paint/erase, line, rectangle,
flood-fill and stamp operations, plus reusable panel and bar-chart primitives.
The Teletext tab exposes a first Reader/Graphics authoring mode with colour
selection, clear, pointer/touch/pen drawing and keyboard tool shortcuts.
Graphics strokes and shapes are now single undoable transactions with redo
support, and RGBA images can be downsampled into full-screen mosaic stamps.
Dot-space drag selection, visible selection feedback, copy, cut and
paste-as-stamp are wired for mouse, touch, pen and standard keyboard shortcuts;
line and rectangle tools have live drag previews. Named built-in and custom
stamps, refined empty/error guidance, canonical composed data/map/graphics
pages and deterministic golden-renderer coverage complete the sprint. Further
visual tuning belongs to the shared F5 cross-surface polish gate rather than
extending this feature sprint.

**Status (2026-12-12, in-repo reconciliation CP1–CP4):** the claim above was
audited against this repository alone (README boundary rule: installable,
buildable and testable from this repo alone). The pure GridCore modules and
the uCore Vue host evidence held; the in-repo runnable surface did not — the
viewport `TeletextWidget` drove only the control-code `TeletextSurface` plus
the static demo `TeletextPageProvider`, while the canonical reader path and
graphics primitives had no consumer, `TabHost` never attached navigation, and
the widget kept split history/status state. The bounded wiring pass landed:
S1 — `readerState` is the single history owner (all channels via
`dispatchTeletextAction`/`navigateTeletext`), digits run through
`enterTeletextDigit` with a visible `P2··` pending label (live region + status
row), load outcomes drive `loading → ready | error | offline` (`R` retries;
guarded `navigator.onLine`/injected probe; `TeletextSurface.loadPage` now
reports failure observably via `getLoadError`). S2 — opt-in canonical reader
mode when a `BuilderContext` is supplied (injected seam; live
`/api/library/search` fetching stays in uCore per `[00afe]`):
`teletextContent` → `renderReaderTeletextPage` → `bufferToGrid`, regions at
`linkStartRow 6`; `TabHost` passes the seam through and attaches navigation +
status + connectivity on teletext mount. S3 — visible focus/pressed outlines
(`CanvasViewport` overlay rects in lattice dots) and working reader subpages
(re-render + `n/total` announcement). S4 — minimal Reader/Graphics mode: a
widget-owned collapsible panel (Tool/Ink/Edit/Stamps per Macro B) over a
`GridBuffer` copy, paint/erase/line/rectangle/fill/stamp/select with live drag
previews committing on pointer-up as single undoable transactions, clipboard
(extract/copy/cut/paste-as-stamp), named built-in + custom stamps, and an
`ImageData` downsample seam (`setImageStamp`; file-picker UX deferred). S5 —
real `HOLD_GRAPHICS` interpreter semantics (last mosaic held across alpha
cells; `RELEASE` clears); conceal carried per-cell since the CP3 pass
(2026-12-16, `13fb6bb`/`ed7075e` — reveal is the next row per authentic
MODE 7). S6 — full-buffer text goldens (74×25
P100 loading/error/loaded, P101–104, P199, P200 empty shelf, P250 article,
P888, plus P102 classic 40×25) replace marker-only asserts. **Exit wording:**
the desktop/touch PNG screenshot matrix remains the F5 gate below — F2's
in-repo exit is the full-text goldens plus all four input channels; no browser
harness runs in this checkout.

- Extract page state, rendering, navigation and vault loading from the large
  Vue surface into tested GridCore modules.
- Make page numbers, links, FASTEXT labels, cards and document regions semantic
  clickable/tappable lattice regions.
- Support keypad/keyboard page entry, mouse/touch selection, swipe/back,
  controller focus and visible focus/pressed states.
- Complete history, subpages, loading, empty, offline, unavailable and retry
  states.
- Add editorial page primitives: mastheads, rules, panels, charts, maps,
  captions, separated/contiguous mosaics, hold/release graphics, double height,
  conceal/reveal and flash policy.
- Add Teletext graphics authoring with paint, line, rectangle, fill, stamp,
  select, copy and image-to-mosaic conversion.
- Produce golden pages based on high-quality Ceefax visual composition while
  linking to uCode vault content.

**Exit:** representative index, article, data, map and graphic pages pass visual
goldens and all supported input paths at desktop and touch breakpoints.

## Sprint F3 — Pixel, Grid and Layer workflow polish

**Goal:** turn the three wired editors into one coherent creation workflow.

**Status (2026-08-27):** Advanced; final polish remains. Pixel and Grid now expose consistent
saved/modified state, undo/redo availability and standard history shortcuts.
Grid typing, paint, erase, fill, clear, seed loading and resize use shared
transactional document state. Layer now uses the canonical composer for real
create, duplicate, delete, reorder, visibility and lock operations over the map
fixtures. Remaining work is selection/clipboard alignment, Pixel transforms
and animation, touch gesture refinement and the final layout/alignment pass.
Grid now has drag selection, visible selection feedback and shared copy/cut/
paste behavior. Layer opacity is rendered with deterministic cell dithering;
Normal, Multiply, Screen and Overlay affect palette composition, and opacity,
blend and merge-down are exposed in the surface. The World fixture now proves
the canonical six-buffer model (terrain, details, foreground, lighting,
collision and entities), and the selected unlocked buffer is directly editable
by pointer/touch drawing and erasing rather than being a flattened preview.
Pixel now shares selection, copy/cut/paste and reversible horizontal/vertical
flip operations. A reusable sprite/BOB frame model supplies frame add,
duplicate, delete and switching, with previous-frame onion-skin rendering in
the Pixel surface. Selection move/rotate transforms, per-frame duration and
real duration-aware playback are wired. Pixel and Grid drag paths now use
pointer events with touch scrolling suppressed only on their editing canvases.
Further responsive visual tuning belongs to the shared F5 cross-surface gate.

**Closure pass (CP1–CP4):** the remaining items above are closed in-repo.
(CP1) Layer reaches selection/clipboard parity with Grid/Pixel on the selected
layer (`selectLayerRegion`/`copyLayerRegion`/`cutLayerRegion`/
`pasteLayerRegion`/`clearLayerSelectionRegion` on the composer, opaque-overlay
paste, locked/missing refused with no history), plus a per-layer hit test
(`hitTestLayer`: topmost visible, opacity-cleared, inked layer, exposed as the
widget's Hit-test layer action) and a visible selection/cursor focus rect.
(CP2) The Pixel surface now drives the already-tested editor model: Select
drag with visible feedback, Copy/Cut/Paste at the cursor, Flip H/V, Rotate
CW/CCW, Move selection to the cursor, a per-frame duration input reflected in
playback, and an onion-skin toggle. (CP3) The Grid surface gains the Rect
shape tool (`fillRect`/`drawRect` on `GridEditor`), a grapheme-safe brush-character
input, foreground swatches, visible selection/pending-shape/cursor feedback,
and a reading/square register preview toggle. (CP4) All three editing canvases
share one two-finger pinch-to-zoom/two-finger-pan helper
(`widgets/touchGestures.ts`): a second finger suspends the in-progress stroke
(committed as one undo step), the gesture zooms anchored at the finger
midpoint and pans by its delta, and the remaining finger never resumes drawing
from a stale position. Across all three editors the toolbar now shows the same
saved/modified indicator, disables Undo/Redo when unavailable, and marks the
active tool with `aria-pressed`. **Exit wording:** one project moves from
glyph/sprite pixels to grid composition to a layered scene and back — in-repo
evidence is the shared-store project round-trip plus per-editor widget suites
(`packages/gridcore` and `packages/viewport-renderer` vitest) exercised through
pointer, keyboard and two-pointer paths. The desktop/touch golden-screenshot
matrix and responsive visual tuning remain the F5 gate below; no browser
harness runs in this checkout, and the uCore Vue host parity is outside this
repository.

**In-repo editor host (2026-12-10):** the viewport-renderer `TabHost` now mounts
interactive Pixel/Grid/Layer widgets over the shared `SurfaceStore`
(`ucode-project-v1`: grid + pixel animation + `ucode-layer-project-v2` layers,
unified dirty/save, live animation sync), grapheme-safe Grid placement, and
anchored pan/zoom/gridlines forwarded as `pan`/`zoom`/`drag` `GridAction`s.
One `GlyphPanelWidget` is shared across tabs. The uCore Vue host parity and
reviewed asset packs (F4) remain separate follow-ups.

- Shared project/document state, selection model, dirty state and undo/redo.
- Shared tool semantics, shortcuts, pointer/touch gestures and context actions.
- Pixel: zoom/pan, selection transforms, animation frames, onion skin and
  sprite/BOB preview.
- Grid: rectangular/free selection, clipboard, stamp/fill/line/shape tools,
  gridline controls and reading/square register preview.
- Layer: real create/delete/duplicate/reorder, visibility, lock, opacity, blend,
  merge (up and down) and per-layer hit testing. Completed in the Sprint 6
  Layer round: `renameLayer`, `mergeLayerWith`, `floodFillLayer` on the
  composer; Fill tool, name input, foreground swatches and grapheme-safe
  pointer brush in `LayerWidget`, each with a fake-DOM/store-effect test.
- Align toolbars, sidebars, spacing, focus, empty states, labels and responsive
  behavior across all three editors.

**Exit:** one project can move from glyph/sprite pixels to grid composition to
layered scene, save/reload, undo/redo, and operate through mouse, touch and
keyboard without state loss.

## Sprint F4 — Glyph, icon, emoji, symbol, mosaic and sprite catalogue

**Goal:** replace the two-font inspector with a searchable asset system.

**Status (2026-12-12):** Closed for the supported core set. Classification is
truthful (every `deterministic-bitmap` entry resolves to baked pixels via
`characterToPixels`: emoji 12×12 colour, icons 12×12 curated mono, Bedstead
12×20 and Terminal 8×8 mono baked from the committed seed JSONs — no uCore BDF
read at bake time), platform-fallback entries stay explicitly labelled
uncurated, and the 20 UI icons, 17 baked emoji, all 128 mosaic variants
(contiguous/separated preserved), and distinct authored sprite/BOB packs
(real frames with `frameDurationMs`, never mirrors) carry reviewed
deterministic artwork (`curated` badge). The shared panel offers kind filters,
search by uCode ID, and register-from-tab context (square Terminal/Pixel/Grid,
reading Teletext) with no register switch; Pixel handoff integer-scales and
centres, Grid/Layer stamping is lossless for bitmap entries, and BOB frames
land as `PixelAnimation` frames. Catalogue v1 interchange stays additive
(`curated`/`mosaic`/`frameDurationMs`) with duplicate-id, grapheme-mismatch
and unknown-bitmapId rejection. Deferred: the full Extended Pictographic
sweep (86 platform emoji remain uncurated references), new fonts, uCore Vue
host parity, Teletext art in `uCodePlus`, and the F5 screenshot matrix. The
library is integrated into the Pixel and Grid editor sidebars; the standalone
Glyphs view remains the catalogue manager and inspection surface.

- Catalogue tabs/filters for fonts, glyphs, icons, symbols, emoji, Teletext
  mosaics and sprites/BOBs.
- Search by grapheme, Unicode sequence, name, tag, category and uCode ID.
- Full Unicode sequence handling including variation selectors, modifiers and
  joined emoji.
- Deterministic pixel forms for supported assets plus explicit colour/vector
  fallbacks; never silently substitute a host-dependent glyph.
- Render separate contextual libraries in square Terminal and rectangular
  Teletext registers; do not expose paging or register-switch controls.
- Send an asset to Pixel, stamp it into Grid, or add it as a Layer without
  format conversion surprises.
- Versioned import/export, provenance and licensing metadata.

**Exit:** catalogue fixtures cover ASCII, both core fonts, box drawing,
arrows, UI icons, representative emoji sequences, all 64 Teletext mosaic
patterns, and animated sprite/BOB assets. Core UI icons, named emoji and every
built-in sprite/BOB must have reviewed deterministic artwork; platform fallback
entries remain explicitly labelled as uncurated compatibility references.

## Sprint F5 — Cross-surface alignment and release gate

**Status (2026-12-14, F5 CP1–CP5):** Advanced; in-repo gate evidenced, browser matrix still deferred.
GridCore now has a shared visible-focus, disabled-control, coarse-pointer,
reduced-motion and forced-colour contract. A single accessibility policy
(`interaction/accessibility.ts`: `resolveMotionPolicy`, `liveStatusAttributes`,
`cursorAccessibleText`, `regionAccessibleName`, `teletextPageStatusText`) is
consumed by every viewport widget: Pixel/Grid/Layer canvases announce cursor
moves in a polite atomic live region, the Glyph panel and Terminal status use
the same attributes, Teletext exposes `attachStatus`, and reduced motion
stills blink/flash timers and Pixel playback (safe-flash). Deterministic
work budgets (`interaction/performance.ts`, cell/region/entry counts rather
than wall-clock ms) and a single persistence corruption matrix
(`test/persistence-matrix.test.ts`: project, layer project, catalogue, world
stack, symbol map, uvox/2 — wrong format/version, partial, oversized) close
the input-boundary and budget items. Icon-only document actions and editor
regions have accessible names, catalogue register and brush choices expose
selection state, and Grid brush input is now grapheme-safe. The obsolete
two-font Glyph snapshots have been replaced with reviewed 16×12 catalogue
baselines for square and reading registers.

**CP3–CP5 (2026-12-14):** one shared contract now subsumes the scattered
values. `interaction/surface-contract.ts` pins the 16:9 lattice geometry per
register (reading 74×25 exact; square 111×62), the 44px coarse-pointer
minimum, the forced-colour palette/focus mapping and the keyboard-visible
focus outline; `SURFACE_FORKS` registers the five remaining character/input
forks (remote-PTY byte stream, teletext control codes, ANSI/VDU byte
protocol, classic MODE 7 geometry, capsule runtime boundary), each with its
compatibility reason and witness test — the F5 exit gate. The deterministic
work budgets are wired into the real operations: catalogue search charges
per entry, region hit-testing per region, and layer composition per cell
visit, all with the named `WorkCounter` caps. In the viewport renderer,
`CanvasViewport`/`DOMViewport` resolve coarse-pointer and forced-colour
preferences from the host media queries (`pointerPreference`/`forcedColors`
options + `mediaPrefersCoarsePointer`/`mediaPrefersForcedColors` probes);
DOM blink cells now still under reduced motion (CSS media query + policy
gate, safe-flash parity with canvas); editor toolbars size controls through
one `sizeControlsForPointer` helper; colour swatches, layer visibility/lock
toggles and glyph chips/search carry accessible names and pressed state; and
the remote Terminal key path sends whole grapheme clusters instead of single
UTF-16 code units. A deterministic desktop/touch surface matrix
(`packages/viewport-renderer/test/surface-matrix.test.ts`: 1280×720 /
800×450 / 480×270, reading + square + classic geometries, paint budget,
reduced-motion blink steadiness) stands in for the browser screenshot matrix
until a browser harness runs in this checkout.

**Deferred (not claimed):** the complete desktop/touch golden-screenshot
(PNG) matrix and responsive alignment review across every tab (no
browser/golden harness runs in this checkout), screen-reader manual pass
beyond the live region/widget tests, uCore Vue host parity, and pinned BBC
BASIC Depot packaging. F5 does not close until the screenshot matrix exists.

- Visual tokens and geometry shared across uCode and all GridCore views.
- Responsive 16:9 behavior, minimum touch targets and keyboard focus visuals.
- Screen-reader labels and reduced-motion/flash handling.
- Golden screenshots at agreed desktop and touch sizes.
- Performance budgets for atlas loading, hit testing, paint and large layers.
- Manual compatibility pass for BBC BASIC, MODE 7 and capsule surfaces.

**Exit:** no surface-specific character or input fork remains without an
explicit compatibility reason and test.
