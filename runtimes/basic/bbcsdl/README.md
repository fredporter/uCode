# BBC BASIC for SDL

Depot retains the Linux upstream archive as `bbcbasic-sdl-linux`. It is an
offline distribution artifact. A runnable SDL installation requires a verified
`bbcbasic-sdl-native-<os>-<architecture>` executable record targeting that
host. Plain-text SDL programs also require a verified `bbcbasic-sdl-basrun`
record for the tokenised `basrun.bbc` loader.

uCode's normal BASIC Terminal uses the native BBC BASIC Console artifact.

## Library mount (Sprint 1 S4, code side)

Depot may also register a `bbcbasic-sdl-libraries` directory bundle
(`kind: "bundle"`). When it resolves, `BBCSDLProcessSession` launches the
engine with `cwd` set to the bundle directory and `UCODE_BBCLIB` pointing
at it, so programs can `INSTALL "@lib$/…"` / `LOAD` libraries relative to
the mount. `status()` publishes `libraryDir` (null when no bundle is
configured). A start message with `requiresLibraries: true` fails as
`source_loader_unavailable` when no bundle is configured; programs that do
not set it run without a mount.

Supported / unsupported boundary:

- Supported (code side, fake-engine tested): mount resolution, `cwd`/`env`
  propagation, `requiresLibraries` gating, `libraryDir` in status.
- Not yet supported: any pinned library bundle in Depot (D2 packaging lane),
  the exact default library set (`gfxlib`/`imglib`/`mode7lib`/…), and
  frame/grid/audio capture, native pointer/touch/controller/resize for SDL
  (capabilities stay `false`; deferred with the frame bridge).

## Sprint 6a sprite/BOB contract (2026-12-13)

The enhanced 2D contract half (Sprint 6a) is implemented in GridCore
(`coordinates/bob.ts`) with Python parity (`ucode_runtime/bob_blitter.py`):
versioned sprite banks, `zIndex` blit order, per-instance background
save/restore, AABB collision, clipping, and the CPU/simulation/presentation
timing split (`fixedStepMs` accumulator; CPU time stays engine-owned). The
AMOS shim is single-sourced at `runtimes/basic/core_py/bbc/amos_shim.bbc`
with an honest unverified caveat. Native SDL proof (frame bridge, GIF/hardware
sprites, native pointer/touch/controller/resize) is Sprint 6b, gated on D2;
see `docs/BBCSDL_SESSION_PROTOCOL.md` § "Sprint 6a input/timing mapping".
