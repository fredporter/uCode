# Elite (6502) — Sprint 9 edition and emulator research

**Status:** research capsule record (bounded pass, 2026-12-12). The catalogue
record `elite` stays `research` / `user-supplied` / not launchable.

This record bounds what Sprint 9 can honestly say about the commercial BBC
Micro Elite editions. It does not select an edition, import media, or claim
emulator compatibility. `elite-basic-prototype` is a separate, verified
uCode-authored BBC BASIC adaptation (`programs/elite/src/elite.bbc`) and
neither promotes nor is promoted by this record.

## The two identities

| | `elite` (this record) | `elite-basic-prototype` |
| --- | --- | --- |
| Kind | Commercial BBC Micro Elite, authentic/emulated | Original BBC BASIC adaptation for uCode |
| Catalogue status | `research`, `user-supplied`, blocked (`library/catalogue.json`) | `verified`, launchable; evidence `programs/elite/evidence/compatibility.json` |
| Media | User-held `.ssd`/`.dsd` image; none in this repo; `programs/elite/elite.ssd` is absent | Catalogue-owned listing, SHA-256 recorded in evidence |
| Engine | None pinned (see §Emulator choice) | Depot-pinned BBC BASIC Console |
| LENS | Unproven — no verified memory map against a real edition (see §LENS proof) | `state-observed`: the JSON line `PROClens_snapshot` prints; `lens/elite_state_lens.py` |

Conflating the two is the failure this round guards against: the prototype's
verified smoke replay proves nothing about the 6502 game, and the 6502 game's
research pointers prove nothing about the prototype.

## Edition / build selection

**Decision: no edition is selected in Sprint 9.**

- The catalogue already states this honestly:
  `edition: "1.0 (uCode adaptation; no exact BBC Micro Elite media edition selected)"`,
  `media.edition: "BBC Micro cassette/disc edition — exact build not yet selected"`,
  `missingCapabilities` names the unselected edition, the absent
  `programs/elite/elite.ssd`, missing compatibility evidence, and user-supplied
  media. All four statements were re-checked against `library/catalogue.json`
  on 2026-12-12 and remain true; no field is changed by this round.
- Selecting a build requires at least one lawfully held image to fingerprint
  (SHA-256 of the disc image and of the loaded code). No such image exists in
  this checkout, in `~/Code/Depot`, or under the workspace. Inventing a digest
  or a variant label now would be an evidence-free claim, so the next step
  field (`media.nextStep`) is kept verbatim.
- What a selection must record *when* a user supplies media (the acceptance
  criteria for closing this gap, not met here):
  1. exact disc/cassette build and transfer tool/protection notes;
  2. SHA-256 fingerprints for the image and the Elite code block actually loaded;
  3. the memory map and LENS proof below, re-run against *that* fingerprint;
  4. a `ucode-compatibility-evidence/1` record for `elite` with boot/smoke
     procedure and known limitations.

## Emulator choice

**Decision: no emulator is pinned in Sprint 9.**

Running `which` probes for common BBC Micro emulators (`fs-uae`, `amiberry`,
`uae`, `beebem`, `b-em`, `jsbeeb`, `mame`) and listing `~/Code/Depot` found no
BBC Micro emulator binary and no Depot `bbc-emulator` artefact on this host;
the only stored engine artefact is the BBC BASIC Console
(`bbcbasic-console-darwin-arm64-6c302988`), which runs the BASIC prototype,
not the 6502 game. Pinning an emulator name/version without a binary, a
matching ROM set, or a lawfully held image would repeat the scaffold failure
this repository already retired (declared engines that never ran).

The probe is repeatable: `programs/elite/research/probes.py` reports
`bbc_emulator_binary: absent` and `elite_media: absent` on this host. When a
Depot-pinned emulator artefact exists, the pin (name, version, SHA-256,
machine, ROM fingerprints) belongs in `programs/elite/capsule.yaml` under
`runtime` — the catalogue `runtime: bbc-emulator` value stays a *description
of the intended adapter*, not a claim that one is installed.

## Memory map

`programs/elite/lens/elite_lens.py` is **not** a memory map of any Elite
edition. Its module docstring records that every address (`0x222`, `0x200`,
`0x11b9`, …) was invented by the LENS-Craft scaffold and that the class reads
zeros/noise against the BASIC prototype. Sprint 9 adds a negative proof so
this stays a tested fact instead of a comment: `tests/test_elite_research.py`
asserts the extractor reads those invented addresses, that no catalogue field
presents them as a verified map, and that the wired LENS connector for the
prototype remains the printed-snapshot one (`state-observed`).

A verified Elite memory map requires: a fingerprinted edition, a disassembly
or documented symbol table for *that* build, and a read-back comparison
(emulator memory vs. observed game state) per field. None of the three exists
here, so Sprint 9 publishes the *requirement*, not a map.

## LENS proof

- **Prototype (proven):** `PROClens_snapshot` prints one JSON line per turn
  with the 13 `CAPTURE_KEYS`; `lens/elite.lens.yaml` declares
  `coverage: state-observed` / kind `printed-snapshot`, and
  `tests/test_elite_capsule.py` pins manifest, capsule, evidence and printed
  keys to each other. The opt-in real-engine replay
  (`UCODE_TEST_DEPOT_BASIC`) remains the engine-layer proof for the prototype.
- **6502 `elite` (not proven):** the catalogue declares `state-observed` with
  **no connector file** (`lens` has no `connector` key for `elite`), so the
  launch predicate in `ucode_runtime/software_library.py` does not gate on a
  connector that does not exist — and the title is blocked before that check
  anyway (`user-supplied`). Sprint 9 documents this gap rather than adding a
  connector whose extractor would read invented addresses. A future
  `elite.lens.yaml` must use kind `emulator-memory-map`, name the extractor,
  and carry a `compatible_editions` entry with the media SHA-256 once an
  edition is selected (see the criteria above).
- The Sprint 9 SKIN experiment (`skin/wireframe-status.skin.yaml` +
  `skin/wireframe_status.py`) consumes only the prototype's proven printed
  snapshot; it makes no claim about 6502 memory.

## Probe evidence

`programs/elite/research/probes.py` (stdlib only, read-only) prints the host
facts this record rests on: emulator binaries on `PATH`, Depot BBC artefacts,
presence of `programs/elite/elite.ssd`, and the prototype entry's SHA-256
(pinned against the evidence record). Re-run it after any Depot change; if it
ever reports a media image or an emulator binary, this record's "absent"
claims must be revisited before any catalogue promotion.

