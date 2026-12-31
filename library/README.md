# uCode Library

The inspectable library that ships with uCode: catalogue, teletext
page sets and reference material for Modes 1 (terminal), 7 (teletext)
and 9 (spatial). Content here is data, not runtime code — hosts render
it, Sonic distributes it, global-knowledge documents the craft.

## Contents

- `catalogue.json` — library catalogue: 13 titles, covering every
  directory in `programs/` (`bob-parade` catalogued as research
  pending native engine proof; see its `missingCapabilities`).
  Status semantics, record shape and the measured audit:
  [catalogue.md](catalogue.md).
- `devices/` — device reference: one entry per mode target
  (Mode 1 terminal, Mode 7 teletext, Mode 9 spatial) with geometry
  registers and authoring notes.
  Measured skins/controls register:
  `devices/skins-and-controls.md`.
- `teletext/` — teletext page sets with manifests; After Hours
  (p700–p705) is the reference example. Index, edition contract
  and the 40-column proof: `teletext/README.md`.

## Related

- Manual and modes: `docs/UCODE_MODES.md`, `docs/UCODE_RUNTIME_SPEC.md`
- Teletext architecture: `docs/TELETEXT_ARCHITECTURE.md`
- Software library capsules: `docs/SOFTWARE_LIBRARY_CAPSULE_SPEC.md`
- Craft and patterns live in global-knowledge `teletext/` and
  `tech/ucode-manual.md`; sync, never duplicate.

## Expansion queue

- Canonical home for the duplicated BASIC/spec docs (Fred's call):
  `docs/basic/` + `docs/specs/{udo,usx,usxd}/` mirror
  `runtimes/basic/docs/` — 30 files, byte-identical except three
  relative links spelled from each tree's depth. The runtime copies
  are the June 2026 originals; the `docs/` copies arrived in the
  July 2026 migration ("migrate ... basic, ucode specs ... from
  uCore and runtimes") and the originals were never retired.
  `docs/README.md` (the manual index) links the `docs/` copies;
  `docs/UCODE_RUNTIME_SPEC.md` names the runtime copies as part of
  the runtime package. Until one tree is retired, drift-guard rule
  R8 (mirror-parity) keeps the copies from silently diverging;
  retiring a tree means deleting it, repointing the index/spec
  links, and dropping R8's pair for it. The three lesson files
  duplicated between `docs/tutorials/` and `runtimes/basic/lessons/`
  (README, lesson_01, lesson_02 — the rest of `docs/tutorials/` has
  no runtime counterpart) are likewise R8-guarded as file pairs;
  `runtimes/basic/gameplay/uDOS Gameplay copy.md` duplicating
  `uDOS Gameplay.md` awaits Fred's delete/rename call.
- More teletext page sets with manifests and pinning tests; a
  classic 40-column edition only as a re-authored export passing
  the proof in `teletext/README.md` (a clip of a wide page loses
  58% of After Hours text cells). Authoring guide landed:
  `teletext/classic-edition.md`; the first classic edition
  (After Hours, 40x25, re-authored) landed 2026-12-24 in
  `teletext/after-hours-classic/`. Daybreak (p100-p103, native
  classic) landed 2026-12-25 in `teletext/daybreak/`. Night Mail
  (p200-p203, native classic) landed 2026-12-25 in
  `teletext/night-mail/`. Harbour Lights
  (p300-p303, native classic) landed 2026-12-25 in
  `teletext/harbour-lights/`. Orchard
  (p400-p403, native classic) landed 2026-12-25 in
  `teletext/orchard/`. Stargazer
  (p500-p503, native classic) landed 2026-12-25 in
  `teletext/stargazer/`. Workshop
  (p600-p603, native classic) landed 2026-12-25 in
  `teletext/workshop/`. Kitchen
  (p800-p803, native classic) landed 2026-12-25 in
  `teletext/kitchen/`. Library
  (p900-p903, native classic) landed 2026-12-25 in
  `teletext/library/`. Garden
  (p910-p913, native classic) landed 2026-12-25 in
  `teletext/garden/`. Weather
  (p920-p923, native classic) landed 2026-12-26 in
  `teletext/weather/`. River
  (p930-p933, native classic) landed 2026-12-26 in
  `teletext/river/`. Market
  (p940-p943, native classic) landed 2026-12-26 in
  `teletext/market/`. Station
  (p950-p953, native classic) landed 2026-12-26 in
  `teletext/station/`. Observatory
  (p960-p963, native classic) landed 2026-12-26 in
  `teletext/observatory/`. Bakery
  (p970-p973, native classic) landed 2026-12-26 in
  `teletext/bakery/`. Beacon
  (p980-p983, native classic) landed 2026-12-26 in
  `teletext/beacon/`. Ferry
  (p990-p993, native classic) landed 2026-12-26 in
  `teletext/ferry/`. Theatre
  (p110-p113, native classic) landed 2026-12-28 in
  `teletext/theatre/`, opening the decade bases in the 100s
  under Fred's 2026-12-28 allocation decision. Museum
  (p120-p123, native classic) landed 2026-12-28 in
  `teletext/museum/`. Aquarium
  (p130-p133, native classic) landed 2026-12-28 in
  `teletext/aquarium/`. Cinema
  (p140-p143, native classic) landed 2026-12-28 in
  `teletext/cinema/`. Circus
  (p150-p153, native classic) landed 2026-12-28 in
  `teletext/circus/`. Summit
  (p160-p163, native classic) landed 2026-12-28 in
  `teletext/summit/`. Forest
  (p170-p173, native classic) landed 2026-12-28 in
  `teletext/forest/`. Desert
  (p180-p183, native classic) landed 2026-12-28 in
  `teletext/desert/`. Island
  (p190-p193, native classic) landed 2026-12-28 in
  `teletext/island/`. Valley
  (p210-p213, native classic) landed 2026-12-29 in
  `teletext/valley/`. Canyon
  (p220-p223, native classic) landed 2026-12-29 in
  `teletext/canyon/`. Glacier
  (p230-p233, native classic) landed 2026-12-29 in
  `teletext/glacier/`. Volcano
  (p240-p243, native classic) landed 2026-12-29 in
  `teletext/volcano/`. Reef
  (p250-p253, native classic) landed 2026-12-29 in
  `teletext/reef/`. Wetland
  (p260-p263, native classic) landed 2026-12-29 in
  `teletext/wetland/`. Highland
  (p270-p273, native classic) landed 2026-12-29 in
  `teletext/highland/`. Savanna
  (p280-p283, native classic) landed 2026-12-29 in
  `teletext/savanna/`. Tundra
  (p290-p293, native classic) landed 2026-12-29 in
  `teletext/tundra/`. Estuary
  (p310-p313, native classic) landed 2026-12-29 in
  `teletext/estuary/`. Fjord
  (p320-p323, native classic) landed 2026-12-29 in
  `teletext/fjord/`. Lagoon
  (p330-p333, native classic) landed 2026-12-29 in
  `teletext/lagoon/`. Meadow
  (p340-p343, native classic) landed 2026-12-29 in
  `teletext/meadow/`. Steppe
  (p350-p353, native classic) landed 2026-12-29 in
  `teletext/steppe/`. Pampas
  (p360-p363, native classic) landed 2026-12-29 in
  `teletext/pampas/`. Prairie
  (p370-p373, native classic) landed 2026-12-29 in
  `teletext/prairie/`. Billabong
  (p380-p383, native classic) landed 2026-12-30 in
  `teletext/billabong/`. Saltpan
  (p390-p393, native classic) landed 2026-12-30 in
  `teletext/saltpan/`. Mangrove
  (p410-p413, native classic) landed 2026-12-30 in
  `teletext/mangrove/`. Waterfall
  (p420-p423, native classic) landed 2026-12-30 in
  `teletext/waterfall/`. Windmill
  (p430-p433, native classic) landed 2026-12-30 in
  `teletext/windmill/`. Castle
  (p440-p443, native classic) landed 2026-12-30 in
  `teletext/castle/`. Village
  (p450-p453, native classic) landed 2026-12-30 in
  `teletext/village/`. Farm
  (p460-p463, native classic) landed 2026-12-30 in
  `teletext/farm/`. Lighthouse
  (p470-p473, native classic) landed 2026-12-30 in
  `teletext/lighthouse/`. Apiary
  (p480-p483, native classic) landed 2026-12-30 in
  `teletext/apiary/`. Vineyard
  (p490-p493, native classic) landed 2026-12-30 in
  `teletext/vineyard/`. Canal
  (p510-p513, native classic) landed 2026-12-31 in
  `teletext/canal/`. Quarry
  (p520-p523, native classic) landed 2026-12-31 in
  `teletext/quarry/`. Mine
  (p530-p533, native classic) landed 2026-12-31 in
  `teletext/mine/`. Forge
  (p540-p543, native classic) landed 2026-12-31 in
  `teletext/forge/`. Pottery
  (p550-p553, native classic) landed 2026-12-31 in
  `teletext/pottery/`. Loom
  (p560-p563, native classic) landed 2026-12-31 in
  `teletext/loom/`. Bindery
  (p570-p573, native classic) landed 2026-12-31 in
  `teletext/bindery/` — register in
  `teletext/allocation.md`; 500s decades continue,
  next base p580.
