# Library catalogue

`catalogue.json` (format `ucode-library/1`) is the source of truth for
what the uCode library holds and what may be claimed about each title.
[programs/README.md](../programs/README.md) mirrors it for readers; it
does not invent its own statuses. Craft and history live in
global-knowledge — sync, never duplicate.

## Status semantics

| Status | Meaning | Launch claim |
| --- | --- | --- |
| `verified` | Entry runs on its declared runtime and `evidence/compatibility.json` is recorded | Launchable |
| `enhanced` | Pinned non-BASIC fixture (currently the tile emulator) with evidence recorded | Launchable as a fixture |
| `research` | A record, not a promise: `missingCapabilities` names exactly what blocks a launch claim | Not launchable |

A split edition is two titles, not one: `elite/` and `nethack/` each
hold a verified BASIC prototype *and* a research record for the
authentic edition. The prototype playing proves nothing about the
original media.

## Record shape

Every title carries: `id`, `title`, `summary`, `year`, `platform`,
`status`, `edition`, `missingCapabilities`, `nextOwner`, `treatment`
(`authentic` / `adapted` / `enhanced`), `runtime`, `entry`, `learning`,
`mediaPolicy` (`catalogue-owned` / `user-supplied` / `research-only`),
`lens` (coverage, plus a connector path where one exists), `skins` and
`controls`. Optional: `evidence` (present exactly when compatibility
evidence is recorded), `media` and `capsule` (pinned-media records).

Rules that keep the catalogue honest:

- `missingCapabilities` is empty only when nothing blocks the status
  claim. A research title lists every blocker, not the first one.
- Every path a record names (`entry`, `evidence`, `learning`, skin and
  lens-connector paths) exists in the repo — with one declared
  exception: a research record may name media that is absent *because*
  it is user-supplied, and then a `missingCapabilities` entry must say
  so in words (today: `programs/elite/elite.ssd`).
- `mediaPolicy: user-supplied` or `research-only` means no edition can
  be launched from the catalogue, whatever else is present.
- Promoting a title means recording evidence and emptying
  `missingCapabilities` in the same change — never one without the
  other.

## Measured audit (2026-12-28)

Re-measured 2026-12-28 against `catalogue.json` at uCode
`11fa99a`: every count below is unchanged since the 2026-12-24
audit. The catalogue has not grown or promoted a title in that
window; what follows adds the record-shape measurements the first
audit did not take.

13 titles across 11 program directories (`demos/` holds bob-parade;
`elite/` and `nethack/` hold two titles each), years 1980–2026.

- Status: 7 `verified`, 1 `enhanced` (tile-fixture), 5 `research`
  (nethack-upstream, repton, elite, amiga, bob-parade).
- Runtimes: 9 `bbc-console`, 1 each `container`, `bbc-emulator`,
  `pinned-tile-emulator`, `amiga-emulator`.
- All 7 verified titles have an `evidence` path that exists; the 5
  research titles have no `evidence` field at all. tile-fixture
  (enhanced) also carries evidence — 8 evidence records in total.
- Research blockers: 19 `missingCapabilities` entries across the 5
  research titles (5 nethack-upstream, 5 amiga, 4 elite, 3 repton,
  2 bob-parade). Recurring blockers: compatibility evidence not
  recorded (all 5), unpinned emulator/container/media edition
  (nethack-upstream, elite, amiga), user-supplied media (elite,
  amiga).
- Path check: every named path exists except the one declared-absent
  `programs/elite/elite.ssd` above.
- Treatments: 7 adapted, 4 authentic, 2 enhanced. Media policies:
  10 catalogue-owned, 2 user-supplied, 1 research-only. Lens
  coverage: 8 state-observed, 2 input-aware, 2 world-extracted,
  1 framebuffer-only.

### Record shape, measured

- `entry` is empty on exactly 2 titles, both `research` with no
  launchable media to point at: `nethack-upstream` and `amiga`.
  Every other title names an entry path, and every named entry
  exists except the declared-absent `programs/elite/elite.ssd`.
  An empty `entry` is therefore a research-only state, never a
  verified one.
- `learning` is a list, not a single path: 6 declarations across
  6 titles naming 5 distinct files (`port_research.md` is shared
  by both NetHack titles), and an empty list on the other 7.
  All 5 named learning files exist.
- `media` is present on 4 titles (the 3 user-supplied/research
  media records plus tile-fixture); `capsule` on exactly 1,
  tile-fixture. A `media` record alone is not a launch claim —
  the research titles carrying one still list it as a blocker.
- `nextOwner` names Fred Porter / uCode maintainer on all 13
  titles (the NetHack upstream record spells out its container
  pinning task). No title is ownerless, and none is delegated.
- `edition` splits by status: the 8 launchable titles carry a
  plain version (`1.0` on 4, `1.0.0` on 4 — the spelling is not
  normalised), while all 5 research titles carry a descriptive
  edition string that states in words what is not yet pinned
  (exact build, media edition, core/Kickstart, engine run).
  A descriptive edition is itself a not-launchable signal.
- Platforms: 8 `uCode / BBC BASIC`, and 1 each upstream NetHack
  container, BBC Micro, BBC Micro research, pinned tile
  emulator and Amiga research spike.
- Skins/controls declarations total 29 skins and 35 controls
  across the 13 titles (every title declares at least 1 skin
  and 1 control; tile-fixture declares the most controls, 4).
  The per-id register is
  [devices/skins-and-controls.md](devices/skins-and-controls.md).

### Evidence shape, measured

The 8 `evidence/compatibility.json` records share a common core
— `format`, `titleId`, `edition`, `engine`, `entrySha256`,
`input`, `smoke`, `knownLimitations`, `licence`,
`redistribution` — but are not one schema:

- 6 records (apple-panic, eamon, knight-orc,
  nethack-basic-prototype, uconstruct, elite-basic-prototype)
  carry exactly those 10 keys plus `lens` and `provenance`.
- basic-lab carries only the 10 core keys: no `lens`, no
  `provenance`. It is the thinnest evidence record in the
  catalogue despite being `verified`.
- tile-fixture carries 15 keys, adding `emulatorSha256`,
  `lifecycle`, `media` and `skins` to the 12-key shape —
  the pinned-fixture record is the fullest, as its `enhanced`
  claim rests on the pin.

Promoting a title should therefore record evidence in at least
the 12-key shape; basic-lab's missing `lens`/`provenance` is a
backfill candidate, not a reason to demote it.

### Mirror check, measured

[programs/README.md](../programs/README.md) (83 lines) names
all 13 titles, but not by catalogue `id`: the split editions
(`nethack-basic-prototype`, `nethack-upstream`,
`elite-basic-prototype`) appear under their shared title, and
bob-parade appears under the short title "BBC BASIC BOB
Parade" rather than its full catalogue title. A reader
searching the mirror for a catalogue id will miss 4 of 13
titles; search by title instead.

Re-run the audit before quoting these numbers: count statuses and
runtimes, check every named path exists, and confirm verified titles
still carry evidence. If the counts move, update this section in the
same commit as the catalogue change that moved them.

## Adding a title

1. Land the program directory first (`programs/<name>/`, layout in
   [programs/README.md](../programs/README.md)).
2. Add the record at `research` unless evidence is already recorded;
   list every blocker in `missingCapabilities`.
3. Mirror the title in `programs/README.md` under its status heading.
4. Re-run the path/status audit above and update the measured section.
