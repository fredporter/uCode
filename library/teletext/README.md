# Teletext page sets

Authored teletext editions that ship with uCode. A page set is data,
not code: the engine exports it, GridCore projects it into the
Reader, and global-knowledge `teletext/` documents the craft
(fastext, mosaics, page numbering) — sync, never duplicate.
Device geometry lives in
[../devices/mode7-teletext.md](../devices/mode7-teletext.md);
architecture in
[../../docs/TELETEXT_ARCHITECTURE.md](../../docs/TELETEXT_ARCHITECTURE.md).

## Sets

| Set | Pages | Geometry | Manifest |
| --- | --- | --- | --- |
| After Hours | p700 INDEX, p701 FREE FLIGHT, p702 WRONG DOOR, p703 NIGHT SHIFT, p704 INSERT COIN, p705 HIGH SCORES | 80x24 (`wide` profile), mosaic 2x3 | [after-hours/manifest.json](after-hours/manifest.json) |
| After Hours classic | same six pages, re-authored | 40x25 (`classic` profile), mosaic 2x3 | [after-hours-classic/manifest.json](after-hours-classic/manifest.json) |
| Daybreak | p100 INDEX, p101 FIRST LIGHT, p102 TIDE TABLE, p103 MARKET DAY | 40x25 (`classic` profile, native), mosaic 2x3 | [daybreak/manifest.json](daybreak/manifest.json) |
| Theatre | p110 INDEX, p111 CURTAIN, p112 INTERVAL, p113 ENCORE | 40x25 (`classic` profile, native), mosaic 2x3 | [theatre/manifest.json](theatre/manifest.json) |
| Museum | p120 INDEX, p121 GALLERY, p122 ARCHIVE, p123 POSTCARDS | 40x25 (`classic` profile, native), mosaic 2x3 | [museum/manifest.json](museum/manifest.json) |
| Aquarium | p130 INDEX, p131 TANKS, p132 TUNNEL, p133 FEEDING | 40x25 (`classic` profile, native), mosaic 2x3 | [aquarium/manifest.json](aquarium/manifest.json) |
| Cinema | p140 INDEX, p141 MARQUEE, p142 MATINEE, p143 CREDITS | 40x25 (`classic` profile, native), mosaic 2x3 | [cinema/manifest.json](cinema/manifest.json) |
| Circus | p150 INDEX, p151 BIG TOP, p152 TIGHTROPE, p153 FINALE | 40x25 (`classic` profile, native), mosaic 2x3 | [circus/manifest.json](circus/manifest.json) |
| Summit | p160 INDEX, p161 BASECAMP, p162 RIDGE, p163 DESCENT | 40x25 (`classic` profile, native), mosaic 2x3 | [summit/manifest.json](summit/manifest.json) |
| Forest | p170 INDEX, p171 CANOPY, p172 FLOOR, p173 CLEARING | 40x25 (`classic` profile, native), mosaic 2x3 | [forest/manifest.json](forest/manifest.json) |
| Desert | p180 INDEX, p181 DUNE, p182 OASIS, p183 NIGHT | 40x25 (`classic` profile, native), mosaic 2x3 | [desert/manifest.json](desert/manifest.json) |
| Island | p190 INDEX, p191 SHORE, p192 LAGOON, p193 REEF | 40x25 (`classic` profile, native), mosaic 2x3 | [island/manifest.json](island/manifest.json) |
| Valley | p210 INDEX, p211 STREAM, p212 MEADOW, p213 VILLAGE | 40x25 (`classic` profile, native), mosaic 2x3 | [valley/manifest.json](valley/manifest.json) |
| Canyon | p220 INDEX, p221 RIM, p222 FLOOR, p223 ECHO | 40x25 (`classic` profile, native), mosaic 2x3 | [canyon/manifest.json](canyon/manifest.json) |
| Glacier | p230 INDEX, p231 ICEFIELD, p232 CREVASSE, p233 MELTWATER | 40x25 (`classic` profile, native), mosaic 2x3 | [glacier/manifest.json](glacier/manifest.json) |
| Volcano | p240 INDEX, p241 CRATER, p242 LAVA, p243 ASHFALL | 40x25 (`classic` profile, native), mosaic 2x3 | [volcano/manifest.json](volcano/manifest.json) |
| Reef | p250 INDEX, p251 CORAL, p252 LAGOON, p253 BREAKER | 40x25 (`classic` profile, native), mosaic 2x3 | [reef/manifest.json](reef/manifest.json) |
| Wetland | p260 INDEX, p261 MARSH, p262 REEDS, p263 EGRET | 40x25 (`classic` profile, native), mosaic 2x3 | [wetland/manifest.json](wetland/manifest.json) |
| Highland | p270 INDEX, p271 HEATHER, p272 BROCH, p273 STONE | 40x25 (`classic` profile, native), mosaic 2x3 | [highland/manifest.json](highland/manifest.json) |
| Savanna | p280 INDEX, p281 ACACIA, p282 WATERHOLE, p283 DUST | 40x25 (`classic` profile, native), mosaic 2x3 | [savanna/manifest.json](savanna/manifest.json) |
| Tundra | p290 INDEX, p291 MOSS, p292 PERMAFROST, p293 AURORA | 40x25 (`classic` profile, native), mosaic 2x3 | [tundra/manifest.json](tundra/manifest.json) |
| Estuary | p310 INDEX, p311 MUDFLAT, p312 CHANNEL, p313 EGRET | 40x25 (`classic` profile, native), mosaic 2x3 | [estuary/manifest.json](estuary/manifest.json) |
| Fjord | p320 INDEX, p321 CLIFF, p322 FALLS, p323 FERRY | 40x25 (`classic` profile, native), mosaic 2x3 | [fjord/manifest.json](fjord/manifest.json) |
| Lagoon | p330 INDEX, p331 REEF, p332 SHALLOWS, p333 CHANNEL | 40x25 (`classic` profile, native), mosaic 2x3 | [lagoon/manifest.json](lagoon/manifest.json) |
| Meadow | p340 INDEX, p341 BLOOM, p342 BEES, p343 HARVEST | 40x25 (`classic` profile, native), mosaic 2x3 | [meadow/manifest.json](meadow/manifest.json) |
| Steppe | p350 INDEX, p351 GRASS, p352 HERDS, p353 WIND | 40x25 (`classic` profile, native), mosaic 2x3 | [steppe/manifest.json](steppe/manifest.json) |
| Pampas | p360 INDEX, p361 PLAINS, p362 CATTLE, p363 STORMS | 40x25 (`classic` profile, native), mosaic 2x3 | [pampas/manifest.json](pampas/manifest.json) |
| Prairie | p370 INDEX, p371 TALLGRASS, p372 BISON, p373 FIRE | 40x25 (`classic` profile, native), mosaic 2x3 | [prairie/manifest.json](prairie/manifest.json) |
| Billabong | p380 INDEX, p381 LILIES, p382 HERON, p383 DRYING | 40x25 (`classic` profile, native), mosaic 2x3 | [billabong/manifest.json](billabong/manifest.json) |
| Saltpan | p390 INDEX, p391 CRUST, p392 MIRAGE, p393 RAIN | 40x25 (`classic` profile, native), mosaic 2x3 | [saltpan/manifest.json](saltpan/manifest.json) |
| Mangrove | p410 INDEX, p411 ROOTS, p412 CRABS, p413 TIDE | 40x25 (`classic` profile, native), mosaic 2x3 | [mangrove/manifest.json](mangrove/manifest.json) |
| Waterfall | p420 INDEX, p421 FALLS, p422 POOL, p423 MIST | 40x25 (`classic` profile, native), mosaic 2x3 | [waterfall/manifest.json](waterfall/manifest.json) |
| Windmill | p430 INDEX, p431 SAILS, p432 MILLER, p433 WIND | 40x25 (`classic` profile, native), mosaic 2x3 | [windmill/manifest.json](windmill/manifest.json) |
| Castle | p440 INDEX, p441 TOWERS, p442 GATE, p443 MOAT | 40x25 (`classic` profile, native), mosaic 2x3 | [castle/manifest.json](castle/manifest.json) |
| Village | p450 INDEX, p451 GREEN, p452 SHOP, p453 WELL | 40x25 (`classic` profile, native), mosaic 2x3 | [village/manifest.json](village/manifest.json) |
| Farm | p460 INDEX, p461 PADDOCK, p462 BARN, p463 HARVEST | 40x25 (`classic` profile, native), mosaic 2x3 | [farm/manifest.json](farm/manifest.json) |
| Lighthouse | p470 INDEX, p471 LAMP, p472 ROCKS, p473 KEEPER | 40x25 (`classic` profile, native), mosaic 2x3 | [lighthouse/manifest.json](lighthouse/manifest.json) |
| Apiary | p480 INDEX, p481 HIVES, p482 BEES, p483 HONEY | 40x25 (`classic` profile, native), mosaic 2x3 | [apiary/manifest.json](apiary/manifest.json) |
| Vineyard | p490 INDEX, p491 VINES, p492 GRAPES, p493 HARVEST | 40x25 (`classic` profile, native), mosaic 2x3 | [vineyard/manifest.json](vineyard/manifest.json) |
| Canal | p510 INDEX, p511 LOCKS, p512 BOATS, p513 TOWPATH | 40x25 (`classic` profile, native), mosaic 2x3 | [canal/manifest.json](canal/manifest.json) |
| Quarry | p520 INDEX, p521 STONE, p522 BENCHES, p523 HAULAGE | 40x25 (`classic` profile, native), mosaic 2x3 | [quarry/manifest.json](quarry/manifest.json) |
| Mine | p530 INDEX, p531 SHAFT, p532 SEAMS, p533 SAFETY | 40x25 (`classic` profile, native), mosaic 2x3 | [mine/manifest.json](mine/manifest.json) |
| Forge | p540 INDEX, p541 FIRE, p542 ANVIL, p543 TEMPER | 40x25 (`classic` profile, native), mosaic 2x3 | [forge/manifest.json](forge/manifest.json) |
| Pottery | p550 INDEX, p551 CLAY, p552 WHEEL, p553 GLAZE | 40x25 (`classic` profile, native), mosaic 2x3 | [pottery/manifest.json](pottery/manifest.json) |
| Loom | p560 INDEX, p561 WARP, p562 WEFT, p563 CLOTH | 40x25 (`classic` profile, native), mosaic 2x3 | [loom/manifest.json](loom/manifest.json) |
| Bindery | p570 INDEX, p571 FOLD, p572 SEW, p573 COVER | 40x25 (`classic` profile, native), mosaic 2x3 | [bindery/manifest.json](bindery/manifest.json) |
| Night Mail | p200 INDEX, p201 SIGNAL BOX, p202 NIGHT MAIL, p203 LAST TRAIN | 40x25 (`classic` profile, native), mosaic 2x3 | [night-mail/manifest.json](night-mail/manifest.json) |
| Harbour Lights | p300 INDEX, p301 LIGHTHOUSE, p302 FERRY, p303 LOW TIDE | 40x25 (`classic` profile, native), mosaic 2x3 | [harbour-lights/manifest.json](harbour-lights/manifest.json) |
| Orchard | p400 INDEX, p401 BLOSSOM, p402 BEEHIVE, p403 HARVEST | 40x25 (`classic` profile, native), mosaic 2x3 | [orchard/manifest.json](orchard/manifest.json) |
| Stargazer | p500 INDEX, p501 TELESCOPE, p502 STAR MAP, p503 METEORS | 40x25 (`classic` profile, native), mosaic 2x3 | [stargazer/manifest.json](stargazer/manifest.json) |
| Workshop | p600 INDEX, p601 WORKBENCH, p602 TOOL WALL, p603 SHARPENING | 40x25 (`classic` profile, native), mosaic 2x3 | [workshop/manifest.json](workshop/manifest.json) |
| Kitchen | p800 INDEX, p801 STOVE, p802 PANTRY, p803 PRESERVES | 40x25 (`classic` profile, native), mosaic 2x3 | [kitchen/manifest.json](kitchen/manifest.json) |
| Library | p900 INDEX, p901 READING ROOM, p902 STACKS, p903 BINDERY | 40x25 (`classic` profile, native), mosaic 2x3 | [library/manifest.json](library/manifest.json) |
| Garden | p910 INDEX, p911 SEED BEDS, p912 WATERING, p913 COMPOST | 40x25 (`classic` profile, native), mosaic 2x3 | [garden/manifest.json](garden/manifest.json) |
| Weather | p920 INDEX, p921 BAROMETER, p922 RAIN GAUGE, p923 FORECAST | 40x25 (`classic` profile, native), mosaic 2x3 | [weather/manifest.json](weather/manifest.json) |
| River | p930 INDEX, p931 SOURCE, p932 CROSSING, p933 MOUTH | 40x25 (`classic` profile, native), mosaic 2x3 | [river/manifest.json](river/manifest.json) |
| Market | p940 INDEX, p941 STALLS, p942 PRICES, p943 CLOSE | 40x25 (`classic` profile, native), mosaic 2x3 | [market/manifest.json](market/manifest.json) |
| Station | p950 INDEX, p951 PLATFORM, p952 DEPARTURES, p953 LAST TRAIN | 40x25 (`classic` profile, native), mosaic 2x3 | [station/manifest.json](station/manifest.json) |
| Observatory | p960 INDEX, p961 DOME, p962 MERIDIAN, p963 NIGHT LOG | 40x25 (`classic` profile, native), mosaic 2x3 | [observatory/manifest.json](observatory/manifest.json) |
| Bakery | p970 INDEX, p971 OVEN, p972 DOUGH, p973 FIRST LOAF | 40x25 (`classic` profile, native), mosaic 2x3 | [bakery/manifest.json](bakery/manifest.json) |
| Beacon | p980 INDEX, p981 LAMP, p982 ROCKS, p983 DAWN | 40x25 (`classic` profile, native), mosaic 2x3 | [beacon/manifest.json](beacon/manifest.json) |
| Ferry | p990 INDEX, p991 CROSSING, p992 WHARF, p993 LAST FERRY | 40x25 (`classic` profile, native), mosaic 2x3 | [ferry/manifest.json](ferry/manifest.json) |

After Hours is the reference example for page authoring. Its pages
were authored at 300-305 and exported renumbered to a 700 page
base; the manifest records both numbers per page.

## Edition contract (`ucode.teletext.edition/1`)

- One directory per set, one `pNNN.json` per page, one
  `manifest.json`. The manifest names the schema, collection,
  task, runner, exporting engine repository + revision,
  `exported_at`, `page_base`, `columns`/`rows`, and per page:
  `page`, `authored_page`, `file`, `sha256`, `bytes`,
  `fixture_sha256`, and `renumbered_text` (how many page numbers
  the export rewrote inside the artwork).
- Each page file carries `version`, `task`, `runner`, `page`,
  `columns`, `rows`, `mosaic {columns, rows}` and `layers`.
  Layers compose in order, later layer wins; After Hours uses
  `header`, `scene`, `subject`. A placed cell is
  `{x, y, cell: {char, fg, bg, mosaic}}`.
- An art page carries its own masthead, so the provider serves it
  with `ownHeader: true, chrome: false` and all 24 rows belong to
  the page. Masthead slots (one-based columns): selector 1
  (width 4), service 6, page 22 (width 5), title 27 (width 24),
  status 51, clock 65 (right-aligned through 80).
  The index page links fastext to the first four other pages
  (red/green/yellow/cyan — classic teletext has exactly four
  FASTEXT keys, so a larger set's remaining pages are reached
  from the index body listing and by page entry); each page
  links back to the index.
- The typed shape is `AfterHoursManifest` / `AfterHoursEdition`
  in `packages/gridcore/src/teletext/after-hours.ts`, and
  `packages/gridcore/test/after-hours.test.ts` pins the shipped
  set (schema, geometry, layers, renumbering, fastext). A new set
  gets the same treatment: manifest first, test pinning it.
- The masthead slot table lives in
  [`mode9/docs/AFTER_HOURS_TELETEXT.md`](../../mode9/docs/AFTER_HOURS_TELETEXT.md)
  (selector 01-05, service 06-21, page 22-26, title 27-50,
  status 51-64, clock 65-80); the code constants name the four
  slots the provider reads or rewrites. Classic 40-column sets
  use their own slots (selector 1 width 4, service 6, page 18
  width 3, title 22 to the right edge, status row 2 column 1,
  clock row 2 column 29); the provider reads geometry from the
  edition, so classic pages serve at 40 columns with their own
  title/clock and astral mosaic sextants compose whole
  (pinned by `packages/gridcore/test/classic-provider.test.ts`,
  which since 2026-12-29 covers all 62 shipped sets / 252 pages
  for compose width, lone surrogates and the fastext cap, not a
  four-set sample).

## The 40-column proof

Three geometry registers exist and must not be mixed (single
source: `packages/gridcore/src/teletext/page.ts`): `reading`
74x25 (default), `wide` 80x25 (After Hours art geometry; exported
pages are 80x24), `classic` 40x25 (authentic MODE 7, compatibility
view, never the default).

A 40-column proof is therefore **not** a clip of a wide page.
Measured on After Hours (text cells only, mosaics excluded;
recomputed 2026-12-24, manifest sha256/bytes verified for all six
pages):

| Page | Text cells | At x >= 40 | Lost to a 40-col clip |
| --- | ---: | ---: | ---: |
| p700 INDEX | 128 | 106 | 83% |
| p701 FREE FLIGHT | 44 | 17 | 39% |
| p702 WRONG DOOR | 96 | 24 | 25% |
| p703 NIGHT SHIFT | 52 | 25 | 48% |
| p704 INSERT COIN | 55 | 23 | 42% |
| p705 HIGH SCORES | 120 | 93 | 78% |
| **Total** | **495** | **288** | **58%** |

The subject text of an 80-column art page routinely lives in the
right half, so truncating at column 40 destroys the page. A set
that claims classic support must be re-authored or re-exported at
40 columns as its own edition (own manifest, own hashes), and its
proof is: every page composes to 40-wide rows, masthead slots fit,
fastext targets resolve inside the set, and no text cell sits at
x >= 40. Until such an edition exists, a wide set is wide-only —
say so in its manifest entry here rather than implying a fallback.

At render time the edition-wins rule sizes the widget surface
from the edition itself (40 classic / 74 reading / 80 wide,
rows included); URL-mounted editions cannot be measured first,
so a classic set mounted by URL needs an explicit classic
profile. Full contract:
[../devices/mode7-teletext.md](../devices/mode7-teletext.md).

## Queue

- More page sets, each with manifest + pinning test; a classic
  40-column edition of a set only as a re-authored export with
  the proof above. Authoring procedure, book-spread rules,
  packaging and acceptance proof:
  [classic-edition.md](classic-edition.md). The first classic
  edition landed 2026-12-24: After Hours classic
  ([after-hours-classic/README.md](after-hours-classic/README.md)),
  pinned by `packages/gridcore/test/after-hours-classic.test.ts`.
  Second set landed 2026-12-25: Daybreak
  ([daybreak/README.md](daybreak/README.md)), four pages authored
  natively at 40 columns, pinned by
  `packages/gridcore/test/daybreak.test.ts`.
  Third set landed 2026-12-25: Night Mail
  ([night-mail/README.md](night-mail/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/night-mail.test.ts`.
  Fourth set landed 2026-12-25: Harbour Lights
  ([harbour-lights/README.md](harbour-lights/README.md)), four
  pages authored natively at 40 columns, pinned by
  `packages/gridcore/test/harbour-lights.test.ts`.
  Fifth set landed 2026-12-25: Orchard
  ([orchard/README.md](orchard/README.md)), four pages authored
  natively at 40 columns, pinned by
  `packages/gridcore/test/orchard.test.ts`.
  Sixth set landed 2026-12-25: Stargazer
  ([stargazer/README.md](stargazer/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/stargazer.test.ts`.
  Seventh set landed 2026-12-25: Workshop
  ([workshop/README.md](workshop/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/workshop.test.ts`.
  Eighth set landed 2026-12-25: Kitchen
  ([kitchen/README.md](kitchen/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/kitchen.test.ts`.
  Ninth set landed 2026-12-25: Library
  ([library/README.md](library/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/library.test.ts`.
  Tenth set landed 2026-12-25: Garden
  ([garden/README.md](garden/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/garden.test.ts`. Page base 910
  opens the decade bases — hundreds 100-900 are allocated
  and page numbers stay three digits.
  Eleventh set landed 2026-12-26: Weather
  ([weather/README.md](weather/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/weather.test.ts`. Page base 920
  continues the decade bases.
  Twelfth set landed 2026-12-26: River
  ([river/README.md](river/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/river.test.ts`. Page base 930
  continues the decade bases.
  Thirteenth set landed 2026-12-26: Market
  ([market/README.md](market/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/market.test.ts`. Page base 940
  continues the decade bases.
  Fourteenth set landed 2026-12-26: Station
  ([station/README.md](station/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/station.test.ts`. Page base 950
  continues the decade bases.
  Fifteenth set landed 2026-12-26: Observatory
  ([observatory/README.md](observatory/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/observatory.test.ts`. Page base 960
  continues the decade bases.
  Sixteenth set landed 2026-12-26: Bakery
  ([bakery/README.md](bakery/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/bakery.test.ts`. Page base 970
  continues the decade bases.
  Seventeenth set landed 2026-12-26: Beacon
  ([beacon/README.md](beacon/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/beacon.test.ts`. Page base 980
  continues the decade bases.
  Eighteenth set landed 2026-12-26: Ferry
  ([ferry/README.md](ferry/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/ferry.test.ts`. Page base 990
  is the last decade base in the 900s.
  Nineteenth set landed 2026-12-28: Theatre
  ([theatre/README.md](theatre/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/theatre.test.ts`. Page base 110
  opens the decade bases in the 100s under Fred's
  2026-12-28 allocation decision ([allocation.md](allocation.md)).
  Twentieth set landed 2026-12-28: Museum
  ([museum/README.md](museum/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/museum.test.ts`. Page base 120
  continues the decade bases in the 100s.
  Twenty-first set landed 2026-12-28: Aquarium
  ([aquarium/README.md](aquarium/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/aquarium.test.ts`. Page base 130
  continues the decade bases in the 100s.
  Twenty-second set landed 2026-12-28: Cinema
  ([cinema/README.md](cinema/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/cinema.test.ts`. Page base 140
  continues the decade bases in the 100s.
  Twenty-third set landed 2026-12-28: Circus
  ([circus/README.md](circus/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/circus.test.ts`. Page base 150
  continues the decade bases in the 100s.
  Twenty-fourth set landed 2026-12-28: Summit
  ([summit/README.md](summit/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/summit.test.ts`. Page base 160
  continues the decade bases in the 100s.
  Twenty-fifth set landed 2026-12-28: Forest
  ([forest/README.md](forest/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/forest.test.ts`. Page base 170
  continues the decade bases in the 100s.
  Twenty-sixth set landed 2026-12-28: Desert
  ([desert/README.md](desert/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/desert.test.ts`. Page base 180
  continues the decade bases in the 100s.
  Twenty-seventh set landed 2026-12-28: Island
  ([island/README.md](island/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/island.test.ts`. Page base 190
  completes the decade bases in the 100s.
  Twenty-eighth set landed 2026-12-29: Valley
  ([valley/README.md](valley/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/valley.test.ts`. Page base 210
  opens the decade bases in the 200s.
  Twenty-ninth set landed 2026-12-29: Canyon
  ([canyon/README.md](canyon/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/canyon.test.ts`. Page base 220
  continues the decade bases in the 200s.
  Thirtieth set landed 2026-12-29: Glacier
  ([glacier/README.md](glacier/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/glacier.test.ts`. Page base 230
  continues the decade bases in the 200s.
  Thirty-first set landed 2026-12-29: Volcano
  ([volcano/README.md](volcano/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/volcano.test.ts`. Page base 240
  continues the decade bases in the 200s.
  Thirty-second set landed 2026-12-29: Reef
  ([reef/README.md](reef/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/reef.test.ts`. Page base 250
  continues the decade bases in the 200s.
  Thirty-third set landed 2026-12-29: Wetland
  ([wetland/README.md](wetland/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/wetland.test.ts`. Page base 260
  continues the decade bases in the 200s.
  Thirty-fourth set landed 2026-12-29: Highland
  ([highland/README.md](highland/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/highland.test.ts`. Page base 270
  continues the decade bases in the 200s.
  Thirty-fifth set landed 2026-12-29: Savanna
  ([savanna/README.md](savanna/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/savanna.test.ts`. Page base 280
  continues the decade bases in the 200s.
  Thirty-sixth set landed 2026-12-29: Tundra
  ([tundra/README.md](tundra/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/tundra.test.ts`. Page base 290
  completes the decade bases in the 200s.
  Thirty-seventh set landed 2026-12-29: Estuary
  ([estuary/README.md](estuary/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/estuary.test.ts`. Page base 310
  opens the decade bases in the 300s.
  Thirty-eighth set landed 2026-12-29: Fjord
  ([fjord/README.md](fjord/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/fjord.test.ts`. Page base 320
  continues the decade bases in the 300s.
  Thirty-ninth set landed 2026-12-29: Lagoon
  ([lagoon/README.md](lagoon/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/lagoon.test.ts`. Page base 330
  continues the decade bases in the 300s.
  Fortieth set landed 2026-12-29: Meadow
  ([meadow/README.md](meadow/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/meadow.test.ts`. Page base 340
  continues the decade bases in the 300s.
  Forty-first set landed 2026-12-29: Steppe
  ([steppe/README.md](steppe/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/steppe.test.ts`. Page base 350
  continues the decade bases in the 300s.
  Forty-second set landed 2026-12-29: Pampas
  ([pampas/README.md](pampas/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/pampas.test.ts`. Page base 360
  continues the decade bases in the 300s.
  Forty-third set landed 2026-12-29: Prairie
  ([prairie/README.md](prairie/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/prairie.test.ts`. Page base 370
  continues the decade bases in the 300s.
  Forty-fourth set landed 2026-12-30: Billabong
  ([billabong/README.md](billabong/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/billabong.test.ts`. Page base 380
  continues the decade bases in the 300s.
  Forty-fifth set landed 2026-12-30: Saltpan
  ([saltpan/README.md](saltpan/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/saltpan.test.ts`. Page base 390
  completes the decade bases in the 300s; Orchard holds
  p400.
  Forty-sixth set landed 2026-12-30: Mangrove
  ([mangrove/README.md](mangrove/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/mangrove.test.ts`. Page base 410
  opens the decade bases in the 400s.
  Forty-seventh set landed 2026-12-30: Waterfall
  ([waterfall/README.md](waterfall/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/waterfall.test.ts`. Page base 420
  continues the decade bases in the 400s.
  Forty-eighth set landed 2026-12-30: Windmill
  ([windmill/README.md](windmill/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/windmill.test.ts`. Page base 430
  continues the decade bases in the 400s.
  Forty-ninth set landed 2026-12-30: Castle
  ([castle/README.md](castle/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/castle.test.ts`. Page base 440
  continues the decade bases in the 400s.
  Fiftieth set landed 2026-12-30: Village
  ([village/README.md](village/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/village.test.ts`. Page base 450
  continues the decade bases in the 400s.
  Fifty-first set landed 2026-12-30: Farm
  ([farm/README.md](farm/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/farm.test.ts`. Page base 460
  continues the decade bases in the 400s.
  Fifty-second set landed 2026-12-30: Lighthouse
  ([lighthouse/README.md](lighthouse/README.md)), four
  pages authored natively at 40 columns, pinned by
  `packages/gridcore/test/lighthouse.test.ts`. Page base
  470 continues the decade bases in the 400s.
  Fifty-third set landed 2026-12-30: Apiary
  ([apiary/README.md](apiary/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/apiary.test.ts`. Page base 480
  continues the decade bases in the 400s.
  Fifty-fourth set landed 2026-12-30: Vineyard
  ([vineyard/README.md](vineyard/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/vineyard.test.ts`. Page base 490
  closes the decade bases in the 400s.
  Fifty-fifth set landed 2026-12-31: Canal
  ([canal/README.md](canal/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/canal.test.ts`. Page base 510
  opens the decade bases in the 500s (p500 is Stargazer).
  Fifty-sixth set landed 2026-12-31: Quarry
  ([quarry/README.md](quarry/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/quarry.test.ts`. Page base 520
  continues the decade bases in the 500s.
  Fifty-seventh set landed 2026-12-31: Mine
  ([mine/README.md](mine/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/mine.test.ts`. Page base 530
  continues the decade bases in the 500s.
  Fifty-eighth set landed 2026-12-31: Forge
  ([forge/README.md](forge/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/forge.test.ts`. Page base 540
  continues the decade bases in the 500s.
  Fifty-ninth set landed 2026-12-31: Pottery
  ([pottery/README.md](pottery/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/pottery.test.ts`. Page base 550
  continues the decade bases in the 500s.
  Sixtieth set landed 2026-12-31: Loom
  ([loom/README.md](loom/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/loom.test.ts`. Page base 560
  continues the decade bases in the 500s.
  Sixty-first set landed 2026-12-31: Bindery
  ([bindery/README.md](bindery/README.md)), four pages
  authored natively at 40 columns, pinned by
  `packages/gridcore/test/bindery.test.ts`. Page base 570
  continues the decade bases in the 500s; next base p580.
  Measured register and options:
  [allocation.md](allocation.md).

## Reader layout (Fred, 2026-12-24)

Classic 40x25 renders in the Mode 7 teletext reader **side-by-side**:
the 2:1 layout is roughly the grid base size, with room for extra
nav and integration rows above/below the paired panels. A classic
edition is therefore composed as two 40-wide panels in one reader
surface — not stretched to 80, not clipped from a wide page.
In this desktop view the paired panels flip like a reading book,
left to right: page turns advance the spread, left panel is the
earlier page, right panel the next, and navigation follows book
order rather than single-page order.

## Book-spread contract (measured 2026-12-27)

The pairing model is `packages/gridcore/src/teletext/spread.ts`,
pinned by `packages/gridcore/test/spread.test.ts`. It is a pure
model — pairing, flipping, nav rows, row composition — and no
renderer consumes it yet: the only callers in the repo are its
own test. A surface claiming book-spread reading must wire it,
not re-derive the pairing.

- Geometry: two 40x25 panels plus a one-cell gutter is an
  81-cell spread; two nav/integration rows above and two below
  make 29 rows in total (81x29). The gutter is exactly one
  cell — the first code point of the gutter string, blank if
  empty — so a wider gutter argument cannot widen the spread.
- Pairing is book order: pages pair (0,1), (2,3), ...; the
  index page pairs with the first content page. An odd final
  page leaves the right panel blank (padded, never stretched);
  an empty book has both panels null and reads "no pages".
- Flipping clamps at both covers: flip-next on the last spread
  and flip-prev on the first stay put, they do not wrap.
  `canFlipNext`/`canFlipPrev` say so before a surface tries.
  A fastext or page-entry jump lands on the spread containing
  the target page, whichever panel it sits in.
- Indexes are forgiving in one direction only: fractional
  indexes floor, negative indexes clamp to the front cover,
  and non-finite indexes (NaN, Infinity) collapse to the front
  cover rather than producing an unrenderable spread.
- Width is counted in code points, not UTF-16 units. Classic
  pages carry astral mosaic sextants; slicing the raw string
  would halve a surrogate pair and shift the gutter. Every
  composed row is exactly 81 cells, short panels padded with
  blanks and long panels cut at 40 — measured on the shipped
  After Hours classic spreads: 75 rows, 0 bad widths, 0 lone
  surrogates (2026-12-27).
- Nav rows are plain text for the surface to style: title and
  "spread n/m" above, prev/next with the panel page labels
  below. Labels name pages (p700), never panel positions.
