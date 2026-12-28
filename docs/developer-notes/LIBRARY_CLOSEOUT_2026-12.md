# Software Library Closeout — December 2026

**Status:** Closeout record for the uCode 1 Library review  
**Date:** 2026-12-09  
**Card:** uCode `5dd99` (uCode 1 Completion Long-Running Sprint), Library item only  
**Contract:** [SOFTWARE_LIBRARY_CAPSULE_SPEC.md](../SOFTWARE_LIBRARY_CAPSULE_SPEC.md) §Closeout fields

This record answers the review in
[UCODE_UNIFIED_SURFACE_SPRINTS.md](../UCODE_UNIFIED_SURFACE_SPRINTS.md) §*Library
closeout and offline deployment demonstration* for the part uCode owns: the
six facts per title — exact edition, launch adapter, media source, compatibility
evidence, missing capabilities, and next owner — held in
`library/catalogue.json`, plus what is deliberately not proven.

Nothing below is asserted that a probe did not show. The states were taken on
2026-12-09 with `catalogue_titles()`, `probe_capsule()` and `verify_capsule()`
from `ucode_runtime/software_library.py`; the single launch predicate decides
them, so the list, the probe and the launch plan cannot disagree.

## Titles

The exact `missingCapabilities` statements and the `edition` string live in
`library/catalogue.json`; this table records their outcome and count.

| Title (`id`) | Exact edition | Launch adapter | Media source | Compatibility evidence | Missing capabilities | Next owner | Page |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `basic-lab` | `1.0.0` | `bbc-console` | `catalogue-owned` | recorded, verified (`programs/basic-lab/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–609 |
| `nethack-basic-prototype` | `1.0.0` | `bbc-console` | `catalogue-owned` | recorded, verified (`programs/nethack/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–609 |
| `apple-panic` | `1.0` | `bbc-console` | `catalogue-owned` | recorded, verified (`programs/apple-panic/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–609 |
| `eamon` | `1.0` | `bbc-console` | `catalogue-owned` | recorded, verified (`programs/eamon/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–609 |
| `knight-orc` | `1.0` | `bbc-console` | `catalogue-owned` | recorded, verified (`programs/knight-orc/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–609 |
| `uconstruct` | `1.0` | `bbc-console` | `catalogue-owned` | recorded, verified (`programs/uconstruct/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–609 |
| `repton` | `1.0` (adaptation; no legacy edition selected) | `bbc-console` | `research-only` | **not recorded** | 3 — evidence, exact legacy edition, no distribution path | Fred Porter / uCode maintainer | 601–609 |
| `elite-basic-prototype` | `1.0.0` | `bbc-console` | `catalogue-owned` | recorded, verified (`programs/elite/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–609 |
| `elite` | `1.0` (adaptation; no media edition selected) | `bbc-emulator` | `user-supplied` | **not recorded** | 4 — evidence, exact media edition, absent `elite.ssd`, user-supplied media | Fred Porter / uCode maintainer | 601–609 |
| `nethack-upstream` | `3.6.x` console build; build and image digest **not pinned** | `container` | `catalogue-owned` | **not recorded** | 5 — digest, empty entry, evidence, no container lifecycle API, save across recreate | Fred Porter (uCore card `ac963`) | 601–609 |
| `amiga` | Amiga emulator/core spike; no core, Kickstart revision, or media edition selected | `amiga-emulator` | `user-supplied` | **not recorded** | 5 — unpinned core, unselected/unfingerprinted Kickstart, evidence, blocked input/video/audio probes, user-supplied media | Fred Porter / uCode maintainer | 601–609 |
| `tile-fixture` | `1.0.0` | `pinned-tile-emulator` | `catalogue-owned` (CC0-1.0) | recorded, verified (`programs/tile-fixture/evidence/compatibility.json`) | none | Fred Porter / uCode maintainer | 601–616 |

Eight titles launch from the Library today: `basic-lab`,
`nethack-basic-prototype`, `knight-orc`, `elite-basic-prototype`,
`apple-panic`, `eamon`, `uconstruct` and `tile-fixture`. The first seven are
BBC BASIC capsules with a matching `entrySha256`; `tile-fixture` is the
Sprint 8 pinned tile-emulator capsule, verified against its media, engine
and LENS fingerprints. Every other title reports its
block reason rather than a launch: `elite` and `amiga` "User-supplied media
required", and `nethack-upstream` and `repton` "Edition is not marked
launchable" (seven verified, one enhanced, four research; no configured
titles remain).
`nethack-upstream` also has an empty entry and a runtime (`container`) the
Library cannot start, and `elite` declares `programs/elite/elite.ssd`, which is
not in the repository; only `programs/elite/src/elite.bbc` exists.

### P600, P610 and P601–615

`packages/gridcore/src/teletext/page-provider.ts` renders the software index on
**P600** and, when the snapshot holds more than six titles, a second index
page on **P610**. Title pages follow snapshot order: titles 1-6 on
**P601-606**, titles 7+ on **P611+** (the 11-title catalogue reaches P615).
The mapping is assigned by snapshot order, not pinned per title, and no
pages are published yet. Publishing them is deferred (see below). The
index also carries per-status counts and a filter note (status shown per
title; launchable titles first in snapshot order).

### NetHack: two identities, not one

`nethack-basic-prototype` is an original BBC BASIC dungeon written for uCode
(20×15 integer grid, `state-observed` LENS, no upstream code, no save or
resume); `nethack-upstream` is the containerised game with the Amiga-inspired
tiles. They are separate catalogue records with separate evidence, and the
prototype's evidence states this in `provenance`. The review's "current record
points to a BASIC prototype" is closed by that separation, not by promoting the
prototype.

### Elite: two identities, not one

`elite-basic-prototype` is an original BBC BASIC space-trading prototype written
for uCode — station menu, synthetic commodity table, one NPC class, combat, jump
and one printed `state-observed` LENS line per turn. It contains no 6502 code.
`elite` remains the research record for the commercial BBC Micro editions and
still requires user-supplied media, so it cannot launch. The prototype's
`provenance.note` records that the disc and cassette repositories are cited as
research pointers only, which is why promoting the prototype did not touch that
record.

### Adventure Construction Set and uConstruct

Adventure Construction Set has **no catalogue record**. Its research lives in
`runtimes/basic/core_py/bbc/acs/acs_emulator.py` and the `bbc/lens/acs_memory_map*`
connectors — code to read, not a title that can be launched. `uconstruct` is the
uCode-authored builder inspired by it (`1.0`, `configured`, `catalogue-owned`,
`world-extracted`), and its verification gate did not pass: it has no
compatibility evidence, so it is not demonstrated. Adding a
launchable-looking ACS record with no entry file is the failure mode the spec
forbids, so the separation is recorded here instead of a new record.

## Not proven in this round

| Item | Why it cannot close here | Owner |
| --- | --- | --- |
| Pinned upstream NetHack build and container image digest | No digest is registered; the catalogue records the gap rather than inventing one | uCore card `ac963` |
| Sprint 9 `amiga` production scheduling | No emulator/core is pinned, no Kickstart or media is fingerprinted, and input/video/audio probes are blocked; Sprint 9 publishes the spike blockers in `programs/amiga/research.md`, not production results | uCode media work |
| Depot-routed offline container load, SHA-256 verification, image removal and receipt path | uCore exposes no container lifecycle API, so the Library cannot probe a container edition | uCore card `ac963` |
| A save that survives a container recreate | Depends on the container lifecycle above; the BASIC prototype has no save at all | uCore card `ac963` |
| Credits and notices rendered in Library edition details | The catalogue now carries edition, media policy and licence notice; the edition-details panel has no credits field | uCore card `ac963` |
| Published P600 index and P601–609 title pages | The provider reserves the pages; the demo pages are neither authored nor published | Next uCode round |
| `elite` and `repton` rated above `research` | No exact media edition and no fingerprint exist, so a higher rating would be a claim without evidence | uCode media work |
| Adventure Construction Set catalogue record | Research code only; an entry-less launchable record is forbidden by the spec | Recorded here, no record created |

## Round handoff outcome

The uEngineering round asked for three things: verify `5dd99` is Done with its
Library closeout recorded, start uCore card `ac963`, and record the handoff.
The first two failed their gates, so the handoff is **held**.

| Gate | Verdict | Evidence |
| --- | --- | --- |
| `5dd99` Done and Library closeout recorded | **Failed** | Card is `in_progress` on the `ucode` board (revision 5); no `archived_cards` row and no `review_evidence` row for that board; its last checkpoint is 2 December and says the sprint remains In Progress. No closeout record existed before this document. |
| Start `ac963` | **Failed** | Card is `backlog` on the `ucore` board (revision 98); its brief says "Begin only after uCode card 5dd99 has finished its Library closeout and moved to Done"; an operator receipt parks it for that reason; and uCore's checkout is held by active round `36b1af39…` for card `202a4`. |

Two mechanism corrections belong to the record. `kanban task start --task-id …`
targets the retired Cline Kanban runtime and its separate store, so it would
resurrect a dead second board; the live mechanism is the uEngineering board and
`engineering.py round start`. And a round cannot run "in its own worktree": the
checkout requires exactly one worktree on `main` at `origin/main`, and the
workspace contract forbids worktrees, so `ac963` will run in the primary
checkout.

What this round landed: the three missing closeout facts per title with a guard
that fails when a record loses one, the six-fact mapping in the spec, and this
record. What it did not do: move `5dd99`, start `ac963`, or claim any gate that
has not been run. `5dd99` remains In Progress and `ac963` remains in Backlog.

## Addendum — 2026-12-24 late shift

`bob-parade` (`programs/demos/bob_parade.bas`) was the only program
directory with no catalogue record; it is now catalogued as `research`,
not launchable. Its `program.yaml` called it `verified`, but its own
evidence note says that rests on the Python parser test
(`tests/test_bob_blitter.py`): the `BOB` lines are not native BBC BASIC
statements and were never engine-run, so no compatibility evidence
exists and the catalogue records that gap instead of promoting it.
Native proof remains the skip-gated sprite-smoke fixture pending
Depot D2. The catalogue now holds 13 titles covering every
`programs/` directory; the eight launchable titles above are
unchanged, and snapshot-order paging puts the 13th title on P617.
