# Skins and controls register

Measured from [`../catalogue.json`](../catalogue.json)
(`ucode-library/1`, 13 titles) on 2026-12-27. The catalogue is the
source of truth; this register only counts what it declares, so a
skin or control listed here is a declaration, not a launch claim —
status semantics stay in [`../catalogue.md`](../catalogue.md).
Re-measure before quoting: count `skins[].id` and `controls[]`
across all titles, and check every skin `path` exists.

## Skins: 29 declarations, 14 distinct ids

| Skin id | Titles | Path-backed |
| --- | ---: | ---: |
| `teletext-classic` | 9 | 1 (repton) |
| `dark-mode` | 3 | 0 |
| `original` | 3 | 1 (tile-fixture) |
| `terminal-green` | 2 | 0 |
| `paper-retro` | 2 | 0 |
| `corrected` | 2 | 1 (tile-fixture) |
| `retro_pixel` | 1 | 1 (apple-panic) |
| `teletext_classic` | 1 | 1 (apple-panic) |
| `dark-fantasy` | 1 | 0 |
| `amiga-tiles` | 1 | 0 |
| `pixel-art` | 1 | 0 |
| `repton-classic` | 1 | 1 (repton) |
| `enhanced-wireframe` | 1 | 0 |
| `enhanced` | 1 | 1 (tile-fixture) |

Only 7 of 29 declarations name a skin file, across 3 titles
(apple-panic 2, repton 2, tile-fixture 3), and all 7 paths exist.
The other 22 are id-only: a host must supply the skin by id, or the
declaration is aspirational. Id-only is not automatically wrong —
`dark-mode` and `paper-retro` read as host themes — but nothing in
the catalogue distinguishes a host-supplied theme from an unwritten
file, so do not render an id-only skin as proven.

Naming split to decide, not silently fix: the teletext skin is
`teletext-classic` on 9 titles and `teletext_classic` on
apple-panic, whose declaration is path-backed
(`programs/apple-panic/skin/teletext_classic.skin.yaml`). A host
keying skins by exact id sees two skins. Renaming either spelling
is a maintainer decision because a host may already key on it;
until then, consumers should treat the two ids as one intended
skin and say so.

## Skins by device reading

- Mode 7 (teletext): 10 of 13 titles declare a teletext skin
  (9 `teletext-classic` + apple-panic's variant), including all 7
  `verified` titles. The 3 without are elite and amiga
  (`research`, authentic-edition records) and tile-fixture
  (`enhanced` pinned fixture). Device entry:
  [mode7-teletext.md](mode7-teletext.md).
- Mode 1 (terminal): only basic-lab and bob-parade declare
  `terminal-green`, both id-only; the other verified titles reach
  the terminal through their runtime, not a named skin. Device
  entry: [mode1-terminal.md](mode1-terminal.md).
- Mode 9 (spatial): no title declares a spatial skin. That matches
  the catalogue holding no Mode 9 title; the spatial surface is
  served by the mode manifest and trace export, not the catalogue.
  Device entry: [mode9-spatial.md](mode9-spatial.md).

## Controls: 35 declarations, 6 distinct ids

| Control | Titles |
| --- | ---: |
| `keyboard` | 12 |
| `pointer` | 10 |
| `touch-equivalent` | 9 |
| `gamepad` | 2 |
| `bbc-keyboard` | 1 |
| `modern-gamepad` | 1 |

Every title declares a keyboard of some spelling: 12 `keyboard`
plus elite's `bbc-keyboard` (the authentic-edition record, which
also declares `modern-gamepad` instead of `gamepad`). As with the
teletext skin, the split spellings may be deliberate — original
hardware versus modern equivalent — so they are recorded here, not
normalised. `touch-equivalent` on 9 titles is a claim a host must
honour with a touch mapping; the catalogue records no evidence
field for controls, so it stays a declaration until a host proves
it per title.

## Queue

- Decide the `teletext-classic` / `teletext_classic` spelling and,
  if unifying, rename in catalogue and skin filename in one change.
- Mark id-only skins as host-supplied or file-backed in the record
  shape, so 22 declarations stop reading alike.
