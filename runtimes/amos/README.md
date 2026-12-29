# runtimes/amos — uCode 1 AMOS-compatibility lane

**Sprint 6a:** this directory is the AMOS-compatibility lane for the uCode 1
enhanced 2D runtime. It holds no runtime code of its own: the single-source
AMOS shim is `runtimes/basic/core_py/bbc/amos_shim.bbc` (the former duplicate
in `shim/` was deleted in Sprint 6a S6-6 — one source, per `AGENTS.md`).
The GridCore BOB engine (`packages/gridcore/src/coordinates/bob.ts`, mirrored
by `ucode_runtime/bob_blitter.py`) is the sprite/BOB authority; the shim is an
optional, still-unverified library on top of native BBCSDL (its
`gfxlib`/`imglib`/`audiolib` calls await a pinned Depot bundle, D2).

## What This Directory Provides

- The AMOS-compatibility lane for uCode 1 (this README; see the shim header
  in `runtimes/basic/core_py/bbc/amos_shim.bbc` for the honest caveat).
- Legacy `ucode2` packaging remnants (`bin/`, `pyproject.toml`) predating
  Sprint 6a; they are not the uCode 2 ProseUI surface (that lives in the
  `uCode2/` workspace and uConnect).

## Architecture

uCode 1 BBC BASIC (native BBCSDL first)
  + optional amos_shim.bbc (PROC library, core_py/bbc)
  + GridCore BOB authority (banks / z-order / background-save / clock)

## License

MIT — see [LICENSE](LICENSE).

## Part of uDos Ecosystem

- **uCode1** — Grid/Cell foundation, BBC BASIC, Teletext, sprites/BOBs
- **uCode2** — ProseUI markdown learning (separate workspace)
- **uConnect** — UI Hub, SnackMachine, surfaces, USX design system

All uCode1 + uCode2 remain **open source forever** — no cloud, no payment, no tracking.
