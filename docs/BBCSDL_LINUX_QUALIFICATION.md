---
title: BBC BASIC for SDL (Linux) — revival qualification
tags: [runtime, bbcsdl, revival, depot]
status: active
updated: 2026-12-14
---

# BBC BASIC for SDL (Linux) — revival qualification

**Rung: `unverified`.** The Depot archive `bbcbasic-sdl-linux`
(`artifacts/asset/bbclinux.zip`, 952 files, keywords reference present) is
restorable offline and byte-identical. It has **not** been executed on a
revival target, so no lesson may tell anyone to depend on it. The normal
uCode Terminal keeps using the separate pinned BBC BASIC Console artifact.

## What was checked

| Check | Result |
| --- | --- |
| Depot pin (sha256 / size) vs recorded pin | match (`8673856a…`, 22 632 505 bytes) |
| File count | 952 files (986 zip entries incl. directories) |
| Engine member `bbcsdl` | Linux x86-64 ELF (`e_machine` 62), 297 552 bytes — header only, never executed here |
| Keywords reference | `examples/keywords.txt` present with Keyword column (255 lines) |
| SDL prerequisites (`install64.txt`) | `libsdl2-2.0-0`, `libsdl2-ttf-2.0-0`, `libsdl2-net-2.0-0` |
| Offline restore | reproduced byte-identically into a disposable root, no network (`scripts/qualify_bbcsdl_linux.py`) |

Evidence: `runtimes/basic/bbcsdl/qualification.json`
(format `ucode-bbcsdl-linux-qualification/1`); logic in
`ucode_runtime/bbcsdl_qualification.py`; hermetic tests in
`tests/test_bbcsdl_linux_qualification.py`.

## Revival target picked

The device library (`device-capabilities.json`) has exactly one record
whose profile fit can run a Linux x86-64 SDL binary: **`dell-2020-pc`**
(Dell PC 2020, `cinnamon-full`). Apple Silicon records run uDos natively
and cannot execute this Linux ELF; ESP32/router records have no such fit.

That record is still at rung `unverified` (wizard declaration, no capture).
Per revival Lesson 2, a run claim needs the `observed` rung first:
capture on the Dell itself (`device_capture` in uCore), apply with
`device_observe`, then — and only then — install the SDL2 libraries from
the offline media lane, restore the archive from the Depot, and run a
headless/display smoke (for example the keywords viewer or a small
listings program) recording its output as the `verified` evidence.
`device_verify.py` in uCore is the only supported move to `verified`;
it refuses `unverified → verified` jumps.

## Reproduce the restore check

    python3 scripts/qualify_bbcsdl_linux.py --check
    python3 scripts/qualify_bbcsdl_linux.py

`--check` reports pin/target/capture state without writing. The full run
unpacks into a temporary directory, proves engine + keywords bytes are
identical to the Depot pin, writes `qualification.json`, and removes the
scratch tree. It never installs to the host, writes boot media, touches
the live Depot, or executes `bbcsdl`.

## Boundary

- Restoring bytes is not running them: `execution` stays `blocked` in the
  evidence until a real run on an observed Linux target is recorded.
- `bbcsdl` in the zip has no execute bit in the archive listing; the drill
  records that honestly instead of masking it — `chmod +x` after restore
  is part of the future target run-book, not of this proof.
- A runnable in-uCode SDL session still needs the separate pinned
  `bbcbasic-sdl-native-<os>-<arch>` Depot record (D2); this archive alone
  does not create one.
