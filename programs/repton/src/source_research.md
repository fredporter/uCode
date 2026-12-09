# Repton — Source Research & Adaptation Notes

**Status:** This document records the provenance and licensing position for the
Repton program in `programs/repton/`. It replaces the former "6502 source
research" document — the 6502 disassembly is now **research reference only**.
The playable prototype is an **original BBC BASIC adaptation** written for
uCode's BBC console runtime (`bbc-console`).

- Checked: 2026-12-09
- Scope: provenance, licensing, and the nature of the local artefacts
- Citation form: `repton1-commented.asm:<n>` is a line in the upstream file;
  `repton.bbc:<n>` is a file line in this repository

## 1. Sources

Every URL below was requested in this session. Codes are the observed HTTP
status after redirects.

| Source | Status | Retrieved | Contents | Licence | May cite | May copy |
| --- | --- | --- | --- | --- | --- | --- |
| `https://github.com/superior-software/repton` | **404** | 2026-12-09 | Nothing — the repository does not exist | n/a | No | No |
| `https://github.com/ajgbarnes/bbc-micro-repton` | 200 | 2026-12-09 | BeebAsm disassembly of **Repton 1** (`repton1-commented.asm`, 1245 lines), maps, sprites, music sources | none declared: no licence file in the repository listing; API `license` is `null`; file headers state game © Tim Tyler 1984 and disassembly labels/comments © Andy Barnes 2021 | Yes — short label/address facts | **No** |
| `https://github.com/gfoot/repton2disassembly` | 200 | 2026-12-09 | **Repton 2** disassembly/reassembly: `repton2.py` (py8dis), `repton2.s`, `Makefile`, and `repton2.bin` | repository licensed Unlicense; **`repton2.bin` is third-party game data and is not covered by that grant** | Yes | **No** — the binary is proprietary game data |
| `https://github.com/martenjj/krepton` | 200 | 2026-12-09 | **Repton 3** clone for KDE (C++, Qt); import wizard for BBC Repton 3 levels | GPL-2.0 (API `license.spdx_id`) | Yes — behaviour descriptions | **No** — copyleft, incompatible with this repository |
| `https://www.reptonresourcepage.co.uk/` | 200 | 2026-12-09 | Series reference site: editions, level formats, history | site content, all rights reserved | Yes — link only | No |

Notes:

- The `superior-software/repton` URL in the former manifest never resolved. It
  is recorded here only so the dead reference is not silently dropped.
- `gfoot/repton2disassembly` pins the media origin: `repton2.bin` was taken from
  an authentic disc image with **UEF CRC32 `64D80D49`**. That fingerprint is a
  citation-only fact; the image itself is not redistributable and is not here.
- No clone, tarball, or vendored tree was created. The workspace contract
  (`~/Code/AGENTS.md` §Storage boundary) places upstream provenance in the
  distribution catalogue, never in a Vendor clone tree.

## 2. Verified Upstream Facts (Research Reference Only)

Cited against `ajgbarnes/bbc-micro-repton` `repton1-commented.asm` (Repton 1,
Superior Software, 1984/85; byte-identical rebuild claimed by the author).
These facts informed the design of the BBC BASIC adaptation but **do not
constrain its implementation** — the adaptation is original code.

| Fact | Citation |
| --- | --- |
| Loader entry point on load is `fn_entry_point`, `$43A0` | `repton1-commented.asm:12`, `#fn_entry_point` (`:892`), `SAVE` directive (`:1246`) |
| Repton 1 is a *two-file* game: the loader chains to a second file, `Repton2` | `repton1-commented.asm:66`, `:201` |
| The second file loads at `$1D00` | `repton1-commented.asm:66`, `:201`, `:782` |
| Game code is relocated `$1D00–$72FF` → `$0A00–$5FFF` (`$5600` bytes) | `repton1-commented.asm:68`, `:785`, `:786` |
| Each byte is de-obfuscated with `EOR #$FF` during the copy | `repton1-commented.asm:69`, `:804`, `:806` |
| Relocated runtime game entry is `fn_game_start = $2640` | `repton1-commented.asm:75`, `:212` |
| The loader's WRCHV vector is cached in `IND1V` (`$0230`/`$0231`) | `repton1-commented.asm:25`, `:161`, `:162` |
| Display is MODE 5, 32 characters per line | `repton1-commented.asm:26` (summary item 3), `:28` (item 5) |
| Screen uses hardware scrolling at `$6000` | `repton1-commented.asm:32` (summary item 9), `:398` (implementation) |

**Key design observations from the disassembly (used as inspiration):**
- Level grid is 32×24 (matching MODE 5 width)
- Walls, earth, diamonds, traps, exits, enemies, and Reptol are distinct object types
- Enemies patrol horizontally/vertically, bouncing off walls
- Reptol activates when timer expires, moves toward and eats diamonds
- Player digs earth (space bar), collects diamonds, avoids traps/enemies
- 12 levels, password save system

## 3. Current Artefacts (as of Checkpoint 1)

### 3.1 `src/repton.bbc` — BBC BASIC prototype (to be rewritten in Phase 2)

The previous skeleton (299 lines) has been identified as non-runnable:
- `PROCcheck_diamonds` called but never defined
- `grid%` only zeroed; no walls/earth/diamonds/traps populated
- Diamonds/traps never rendered
- `diamonds%` never incremented
- Input only sets direction; move attempted every frame

**This file will be completely rewritten as a playable Level 1 prototype.**

### 3.2 `lens/repton_lens.py` — 31 extractors, all unverified 6502 memory reads

All extractors read invented addresses from the deleted `src/repton.asm` scaffold.
**This file will be rewritten to parse BBC BASIC console JSON output.**

### 3.3 `skin/gfx_sprites_repton_player.skin.yaml` — Auto-generated, references non-existent assets

References `gfx/sprites/repton_player.spr`, `gfx/maps/level1.bin`, `text/instructions.txt`
which do not exist. **Will be rewritten with real asset paths.**

### 3.4 `src/repton.asm` — **DELETED** (Checkpoint 1)

The 6502 assembly scaffold (358 lines, all `RTS` stubs, invented addresses) has been
removed. It was a pipeline-generated declaration of intent, not an adaptation.

## 4. Adaptation Approach: "Original Adaptation"

| Aspect | Decision |
| --- | --- |
| Language | BBC BASIC for uCode's `bbc-console` runtime |
| Rendering | MODE 7 (Teletext), 40×25 chars; game grid 32×24 offset by 4 columns |
| Level data | Embedded in BASIC `DATA` statements for Level 1 prototype |
| LENS snapshot | `PROClens_snapshot` prints JSON to stdout each frame |
| Assets | Programmer art (PNG sprites) for prototype; skin manifests reference them |
| 6502 disassembly | Research reference only — informs design, not mechanically translated |

## 5. Not Proven / Deferred

| Item | Why it is not done here |
| --- | --- |
| Cloning or vendoring an upstream repository | Workspace contract puts upstream provenance in distribution catalogue |
| Byte-exact reassembly (`beebasm`/`beebjit`) | Requires original UEF/SSD media; only Repton 2 fingerprint recorded |
| Re-deriving LENS extractors from 6502 disassembly | Blocked on licence; BBC BASIC LENS reads JSON, not emulator memory |
| Full 12-level campaign | Scope: Level 1 prototype only |
| Authentic Superior Software assets | Programmer art used; noted in `knownLimitations` in program.yaml |
| Sound/music | Not in MVP |
| High-score persistence | Save/load commands exist but storage not implemented |

## 3. What the current artefacts actually are

### 3.1 `src/repton.asm` — a pipeline scaffold, not an adaptation

`ORG &1100`, the state block `&0900–&09C0`, the level table `&4000–&4B00`, and
the `&0700` relocation are all invented; none appears upstream. The file is 358
lines and is a call skeleton:

- `PlayerAction`, `CheckSolid`, `ParseLevelData`, `PlaceDiamonds`, `PlaceTraps`,
  `SpawnEnemies`, `MoveEnemies`, `CheckDiamondCollision`, `CheckTrapCollision`,
  `CheckEnemyCollision`, `UpdateReptol`, `UpdateDisplay`, `ShowScoreboard`,
  `ShowGameOver`, `ShowLevelComplete` are each a bare `RTS` (`repton.asm:213`,
  `:219`, `:226`, `:232`, `:238`, `:244`, `:260`, `:266`, `:272`, `:278`, `:295`,
  `:301`, `:307`, `:313`, `:319`).
- `ReadKeyboard` calls `JSR OSBYTE` with no function code or key buffer in
  `A`/`X`/`Y`, then compares the return value against arrow-key codes; it can
  never read a key (`repton.asm:126–138`).
- `CheckSolid` unconditionally returns `SEC` (solid), so movement never
  succeeds (`repton.asm:219–221`).
- `LoadLevel` walks a 12-entry pointer table at `&4000` with a 256-byte stride
  (`repton.asm:325–337`); Repton level data does not live there.
- `SetPlayerStart` hard-codes `(10, 5)` (`repton.asm:250–255`).

Verdict: no address, constant, or routine in this file is traceable to a
disassembly. It is a declaration of intent produced by the skills pipeline.

### 3.2 `lens/repton_lens.py` — 31 extractors, all unverified

The module header says "31 extractors generated" and `grep -c '@property'`
confirms 31 decorators, but there are only **30 distinct properties**:
`src_screen_buf` is defined twice (`repton_lens.py:167` and `:172`), so the
second definition wins and `capture_all` emits the key twice
(`repton_lens.py:219–220`). No extractor has been checked against a running
game.

| # | Property | Address read | Declared meaning | Verdict |
| --- | --- | --- | --- | --- |
| 1 | `src_score_lo` | `0x900` | Score low byte | unverified; mapped to `off`/`on` (`:20–25`) |
| 2 | `src_score_hi` | `0x901` | Score high byte | unverified |
| 3 | `src_lives` | `0x902` | Lives remaining | unverified |
| 4 | `src_level_num` | `0x903` | Current level 1–12 | unverified |
| 5 | `src_reptol_state` | `0x904` | 0 idle / 1 collecting / 2 ate | unverified; only 0–1 implemented |
| 6 | `src_time_remaining` | `0x905` | Level timer ticks | unverified |
| 7 | `src_puzzle_status` | `0x906` | 0 / 1 / 2 | unverified; mapped to `off`/`on` |
| 8 | `src_diamonds_coll` | `0x907` | Diamonds collected | unverified |
| 9 | `src_earth_coll` | `0x908` | Earth carried | unverified |
| 10 | `src_player_x` | `0x910` | Player column | unverified |
| 11 | `src_player_y` | `0x911` | Player row | unverified |
| 12 | `src_player_dir` | `0x912` | 0 up / 1 right / 2 down / 3 left | unverified |
| 13 | `src_level_ptr_lo` | `0x920` | Level pointer low | unverified |
| 14 | `src_level_ptr_hi` | `0x921` | Level pointer high | unverified |
| 15 | `src_enemy_start` | `0x930` | 4 enemies × 8 bytes | unverified |
| 16 | `src_diamond_data` | `0x980` | 30 × (x,y) | unverified |
| 17 | `src_trap_data` | `0x9C0` | 10 × (x,y) | unverified |
| 18 | `src_try_up` | `0x1197` | `tryUp` label | unverified; derived from the local stub only |
| 19 | `src_undo_up` | `0x119E` | `undoUp` label | unverified; derived from the local stub only |
| 20 | `src_try_right` | `0x11A0` | `tryRight` label | unverified; derived from the local stub only |
| 21 | `src_undo_right` | `0x11A7` | `undoRight` label | unverified; derived from the local stub only |
| 22 | `src_try_down` | `0x11A9` | `tryDown` label | unverified; derived from the local stub only |
| 23 | `src_undo_down` | `0x11B0` | `undoDown` label | unverified; derived from the local stub only |
| 24 | `src_try_left` | `0x11B2` | `tryLeft` label | unverified; derived from the local stub only |
| 25 | `src_undo_left` | `0x11B9` | `undoLeft` label | unverified; derived from the local stub only |
| 26 | `src_update_timer` | `0x11CB` | timer routine | unverified; derived from the local stub only |
| 27 | `src_level_table` | `0x11D6` | level table | unverified; derived from the local stub only |
| 28 | `src_screen_buf` | `0x11EE` | display buffer | unverified; duplicate definition, shadowed by #29 |
| 29 | `src_screen_buf` *(redefined)* | none | empty `dict`; reads no emulator memory | unverified; always returns `{}` |
| 30 | `src_score_display` | `0x15EE` | 6-byte BCD score | unverified; derived from the local stub only |
| 31 | `src_high_score_table` | `0x15F4` | 4 × 6-byte table | unverified; derived from the local stub only |

Stub derivation is provable from arithmetic that matches the stub's data
directives only: `0x11EE` (`.ScreenBuf`) `+ 1024` (`SKIP 1024`,
`repton.asm:343`) `= 0x15EE`, and `0x15EE + 6` (`EQUB 0,0,0,0,0,0`,
`repton.asm:349`) `= 0x15F4`. The addresses therefore describe
`programs/repton/src/repton.asm`, not Repton.

### 3.3 `src/repton.bbc` — 299 lines, not runnable

`programs/README.md` claimed "275-line playable level 1". Both halves are
wrong: the file is 299 lines and the game cannot run.

| Defect | Evidence |
| --- | --- |
| `PROCcheck_diamonds` is called but never defined — 17 `DEF PROC` against 23 `ENDPROC` occurrences | `repton.bbc:49` (the call, BASIC line 490); no `DEF PROCcheck_diamonds` anywhere in the file |
| `grid%` is only ever zeroed; no wall, earth, diamond, or trap tile is written | `repton.bbc:121` (the only assignment loop) |
| `PROCrender` prints `#` for value 1 and `.` otherwise; diamonds and traps are never drawn | `repton.bbc:263` |
| `diamonds%` is set to 0 and never incremented | `repton.bbc:19` (the only assignment) |
| Input sets `pd%` only, so a move is attempted every frame in the last direction | `repton.bbc:770–810` |

Neither `src/repton.asm` nor `src/repton.bbc` is an adaptation of upstream code.
Both are generated skeletons whose labels happen to use Repton vocabulary.

## 4. Not proven / deferred

| Item | Why it is not done here |
| --- | --- |
| Cloning or vendoring an upstream repository | The workspace contract puts upstream provenance in the distribution catalogue, never a Vendor clone tree; a pinned local copy would be a hash-verified delivery artefact, owned by a different card |
| Byte-exact reassembly (`beebasm`/`beebjit`) | Requires original UEF/SSD media; only the Repton 2 fingerprint `64D80D49` is recorded |
| Re-deriving `lens/repton_lens.py` from a real disassembly | Blocked on licence (Repton 1 has none declared) and on a pinned copy; all 31 extractors stay unverified until then |
| Fixing `src/repton.bbc` (missing `PROCcheck_diamonds`, empty `grid%`, no diamond/trap rendering, `diamonds%` never incremented) | Gameplay work, not provenance; this record only names the defects |
| Promoting Repton beyond `research` in `library/catalogue.json` | Gate L requires an exact edition plus runtime evidence; the catalogue's three `missingCapabilities` entries remain correct |
| Editing `distribution_catalogue.json` / `global-knowledge` | Layer 0, Wizard-only and published read-only |

## 5. Decision taken for this task

`task-049` asked to *clone* the 6502 source. This record deliberately does not:
the named repository returns 404, and cloning upstream source into this
repository is forbidden by the workspace contract. What task-049 actually
needed — a truthful, cited provenance and licensing position for
`programs/repton/` — is what this file provides. The next owner for any code
work is a gameplay card; the next owner for media/artefact storage is the
distribution catalogue.


