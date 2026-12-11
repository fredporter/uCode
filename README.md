# uCode — uDosGo Runtime and Code Delivery

uCode is the base runtime, grid algebra, and code-delivery repo for
uDosGo code surfaces. It is designed to be consumed by host applications such as
[uCore](https://github.com/uDosGo/uCore) without requiring those hosts to own
uCode internals.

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

### Host Applications (e.g. uCore) Own

- Product shell and navigation
- Developer dashboard/application GUI
- Workspace orchestration
- User/session/application state
- Long-running command-centre behaviour

uCore and other hosts should consume uCode through **package, CLI, or runtime
artifact boundaries**. External MCP exposure belongs to uCore's canonical
`udos-mcp` gateway.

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

Python tooling is a **product-owned** environment and its dependencies come from
the Sonic Depot, never from a direct index fetch (workspace decision 6):

```bash
# One-time: build the environment from the Depot-registered bundle.
python3.12 -m venv .venv
tar -xzf ~/Code/Depot/ucode-dev-requirements-py312-macos-arm64-1.0.0.tar.gz -C /tmp
.venv/bin/pip install --no-index --find-links /tmp/ucode-dev-requirements-py312-macos-arm64-1.0.0 \
  -r /tmp/ucode-dev-requirements-py312-macos-arm64-1.0.0/requirements.lock
.venv/bin/pip install --no-index --find-links /tmp/ucode-dev-requirements-py312-macos-arm64-1.0.0 \
  --no-build-isolation -e shared -e runtimes/basic
.venv/bin/pip check

# Checks
.venv/bin/python -m pytest -q tests runtimes/basic/tests
```

Verify the bundle before use with the owning CLI:

```bash
cd ~/Code/SonicScrewdriver/cli
python3 -m sonic.cli depot verify ucode-dev-requirements --depot ~/Code/Depot
```

`.venv/` is gitignored and belongs to this repository. A new dependency is only
allowed through a new Depot bundle (`sonic depot register`), never a bare
`pip install`.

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

No package depends on uCore or any host application.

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

GridSmith exposes deterministic package and CLI contracts. uCore invokes those
contracts through its GridSmith bridge and selectively exposes bounded reads
through the canonical `udos-mcp` gateway. uCode does not run an MCP server,
proxy providers, or own client configuration.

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
> repo alone. It must not depend on implementation code from uCore.**

See [`docs/UCODE_REPO_BOUNDARY.md`](docs/UCODE_REPO_BOUNDARY.md) for the full
boundary specification.
