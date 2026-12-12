# Amiga — Sprint 9 emulator/core spike (research only)

**Status:** research spike, bounded pass (2026-12-12). This capsule is
**not launchable** and must not be catalogued as playable. It exists to
bound an Amiga engine before any production scheduling, following the
Delivery Sprint 9 goal: *validate harder engines without overclaiming
compatibility*.

## Policy (verified against this checkout on 2026-12-12)

| Concern | Policy | Why |
| --- | --- | --- |
| Kickstart ROM | **User-supplied only**, fingerprinted (SHA-256) before any use claim; never committed to this repository | Kickstart images are proprietary system software; they cannot be redistributed by uCode |
| Disk media (`.adf`/`.dms`/`.ipf`/`.hdf`) | **User-supplied only**, fingerprinted per image; never committed | Game/workbench media is proprietary unless a title carries explicit redistribution rights |
| Amiga emulator/core | **Not pinned.** No core name/version/digest is claimed | No emulator binary exists on this host or in `~/Code/Depot` (see probe); pinning a name without an artefact would be a scaffold claim |
| Catalogue record | A research record only (`status: research`, `mediaPolicy: user-supplied`, non-launchable) | The Library launch predicate (`ucode_runtime/software_library.py`) must keep refusing this edition |

## Probe results (this host)

`python3 programs/amiga/probe.py` (read-only) reports:

- emulator/core on `PATH` (`fs-uae`, `amiberry`, `uae`, `vamiga`, `puae`,
  `e-uae`): **absent**;
- Kickstart images under `programs/amiga/`: **absent** (correct — none may
  be committed);
- disk media under `programs/amiga/`: **absent** (correct — none may be
  committed);
- Amiga artefacts in `~/Code/Depot`: **absent**;
- verdict: `blocked-no-emulator-no-media`.

## Input / video / audio probes

All **blocked** until an emulator/core is pinned and run against a
fingerprinted Kickstart + media set:

- **Input:** keyboard mapping, pointer (mouse/trackball) emulation,
  gamepad/joystick ports, and touch-equivalent mapping cannot be probed
  without a running core. The probe vocabulary for a future run follows
  the existing BBC capsule shapes (`keyboard`/`pointer`/`touch-equivalent`
  in `library/catalogue.json` controls), but no mapping is asserted here.
- **Video:** chipset timing, overscan/scaling to the square GridCore
  register, and palette/latency behaviour belong to the future pinned
  core's evidence record, not to this spike.
- **Audio:** Paula-channel output, sampling and latency likewise require
  a running core; nothing is claimed.

## What closing this spike requires (not met here)

1. A Depot-pinned emulator/core artefact (name, version, SHA-256) plus a
   lawfully held, fingerprinted Kickstart image supplied by the user.
2. At least one fingerprinted, lawfully usable media image and a boot
   smoke procedure with recorded assertions (the
   `ucode-compatibility-evidence/1` shape used by the BBC capsules).
3. Input/video/audio probe results recorded against *that* pin, and a
   `ucode-capsule/1` runtime entry naming the pinned core.
4. Only then: a catalogue `amiga` edition record beyond `research`.

Until then, Sprint 9 publishes this spike's blockers. Scheduling Amiga
production work before these exist would be exactly the overclaim the
sprint forbids.
