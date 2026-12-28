# uCode — uDosGo Runtime and Code Delivery

uCode is the base runtime, grid algebra, and code-delivery repo for
the MarkSmith family code surfaces (Modes 1, 7 and 9; classic 40x25
teletext in the Mode 7 reader). It is designed to be consumed by
host applications such as MarkSmith without requiring those hosts to
own uCode internals. (`@udos/*` package scope and `udos_shared` are
legacy wire/package names, kept for compatibility.)

**Easy install (family hosts):** Sonic 0.1.0 one platform-detected
install link (GitHub Releases) — Linux `sonic_0.1.0_amd64.deb`
bootstrap, macOS interim `Sonic-0.1.0.command` launcher — then the
Setup Story and health proof. The 0.1.0 tag is pending gate 1, the
CmMint reference-USB boot test. Host roles: Dell = Linux host,
iMac = Apple host, MacBook = workstation. One canonical venv per
device (`~/Code/MarkSmith/backend/.venv`); family code runs from it
via `PYTHONPATH` — no per-repo venvs or alias symlinks.


**uCode is not a full application GUI.** It provides the foundational runtime
packages, grid/code algebra, import/export tooling, CLI surfaces, and
inspectable render targets such as terminal and teletext widgets. The `shell/`
directory is chrome for those targets — static pages that host them — not an
application framework and not a second desktop.

uCode+ owns the deployed spatial runtime, including the voxel lifter and
Minecraft export. The uCode 2 generation (Delivery Sprint 11) consumes
frozen `uvox/2` from uCode 1 — Minecraft datapacks are a Sprint 11 target
fed by that frozen handoff, never direct translation of arbitrary BASIC.
The in-repo `uCode2/` workspace is prototype/reference until Sprint 11;
the standalone uCode2 spatial repository is historical.

Application-specific runtime concerns that belong to HomeNest should live in
**HomeRuntime** rather than in uCode.

---

## Repository Boundary

### uCode Owns

| Area                         | Role                                               |
| ---------------------------- | -------------------------------------------------- |
| `packages/gridcore`          | Grid algebra, code addressing, cell/layer model    |
| `packages/viewport-renderer` | Browser render surfaces, Terminal/Teletext widgets |
| `shell/`                     | Static browser shell hosting those surfaces (chrome only, no runtime) |
| `agents/gridsmith`           | CLI/import/export/build tooling                    |
| `runtimes/basic`             | BASIC runtime bridge/package                       |
| `runtimes/amos`              | AMOS runtime bridge/package                        |
| `shared`                     | Cross-runtime support (not host-app-specific)      |
| `config/`                    | Runtime and development configuration              |
| `docs/`                      | Specs, boundary docs, workflows                    |
| `tests/`                     | Integration tests                                  |

### Host Applications (e.g. MarkSmith) Own

- Product shell and navigation
- Developer dashboard/application GUI
- Workspace orchestration
- User/session/application state
- Long-running command-centre behaviour

MarkSmith and other hosts should consume uCode through **package, CLI, or runtime
artifact boundaries**. External MCP exposure belongs to the host's
canonical MCP gateway; uCode does not run an MCP server.

---

## Structure

```
uCode/
├── packages/
│   ├── gridcore/             Grid algebra and core grid/code primitives
│   └── viewport-renderer/    Terminal/teletext/browser render surfaces
├── shell/                    Static app shell: hosts the surfaces, browses the library
├── agents/
│   └── gridsmith/            CLI and import/export tooling
├── runtimes/
│   ├── basic/                BASIC runtime bridge/package
│   └── amos/                 AMOS runtime bridge/package
├── shared/                   Cross-runtime support
├── config/                   Runtime and development configuration
├── docs/                     Specs, boundary docs, workflows
├── tests/                    Integration tests
└── README.md                 This file
```

Note: Home-specific runtime concerns and application-layer integrations have been
moved to the [HomeNest](https://github.com/uDosGo/HomeNest) repository and its
associated HomeRuntime package.

---

## Quick Start

Node tooling: `npm install` then `npm run build` and `npm test`.

Python tooling runs from the **one canonical venv** — never create a
per-repo `.venv` here. Family code is reached via `PYTHONPATH`; a
missing Python package is added to the canonical venv (`uv add` in
`MarkSmith/backend`), and pinned third-party artifacts still come
through the Sonic Depot, never a bare index fetch.

```bash
cd ~/Code/uCode
# Checks (collection verified on dell-mint, 2026-12-24)
PYTHONPATH=shared/src:runtimes/basic:. ~/Code/MarkSmith/backend/.venv/bin/python -m pytest -q tests runtimes/basic/tests
```

Verify a Depot bundle before use with the owning CLI:

```bash
cd ~/Code/SonicScrewdriver
PYTHONPATH=cli ~/Code/MarkSmith/backend/.venv/bin/python -m sonic depot verify ucode-dev-requirements --depot ~/Code/Depot
```

Note: the old macOS-arm64 `ucode-dev-requirements` bundle is not
present in dell-mint's Depot; the canonical-venv path above is the
supported route on family hosts.

---

## Package Boundaries

uCode packages are published under the `@udos` scope and are independently
versioned:

```typescript
import { ... } from '@udos/gridcore'
import { TerminalWidget, TeletextWidget } from '@udos/viewport-renderer'
import { GridSmith } from '@udos/gridsmith'
```

Dependency direction is strictly one-way:

```
@udos/gridcore          ← no internal deps
@udos/viewport-renderer → depends on @udos/gridcore
@udos/gridsmith         → depends on @udos/gridcore, @udos/viewport-renderer
```

No package depends on MarkSmith or any host application.

---

## Runtime Inspection

uCode can expose runtime output through inspectable surfaces such as terminal
and teletext widgets. These are **render/inspection targets**, not the full
application GUI.

Browser-facing widgets live under:

```
packages/viewport-renderer/
```

Runtime and terminal inspection utilities live under:

```
runtimes/
```

---

## External Tool Integration

GridSmith exposes deterministic package and CLI contracts. The host invokes those
contracts through its GridSmith bridge and selectively exposes bounded reads
through its canonical MCP gateway. uCode does not run an MCP server,
proxy providers, or own client configuration. Developer Mode naming
applies on host surfaces (not Advanced/Engineering mode); USX is the
only theme, with Terminally verbiage where a terminal voice is needed.

## Embedding uCode

uCode provides core functionality as standalone browser-embeddable bundles.

```bash
# Serve embeddables at http://localhost:8000
npm run serve:embed
```

See [`docs/EMBEDDING.md`](docs/EMBEDDING.md) for details.

---

## Development Rule

> **uCode must be installable, buildable, testable, and packageable from this
> repo alone. It must not depend on implementation code from the host.**

See [`docs/UCODE_REPO_BOUNDARY.md`](docs/UCODE_REPO_BOUNDARY.md) for the full
boundary specification.

## Vision (2026-12-28)

uCode is the grid/teletext core and library: retro grid algebra, modes and the teletext catalogue, usable standalone on modest hardware.

Part of the Swiss-army library: Skills, Snacks and markdown (memory) that
users arrange their way; break-off modules that just work standalone,
including cut-down installs on older machines; offline-first with the
user and home network at the centre; Sonic Screwdriver for Terminal
ops, CmMint for Desktop, Macs first-class; Depot-pinned third-party
software so outsourced pieces are no maintenance; rid proprietary where
a lean open replacement does the job. Canonical statement:
`~/Code/MarkSmith/docs/VISION.md` (github.com/fredporter/MarkSmith,
`docs/VISION.md`). Developer notes live in `docs/developer-notes/`,
separated from general docs and specs — see the docs index.
