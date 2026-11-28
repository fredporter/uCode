# uCode terminal, Teletext and GridCore delivery sprints

Implementation brief for Cline. The maintainer approved the Teletext profiles, shared geometry contract, map addressing, and tab order. Start with the existing uCode completion card in the native Cline board. Use this brief as the scope update and record each milestone's evidence on the card. Treat the older shell-to-BASIC milestone as superseded by the single-prompt requirement.

## Product requirements

uCode opens at a single BASIC prompt. Immediate commands and numbered programs share the interpreter. The frontend calls its reference **uCode Commands**. Use uCode branding throughout Terminal and Teletext, including boot screens, errors, help, Library display metadata, and accessibility labels. BBC BASIC and historical Teletext references belong in technical documentation and backend provenance.

Teletext is a numbered-page service for published content with original mosaic artwork, double-height headings, colour links, and graphics editing. All eight tabs retain a distinct job and share GridCore data where their jobs intersect.

## Current implementation

The live tab definitions and host interactions are in [UCodeSurface.vue](../../uCore/frontend-vue/src/surfaces/ucode/UCodeSurface.vue). Terminal still exposes a language selector and a branded startup banner. Teletext already has Reader and Graphics modes, a keypad, colour navigation, selection, undo, and stamps. The [Teletext integration sprint](TELETEXT_CATALOGUE_INTEGRATION_SPRINT_2026-08.md) documents the live catalogue adapter and shared reader code. The [older architecture note](TELETEXT_ARCHITECTURE.md) describes a 74×25 surface and predates the documented 40×25 reader integration. Trace the live logical page, renderer dimensions, and input coordinates before changing geometry. The Library currently admits console BASIC titles only, and its NetHack entry points to a BASIC prototype.

## Tab roles and handoffs

| Tab | Responsibility | Handoff |
| --- | --- | --- |
| Terminal | Live uCode session, program editing and execution | Open a Teletext page by address or launch a Library edition by ID. Resume the same program buffer after exit. |
| Teletext | Read numbered pages and compose mosaic graphics | Open a referenced Library edition or reuse a Glyphs asset. Send an editable page draft to Grid and preview it with the same page renderer. |
| Pixel | Edit an individual glyph, tile, sprite or frame | Open an asset from Glyphs and save it to the project catalogue so Grid and Teletext can reuse it. |
| Grid | Compose and inspect a single cell grid | Place Glyphs assets. Open a Layer's selected grid in context. Preview or export compatible Teletext drafts. |
| Layer | Navigate and compose addressed grids as a world or stack | Open a cell or grid in Grid and return to the same layer and coordinates. |
| Glyphs | Browse shared and project glyphs, mosaics and sprites | Edit in Pixel or insert into a compatible Grid or Teletext draft. |
| Library | Discover, verify and launch a precise software edition | Open its Teletext listing or launch into Terminal. Preserve the current catalogue selection on return. |
| Tools | GridCore conversions, inspection and existing scoped Banana Studio operations | Take the current asset, grid or layer as input and link back to the resulting artifact. |

Use stable project and artifact IDs for cross-tab links. Carry a page address, edition ID, or layer coordinate where relevant. Preserve editor drafts, selection and scroll on tab switches. Use explicit copies for editing published pages or canonical assets. GridCore owns formats and rendering. uCore hosts sessions, data access and routes. uFlow owns delivery task state. Follow AppShell and USX controls.

## Approved surface decisions

1. **Wide and classic Teletext.** Use 80×25 for the uCode home, software index, and map-linked pages. Keep 40×25 as the classic page format and preserve authored cell positions in both profiles. Give wide pages original mosaic artwork, double-height headings, page numbers, and four colour shortcuts with text labels. On narrow screens offer a classic layout where one exists. Use aspect-preserving scaling and viewport controls for authored pages. [ETSI EN 300 706](https://www.etsi.org/deliver/etsi_en/300700_300799/300706/01.02.01_60/en_300706v010201p.pdf) is the reference for classic geometry.
2. **Shared GridCore geometry.** Specify content columns and rows, cell proportions, and viewport dimensions independently. Use a shared coordinate transform for drawing, hit testing, and selection across resize, zoom and pan. Support tall Teletext cells, square map tiles, and other supported editor grid sizes. Read existing documents with their existing dimensions and validate dimensions against the owning format.
3. **Stable map addresses.** Preserve existing 40×25 addressed Layer grids and their 2×2 parent–child relationship. Support an 80×25 viewport spanning two neighbouring grids where available. Route selection and edits through the correct grid address and cell at the seam. A Teletext location link opens Layer at a specific world address and cell. World chunk size changes require a separate format decision.
4. **Eight connected tabs.** Order them Terminal, Teletext, Library, Glyphs, Pixel, Grid, Layer, Tools. Keep page-local mosaic composition in Teletext, reusable artwork in Glyphs and Pixel, single-grid composition in Grid, and world navigation in Layer. Use one tab strip and keep handoffs contextual.

## Sprint implementation defaults

- Open Teletext in Reader. Expose Graphics as a secondary action. Provide manual subpage controls, with optional rotation and hold.
- Generate the numbered software index from the Software Library catalogue. Check existing page reservations before assigning P500. Keep published knowledge pages backed by the existing library adapter.
- Pin BBC BASIC for SDL as the backend conformance target. Preserve native verbs such as RUN and LOAD. Start with explicit extension commands such as LIBRARY.RUN and TELETEXT.OPEN. Reuse the existing AMOS-style BASIC graphics shim. Use upstream NetHack with original Amiga-inspired presentation for the first external capsule.

## Sprint 0 — Baseline and contracts

Inspect the active uCode and uCore checkouts and repository instructions, record revisions and follow the existing verification commands. Capture desktop and narrow screenshots of every actual tab. Inventory routing, unsaved state, geometry and legacy frontend labels. Record which reader helpers the live surface invokes. Establish the acceptance matrix and document the migration from the live 74×25 canvas and 40×25 reader before implementation.

## Sprint 1 — One uCode prompt

Replace the public mode selector and shell-first path with one persistent interpreter session. Route interpreter input and explicit host commands by input ownership. Add help, completion, history and useful failures. Cover direct and numbered commands, text and tokenised programs, graphics, sound, input and files against the pinned runtime. Prove that a program waiting on INPUT receives text literally and that interrupt, reconnect and launch failures preserve the user's program.

## Sprint 2 — Teletext reader and graphical pages

Consolidate page layout, navigation and rendering on the existing GridCore reader contract. Keep catalogue fetching in the uCore adapter. Ship original mosaic mastheads and illustrations, named colour links, keypad and keyboard navigation, subpage controls and usable offline and error pages. Verify wide 80×25 and classic 40×25 profiles, page entry, back, hold, mosaics, double height, focus and reduced motion at desktop and narrow sizes. Check that authored graphics and hit targets align after resizing. Capture goldens of real, populated pages.

## Sprint 3 — Connect the eight tabs

Implement the table's handoffs through shared IDs and routes. Prove Glyphs → Pixel → Grid → Layer → Grid with consistent assets and restored coordinates. Prove Teletext Graphics → Grid → Teletext preview with the same mosaic masks and colours. Prove Teletext map page → Layer at a named location → Grid for that address → Layer at the same cell → original Teletext page. Test an 80×25 view spanning neighbouring 40×25 grids, selection and edits on both sides of the seam, and a non-default editor size. Verify coordinate accuracy after resizing, zooming and panning, and reopen existing worlds to verify address and dimension compatibility. Check draft retention, incompatible asset feedback, published content isolation, and keyboard navigation across the full surface.

## Sprint 4 — Shared launch contract and NetHack

Start an early build feasibility check in Sprint 0. Implement the shared catalogue launch contract after the prompt interface settles. Run BASIC Lab through both Library and Terminal. Package a pinned upstream NetHack release in a container through the uCore host, then play it in the uCode viewport in text mode. Add the original Amiga-inspired GridCore skin and read-only LENS state. Keep input, rules and saves with the game. Document edition, provenance, distribution terms, container setup and removal, resource budget and per-title save lifecycle. Resolve the prototype's catalogue identity before certifying the upstream entry.

## Release proof

From a clean supported macOS install, type and run a BASIC program, open a Teletext page with mosaic artwork, follow its Library link, launch NetHack, change dungeon level, save, quit and resume. Repeat with the graphical presentation. Return to uCode and LIST the original BASIC program. Include a failure and recovery run, an asset round-trip, frontend label checks and targeted runtime, GridCore and browser test results. Each Cline round records changed repositories, verification and the next checkpoint.
