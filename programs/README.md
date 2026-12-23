# uCode Programs — Classic Adaptations, Fixtures and Research

Eleven program directories, thirteen catalogue titles. The catalogue
(`../library/catalogue.json`) is the source of truth for status: this
page mirrors it, it does not invent its own. A title is only launchable
when its catalogue status says so — `research` titles are records, not
promises, and each carries its `missingCapabilities` in the catalogue.

## Verified capsules (BBC BASIC on the pinned console)

Original BBC BASIC programs with `evidence/compatibility.json` recorded
against the pinned console; the evidence is replayed by tests.

| Title | Directory | Treatment | Entry |
|-------|-----------|-----------|-------|
| BBC BASIC Lab | [basic-lab/](basic-lab/) | authentic | `src/basic_lab.bbc` (14 lines) |
| Apple Panic | [apple-panic/](apple-panic/) | adapted (inspired by Space Panic) | `src/apple_panic.bbc` (314 lines) |
| Eamon | [eamon/](eamon/) | adapted (Applesoft BASIC research) | `src/eamon.bbc` |
| Knight Orc | [knight-orc/](knight-orc/) | adapted (inspired by the KAOS engine) | `src/knight_orc.bbc` (414 lines) |
| NetHack prototype (BASIC) | [nethack/](nethack/) | adapted, no C code imported | `src/nethack.bbc` |
| uConstruct | [uconstruct/](uconstruct/) | adapted (inspired by ACS, 1984) | `src/uconstruct.bbc` |
| Elite prototype (BASIC) | [elite/](elite/) | adapted, no 6502 source imported | `src/elite.bbc` |

## Enhanced fixture

| Title | Directory | Treatment | Entry |
|-------|-----------|-----------|-------|
| Tile Fixture | [tile-fixture/](tile-fixture/) | enhanced, pinned tile emulator (`ucode-tile-machine`, digest-pinned in `capsule.yaml`) | `src/level1.tiles` |

## Research records (not launchable)

Catalogued honestly as `research`; see each title's
`missingCapabilities` in `../library/catalogue.json` for exactly what
is missing before any launch claim.

| Title | Directory | Why it is research |
|-------|-----------|--------------------|
| Repton | [repton/](repton/) | 6502 source research record; no exact legacy edition selected, no compatibility evidence, research-only media policy |
| Elite (BBC Micro edition) | [elite/](elite/) | No media edition selected; `elite.ssd` not in the repository; media is user-supplied |
| NetHack (upstream) | [nethack/](nethack/) | Upstream build/container digest unpinned, capsule entry empty, no container lifecycle API |
| Amiga (spike) | [amiga/](amiga/) | Emulator/core spike: no core pinned, Kickstart and disk media user-supplied only — see [research.md](amiga/research.md) |
| BBC BASIC BOB Parade | [demos/](demos/) | BOB dot-lattice demo; parser-tested only, never engine-run, `BOB` lines are not native BBC BASIC — see [demos/README.md](demos/README.md) |

Note the split editions: `elite/` and `nethack/` each hold a verified
BASIC prototype *and* a research record for the authentic edition.
The prototype playing proves nothing about the original media.

## Program Structure

Classic adaptations follow the canonical layout (fixtures and research
spikes carry only what they honestly have):

```
programs/<name>/
├── program.yaml          # Manifest (required)
├── capsule.yaml          # Pinned capsule record, where one exists
├── src/                  # Source code (BBC BASIC, research notes, …)
├── assets/
│   ├── sprites/          # Character/sprite assets
│   └── sounds/           # WAV audio files
├── lens/                 # LENS extractor modules
├── skin/                 # SKIN theme definitions
├── control/              # Control command specifications
├── evidence/             # compatibility.json for verified capsules
└── test/                 # Integration tests
```

## Skills Required

| Skill | Used By | Status |
|-------|---------|--------|
| Source-Miner | Elite, Repton | Built (9 tests) |
| LENS-Craft | All classic adaptations | Built (8 tests) |
| Command-Scribe | All classic adaptations | Built (8 tests) |
| SKIN-Weaver | All classic adaptations | Built (8 tests) |
| Inspire-Engine | Knight Orc, Apple Panic, uConstruct | Built (6 tests) |
| uCode-Weaver | All classic adaptations | Built (5 tests) |

## Pipeline

All 6 skills are accessible through the GridSmith CLI or library API.
See `../docs/learning-pathway/05-skills-framework.md` for the tutorial,
and `../library/README.md` for the catalogue this page mirrors.
