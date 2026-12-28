# uCode terminal, Teletext and GridCore delivery sprints

Implementation brief for Cline. The maintainer approved the Teletext profiles, shared geometry contract, map addressing, and tab order. Start with the existing uCode completion card in the native Cline board. Use this brief as the scope update and record each milestone's evidence on the card. Treat the older shell-to-BASIC milestone as superseded by the single-prompt requirement.

## Product requirements

uCode opens at a single BASIC prompt. Immediate commands and numbered programs share the interpreter. The frontend calls its reference **uCode Commands**. Use uCode branding throughout Terminal and Teletext, including boot screens, errors, help, Library display metadata, and accessibility labels. BBC BASIC and historical Teletext references belong in technical documentation and backend provenance.

Teletext is a numbered-page service for published content with original mosaic artwork, double-height headings, colour links, and graphics editing. All eight tabs retain a distinct job and share GridCore data where their jobs intersect.

## Current implementation

The live tab definitions and host interactions are in `frontend-vue/src/surfaces/ucode/UCodeSurface.vue` in the MarkSmith repo. Terminal still exposes a language selector and a branded startup banner. Teletext already has Reader and Graphics modes, a keypad, colour navigation, selection, undo, and stamps. The [Teletext integration sprint](developer-notes/TELETEXT_CATALOGUE_INTEGRATION_SPRINT_2026-08.md) documents the live catalogue adapter and shared reader code. The [older architecture note](TELETEXT_ARCHITECTURE.md) describes a 74×25 surface and predates the documented 40×25 reader integration. Trace the live logical page, renderer dimensions, and input coordinates before changing geometry. The Library currently admits console BASIC titles only, and its NetHack entry points to a BASIC prototype.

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
5. **Both views feed the GridCore tabs.** Terminal and Teletext are grid producers: Terminal yields the 40×25 square-register session grid, Teletext yields the tall-register page grid (80×25 wide, 40×25 classic) with mosaic sextants, colours and double-height headings. Pixel, Grid, Layer, Glyphs and Tools must accept both through one GridCore-owned document (`ucode-grid/1`: origin, cols, rows, register, profile, optional page and address, and cells preserving `mosaic`, `dh`, `blink` and `bold`). Each editor declares the registers and sizes it accepts; a mismatch is refused with a reason naming register and size, or converted only by an explicit action. A Layer world grid never resizes because a document was opened in it. Grid previews a Teletext page with the reader's own mosaic masks and colours but does not become the page editor. The single uCode prompt carries the same documents, so a Terminal screen can be edited in Grid and a page draft can be previewed without leaving the session.
6. **Depot-routed acquisition.** Every download, dependency set, tool, container image, font, asset and sample media enters through the Sonic Depot (`~/Code/Depot`, owner SonicScrewdriver): `sonic depot register` with a SHA-256 and byte size, consume from the Depot path, `sonic depot verify`, and removal only through `depot gc` with a receipt. Dependency sets are retained as one bundle (the `pip download` wheelhouse or npm-cache precedent) and installed offline; container images are `docker save`d, registered, and `docker load`ed, with the engine's layer store treated as a disposable cache. Distributable lanes are described in `global-knowledge/datasets/distribution_catalogue.json`; the local manifest and receipts are never committed. `SONIC DEPOT STATUS` reports health in the prompt, and no raw fetch may be presented as an install.

## Sprint implementation defaults

- Open Teletext in Reader. Expose Graphics as a secondary action. Provide manual subpage controls, with optional rotation and hold.
- Generate the numbered software index from the Software Library catalogue. The range is already reserved: P600 is the library index and P601–609 are titles, matching the Depot's `sonic catalogue snapshot` output and the `SONIC` terminal commands. As established in Sprint 0, P500 is the documentation index and must not be reassigned. Keep published knowledge pages backed by the existing library adapter.
- Pin BBC BASIC for SDL as the backend conformance target. Preserve native verbs such as RUN and LOAD. Start with explicit extension commands such as LIBRARY.RUN and TELETEXT.OPEN. Reuse the existing AMOS-style BASIC graphics shim. Use upstream NetHack with original Amiga-inspired presentation for the first external capsule.
- Every acquisition is Depot-routed (decision 6). A round that installs a dependency, pulls an image, or fetches an asset without a Depot manifest entry and a verification step has not completed.

## Sprint 0 — Baseline and contracts

Inspect the active uCode and uCore checkouts and repository instructions, record revisions and follow the existing verification commands. Capture desktop and narrow screenshots of every actual tab. Inventory routing, unsaved state, geometry and legacy frontend labels. Record which reader helpers the live surface invokes. Establish the acceptance matrix and document the migration from the live 74×25 canvas and 40×25 reader before implementation.

## Sprint 1 — One uCode prompt

Replace the public mode selector and shell-first path with one persistent interpreter session. Route interpreter input and explicit host commands by input ownership. Add help, completion, history and useful failures. Cover direct and numbered commands, text and tokenised programs, graphics, sound, input and files against the pinned runtime. Prove that a program waiting on INPUT receives text literally and that interrupt, reconnect and launch failures preserve the user's program.

## Sprint 2 — Teletext reader and graphical pages

Consolidate page layout, navigation and rendering on the existing GridCore reader contract. Keep catalogue fetching in the uCore adapter. Ship original mosaic mastheads and illustrations, named colour links, keypad and keyboard navigation, subpage controls and usable offline and error pages. Verify wide 80×25 and classic 40×25 profiles, page entry, back, hold, mosaics, double height, focus and reduced motion at desktop and narrow sizes. Check that authored graphics and hit targets align after resizing. Capture goldens of real, populated pages.

## Sprint 3 — Connect the eight tabs

Implement the table's handoffs through shared IDs and routes. Prove Glyphs → Pixel → Grid → Layer → Grid with consistent assets and restored coordinates. Prove Teletext Graphics → Grid → Teletext preview with the same mosaic masks and colours. Prove Teletext map page → Layer at a named location → Grid for that address → Layer at the same cell → original Teletext page. Test an 80×25 view spanning neighbouring 40×25 grids, selection and edits on both sides of the seam, and a non-default editor size. Verify coordinate accuracy after resizing, zooming and panning, and reopen existing worlds to verify address and dimension compatibility. Prove both producers reach the GridCore tabs through one `ucode-grid/1` document: a Terminal session grid and a Teletext page grid each open in Grid and Layer with `mosaic`, `dh`, `blink` and `bold` intact; a register or size mismatch is refused with a reason naming both; and no Layer stack is resized by an opened document. Check draft retention, incompatible asset feedback, published content isolation, and keyboard navigation across the full surface.

## Sprint 4 — Shared launch contract and NetHack

Start an early build feasibility check in Sprint 0. Implement the shared catalogue launch contract after the prompt interface settles. Run BASIC Lab through both Library and Terminal. Package a pinned upstream NetHack release in a container through the uCore host, then play it in the uCode viewport in text mode. Add the original Amiga-inspired GridCore skin and read-only LENS state. Keep input, rules and saves with the game. Acquire the image and every dependency set through the Sonic Depot (register with SHA-256, verify, then load) so the edition installs with the network unavailable. Document edition, provenance, distribution terms, container setup and removal, resource budget and per-title save lifecycle. Resolve the prototype's catalogue identity before certifying the upstream entry.

## Sprint 0 record (2026-11-28)

Closed. Full baseline, blockers and acceptance matrix:
[UCODE_SPRINT0_BASELINE_2026-11-28.md](developer-notes/UCODE_SPRINT0_BASELINE_2026-11-28.md).
Evidence also on card `5dd99`.

- Revisions: uCode `main` `1b9561b`, uCore `main` `82d9937`, both clean;
  runtime contract `ucode-runtime/1` revision `2026-11-18.1`.
- Checks: GridCore build pass, reader suite 31 pass, uCode Python 229 pass /
  34 skip, uCore type-check clean, uCore vitest 198 pass, uCode adapter routes
  2 pass, home-path policy OK. Full Playwright baseline is **red**: 28 pass /
  17 fail (3 Teletext editorial goldens from the assistant button overlapping
  the canvas; 14 Developer/Workflow 30 s timeouts).
- Live surface contradicts four approved decisions: tab order still starts with
  Tools, Terminal still offers a `Local input` / `BBC BASIC` selector, Teletext
  renders 74×25 only, and the Library calls a 265-line BASIC NetHack prototype
  "verified"/"enhanced" with unenforced smoke evidence.
- Measured facts that shape the next sprints: reading cells are 3×5 dots and
  mosaic cells 2×3 dots; wide-page artwork is authored in page-absolute mosaic
  dots (columns 43–71), so 40×25 is text-only today; `P500` is already the
  documentation index; `launchable` and `launch_plan()` disagree for four
  titles; two incompatible documents both call themselves `ucode-library/1`;
  world grids are literal 40×25 with 2×2 child addresses and no spanning
  viewport.
- Feasibility: upstream NetHack 3.6.6 (`nethack-console 3.6.6-3+b2`, Debian
  bookworm arm64) runs in a container on this host once `TERM` and a sized PTY
  are supplied; uCore has no container lifecycle API yet.
- Depot: the contract and CLI were verified (`sonic.cli depot list` shows the
  nanocoder installer and npm-cache bundle). Two Sprint 0 acquisitions bypassed
  it — a direct registry pull and a direct PyPI install — and are recorded with
  remediation D1–D4 / S1-11. All later acquisition, including the NetHack image,
  is Depot-routed (decision 6).
- Producers: Terminal and Teletext handoffs into the GridCore tabs are absent
  today, and the host-owned `ucode-grid-v1` document drops mosaic/double-height
  flags and can resize the Layer editor. Decision 5 defines `ucode-grid/1` plus
  admission rules; tasks S2-7 and S3-9 and acceptance check E2E-3 cover them.
- Page reservations corrected: the software index is P600 with titles at
  P601–609, already reserved by GridCore's provider and the Depot catalogue
  snapshot. P500 stays documentation.

Sprint 1 starts from tasks S1-1…S1-11 in the baseline record. Complete: S1-11
(Depot-backed environment), S1-1 (one persistent interpreter and **uCode
Commands**), S1-2 (input ownership), S1-4 (approved tab order), S1-6's editorial
goldens and glyph font race, S1-8 (one launch predicate), S1-9 (NetHack prototype
and upstream edition separated) and S1-10 (Depot-backed onboarding). Next: S1-5
(80×25 wide and 40×25 classic Teletext profiles from one geometry helper), the
narrow Terminal viewport, and S1-3 (help, completion, history).

## Library closeout and offline deployment demonstration

Complete this review before handing off from the uCode round. Record each Library title's exact edition, launch adapter, media source, compatibility evidence, missing capabilities, and next owner. Use P600 and the existing P601–609 reservations for the demo.

| Title | Starting point | Closeout evidence |
| --- | --- | --- |
| NetHack | Current record points to a BASIC prototype | Identify the prototype separately. Launch pinned upstream NetHack from the Library and prompt, show text and original Amiga-inspired GridCore tiles, change floors, save, exit and resume. Record controls, renderer and read-only LENS coverage. |
| Adventure Construction Set | Repository research and LENS/emulator code, with uConstruct as an inspired builder | Verify what actually runs. Separate historical edition research from the uConstruct learning capsule. Record exact edition, media and adapter gaps. Demonstrate uConstruct if its verification gate passes. |
| Elite | Research entry for BBC Micro user-supplied media | Record the exact edition, emulator, required media or firmware, verified fingerprint, and launch and control gaps. Enable launch only after the supported edition passes its evidence gate. |
| BASIC Lab, Apple Panic, Eamon, Knight Orc, uConstruct, Repton and any additional entries | Mixed verified, configured and research states | Probe each in the packaged environment. Record launch, input, presentation and save support where applicable. Use BASIC Lab as the known BASIC control. Report blocked and untested entries with their reasons. |

Demonstrate local container deployment from the registered NetHack image archive. On a supported macOS host with the container engine available and the image absent, list the archive in Sonic Depot, verify its SHA-256, load it offline, and launch it through uCore. Show image identity, resource limits, and edition-specific save storage. Recreate the container and show that the save survives. Show the removal path for the local image and the Depot receipt path for archive retirement. Capture the terminal transcript and a short Library-to-game recording or screenshots.

Record source, engine, dependencies, tiles, fonts, and media separately in the edition evidence. For each, record upstream version or revision, checksum, license or terms, required notices and source obligations, and whether uDOS may redistribute the exact artifact or must require user-supplied media. Show credits in Library edition details and include the applicable notices with the package. Use the reviewed Layer 0 distribution catalogue for distributable entries. Keep uncertain rights and unverified editions out of redistributed bundles. Treat a matching hash as integrity evidence and require separate rights evidence before release.

## Release proof

From a clean supported macOS install, type and run a BASIC program, open a Teletext page with mosaic artwork, follow its Library link, launch NetHack, change dungeon level, save, quit and resume. Repeat with the graphical presentation. Return to uCode and LIST the original BASIC program. Include a failure and recovery run, an asset round-trip, frontend label checks and targeted runtime, GridCore and browser test results. Each Cline round records changed repositories, verification and the next checkpoint.
