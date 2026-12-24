---
title: "uCode1 Documentation"
status: draft
last_updated: 2026-05-24T12:16:17+10:00
category: readme
tags: [ucode1]
description: "Welcome to the uCode1 documentation hub. uCode1 is the **Text/ASCII/Teletext layer** of the uDos ecosystem — a BBC BA..."
---
# uCode1 Documentation

Welcome to the uCode1 documentation hub. uCode1 is the **Text/ASCII/Teletext layer** of the uDos ecosystem — a BBC BASIC-inspired scripting runtime with a spatial grid/cell system.

**CLI Command:** `ucode` (runtime/educational)  
**System operations:** `udo` (see [Connect/udo](https://github.com/uDosGo/Connect))

## Layer Architecture

| Layer | Component | Purpose | CLI |
|-------|-----------|---------|-----|
| **uCode** | Text/ASCII/Teletext + Sprite/BOB | BBC BASIC runtime, GridCore matrix/cells, teletext/MODE 7, pixel editor | `ucode` |
| **uCode+** | Spatial & Vector Studio | Spatial computing, 3D voxel scenes, scalable spatial vectors, Banana Studio (vector & image intelligence) | `ucode+` |
| **System** | udo CLI | System operations (daemons, containers, security) | `udo` |

## Getting Started

- [Quick Start Guide](QUICK_START.md) — Get up and running in minutes
- [CLI User Guide](CLI_README.md) — Complete user guide
- [CLI Command Reference](CLI_COMMANDS.md) — Detailed command reference

## Documentation Structure

```
docs/
├── README.md                # This file
├── QUICK_START.md           # Quick start guide
├── CLI_README.md            # Comprehensive user guide
├── CLI_COMMANDS.md          # Command reference
├── CHARACTER_SET_REFERENCE.md  # Teletext character set
├── C_LAYER_CHEAT_SHEET.md     # C layer reference
├── SPATIAL_CHARACTER_MAPPING.md  # Spatial character mapping
├── SPATIAL_CHARACTER_INTEGRATION.md  # Spatial integration
├── legacy/                  # Superseded docs (USYSTEM_*, usystem_schema.sql)
└── review/                  # Docs under review (currently empty)
```

## Core Concepts

### BBC BASIC Runtime
uCode1 provides a modern BBC BASIC interpreter with:
- Line-numbered programs (compatible with classic BASIC)
- Grid/cell system for spatial addressing
- Teletext/MODE 7 character graphics
- Feed spool for time-ordered events
- Vault filesystem for secure storage

### Spatial Grid System

```
Pixel (24×24 px) → Cell (24×24 px, 45KB) → Cube (6 cells, 270KB) → Grid → Layer → Map
```

**Coordinate format:** `L{level}-{gridXY}-{cellXY}-{layer}`

## CLI Reference

```bash
# Run a BASIC script
ucode run hello.bas

# Interactive REPL
ucode
OK> PRINT "Hello, World!"

# Create a cell
ucode cell create L100-AA10-0000-0

# Show cell neighbours
ucode cell neighbours L100-AA10-0000-0 --radius 5
```

## See Also

- [System commands (`udo`)](https://github.com/uDosGo/Connect)
- [uCode+ — Spatial & Vector Studio](https://github.com/uDosGo/uCodePlus)
- [AMOS Shim](../../runtimes/basic/core_py/bbc/amos_shim.bbc) — AMOS-style sprite, BOB, collision, and sound commands for BBC BASIC

## All documents in this directory

- [uCode1 Quick Start Guide](QUICK_START.md)
- [uCode1 CLI — User Guide](CLI_README.md)
- [uCode1 CLI Command Reference](CLI_COMMANDS.md)
- [uCode1 User Guide](UCODE1_USER_GUIDE.md)
- [uCode1 Character Set Reference](CHARACTER_SET_REFERENCE.md)
- [uCode1 C-Layer Character System Cheat Sheet](C_LAYER_CHEAT_SHEET.md)
- [uCode1 Spatial-Character Mapping Reference](SPATIAL_CHARACTER_MAPPING.md)
- [uCode1 Spatial Grid & Character System Integration](SPATIAL_CHARACTER_INTEGRATION.md)
- [uCode1 SPRITE & OBJECT Reference](SPRITE_OBJECT_REFERENCE.md)
- [uCode1 Markdown Standards](MARKDOWN_STANDARDS.md)
- [uSystem Documentation in Vault](VAULT_DOCS_TEMPLATE.md)
