# uCode Programs — Classic Game Adaptations

7 classic programs adapted for the uCode platform (BBC BASIC for SDL 2.0 + AMOS Runtime add-on).

## Program Catalog

| Program | Approach | Effort | Est. Weeks | Status |
|---------|----------|--------|------------|--------|
| [Elite](elite/) | Rewrite (inspired by 1984 Elite; no 6502 source imported) | Medium | 3 | ✅ Verified capsule: original 443-line BBC BASIC prototype, [compatibility evidence](elite/evidence/compatibility.json) |
| [NetHack](nethack/) | Adapt C source → BBC BASIC | Medium | 3 | ✅ Verified capsule: original 290-line BBC BASIC prototype, no C code, [compatibility evidence](nethack/evidence/compatibility.json) |
| [Repton](repton/) | Research 6502 source (Repton 1 disassembly) | Small | 2 | ✅ [Research record](repton/src/source_research.md); skeletons not runnable |
| [Knight Orc](knight-orc/) | Rewrite (inspired by KAOS engine) | Large | 10 | ✅ Verified capsule, 414-line BBC BASIC, [compatibility evidence](knight-orc/evidence/compatibility.json) |
| [Apple Panic](apple-panic/) | Rewrite (inspired by Space Panic) | Small | 2 | ✅ GDD + 281-line skeleton |
| [uConstruct](uconstruct/) | Rewrite (inspired by ACS, 1984) | Large | 10 | ✅ Scaffold + 49-line skeleton |
| [Eamon](eamon/) | Adapt Applesoft BASIC source | Medium | 3 | ✅ Research + 63-line skeleton |

## Program Structure

Each program follows the canonical layout:

```
programs/<name>/
├── program.yaml          # Manifest (required)
├── src/                  # Source code (BBC BASIC, 6502 ASM, etc.)
├── assets/
│   ├── sprites/          # Character/sprite assets
│   └── sounds/           # WAV audio files
├── lens/                 # LENS extractor modules
├── skin/                 # SKIN theme definitions
├── control/              # Control command specifications
└── test/                 # Integration tests
```

## Build Order

1. **Repton** ✅ Research record complete; skeletons not runnable
2. **Apple Panic** ✅ BBC BASIC skeleton with digging/trapping
3. **Eamon** ✅ Research done, BBC BASIC skeleton generated
4. **Elite** ✅ Verified capsule: runnable 443-line BBC BASIC prototype (station menu, commodity table, one NPC class, combat, jump) with recorded evidence
5. **NetHack** ✅ Verified capsule: runnable 290-line BBC BASIC prototype with recorded evidence
6. **uConstruct** ✅ Scaffold done, BBC BASIC skeleton generated
7. **Knight Orc** ✅ Verified capsule with recorded compatibility evidence and a runnable 414-line BBC BASIC program

All 7 programs have BBC BASIC sources. Three of them are verified capsules — NetHack,
Knight Orc and Elite: their listings play on the pinned console, they carry
`evidence/compatibility.json` with a matching `entrySha256`, and their evidence is
replayed by a test. The rest are skeletons and research records.

## Skills Required

| Skill | Used By | Status |
|-------|---------|--------|
| Source-Miner | Elite, Repton | Built (9 tests) |
| LENS-Craft | All 7 | Built (8 tests) |
| Command-Scribe | All 7 | Built (8 tests) |
| SKIN-Weaver | All 7 | Built (8 tests) |
| Inspire-Engine | Knight Orc, Apple Panic, uConstruct | Built (6 tests) |
| uCode-Weaver | All 7 | Built (5 tests) |

## Pipeline

All 6 skills are accessible through the GridSmith CLI or library API. See `docs/learning-pathway/05-skills-framework.md` for tutorial.
