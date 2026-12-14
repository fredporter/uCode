# uCode Documentation Index

## Top-Level Specs

| File | Domain |
| --- | --- |
| [UCODE_ARCHITECTURE.md](UCODE_ARCHITECTURE.md) | Canonical two-generation architecture |
| [SOFTWARE_LIBRARY_CAPSULE_SPEC.md](SOFTWARE_LIBRARY_CAPSULE_SPEC.md) | Software Library and Runtime Capsules |
| [LIBRARY_CLOSEOUT_2026-12.md](LIBRARY_CLOSEOUT_2026-12.md) | Library closeout record (edition, adapter, media, evidence, gaps, owner) |
| [UCODE_DELIVERY_SPRINTS_2026.md](UCODE_DELIVERY_SPRINTS_2026.md) | Active implementation sprint sequence |
| [UVOX_V2_SPEC.md](UVOX_V2_SPEC.md) | Frozen uvox/2 interchange format (Sprint 4) |
| [CONNECTOR_AUTHORING.md](CONNECTOR_AUTHORING.md) | Third-party SKIN/LENS authoring: canonical manifests, permission policy, `--check` CLI (Sprint 10) |
| [UCODE1_COMPLETION_LONG_SPRINT_2026-08.md](UCODE1_COMPLETION_LONG_SPRINT_2026-08.md) | Long-running uCode 1 completion sprint |
| [BBCSDL_SESSION_PROTOCOL.md](BBCSDL_SESSION_PROTOCOL.md) | Host/runtime session message contract |
| [BBCSDL_LINUX_QUALIFICATION.md](BBCSDL_LINUX_QUALIFICATION.md) | BBC BASIC SDL Linux archive: revival target, offline restore, unverified boundary |
| [GRID_CELL_ALGEBRA.md](GRID_CELL_ALGEBRA.md) | Lattice and cell-register algebra |
| [TELETEXT_ARCHITECTURE.md](TELETEXT_ARCHITECTURE.md) | Modern 16:9 vault-reader architecture |
| [GRIDSMITH_DEV_PLAN.md](GRIDSMITH_DEV_PLAN.md) | GridSmith agent build-out plan |
| [UCODE_RUNTIME_SPEC.md](UCODE_RUNTIME_SPEC.md) | BBC BASIC for SDL 2.0 runtime |
| [INTEGRATION.md](INTEGRATION.md) | uCore ownership and runtime integration |
| [GRID_ALGEBRA_RELEASE_COLLATION.md](GRID_ALGEBRA_RELEASE_COLLATION.md) | Grid algebra release notes |
| [EMBEDDING.md](EMBEDDING.md) | Browser-embeddable grid/teletext bundles |
| [UCODE_REPO_BOUNDARY.md](UCODE_REPO_BOUNDARY.md) | Runtime/algebra/code-delivery repo boundary |
| [GRID_WORLD_STACK_SPEC.md](GRID_WORLD_STACK_SPEC.md) | Grid and world stack contract |
| [GRID_UNIVERSE_MAP_SPEC.md](GRID_UNIVERSE_MAP_SPEC.md) | Grid, universe map and address spec |
| [GRIDUI_RENDERING_CONTRACT.md](GRIDUI_RENDERING_CONTRACT.md) | Pixel-exact gridui-canvas rendering contract |
| [GRIDCORE_COMPLETION_MACRO_SPRINTS.md](GRIDCORE_COMPLETION_MACRO_SPRINTS.md) | GridCore completion macro-sprints |
| [GRIDCORE_RELEASE_FREEZE.md](GRIDCORE_RELEASE_FREEZE.md) | GridCore / uCode 1 release freeze: frozen formats, supported/unsupported matrix, defect sweep (Macro D) |
| [GRIDCORE_DISPLAY_SPRINTS.md](GRIDCORE_DISPLAY_SPRINTS.md) | Runtime/GridCore display sprint record (historical) — superseded; crosswalk to Macro/Delivery/Interaction/Unified sprints |
| [GRIDCORE_INTERACTION_AND_CHARACTER_SPRINTS.md](GRIDCORE_INTERACTION_AND_CHARACTER_SPRINTS.md) | Interaction and character completion sprints |
| [UCODE_UNIFIED_SURFACE_SPRINTS.md](UCODE_UNIFIED_SURFACE_SPRINTS.md) | Terminal, Teletext and GridCore delivery brief |
| [UCODE_STUDENT_PATHWAY.md](UCODE_STUDENT_PATHWAY.md) | Student learning pathway |
| [TELETEXT_CATALOGUE_INTEGRATION_SPRINT_2026-08.md](TELETEXT_CATALOGUE_INTEGRATION_SPRINT_2026-08.md) | Teletext catalogue integration sprint |
| [SPRINT_E_PLAN.md](SPRINT_E_PLAN.md) | Sprint E — Teletext-style vault reader |
| [MANUAL_ENHANCEMENT_PLAN_2026-12.md](MANUAL_ENHANCEMENT_PLAN_2026-12.md) | Manual enhancement plan (December 2026) |
| [UCODE_SPRINT0_BASELINE_2026-11-28.md](UCODE_SPRINT0_BASELINE_2026-11-28.md) | Sprint 0 baseline record (historical) |
| [uCode-User-Manual.md](uCode-User-Manual.md) | User manual |

## manual/ — User Manual Chapters

| File | Content |
| --- | --- |
| [README.md](manual/README.md) | Manual index and syllabus |
| [01-first-steps.md](manual/01-first-steps.md) | First steps with uCode and BBC BASIC |
| [02-control-flow.md](manual/02-control-flow.md) | Flow of control, loops and logic |
| [03-teletext-mode7.md](manual/03-teletext-mode7.md) | Mode 7 Teletext |
| [04-gridcore-algebra.md](manual/04-gridcore-algebra.md) | GridCore spatial algebra |
| [05-capsules-and-lens.md](manual/05-capsules-and-lens.md) | Runtime capsules and LENS |
| [06-game-development.md](manual/06-game-development.md) | Interactive game development |
| [07-physical-computing-robotics.md](manual/07-physical-computing-robotics.md) | Physical computing and robotics |
| [08-library-guided-media.md](manual/08-library-guided-media.md) | Library guided media import, SKIN/LENS status, keyboard equivalents |

## specs/ — Canonical Specifications

| File | Content |
| --- | --- |
| [SKILLS_FRAMEWORK.md](specs/SKILLS_FRAMEWORK.md) | 6 Skills Framework skills (all built) |
| [UCODE_ADAPTATION_STRATEGY.md](specs/UCODE_ADAPTATION_STRATEGY.md) | Classic game adaptation strategy |
| [UCODE_USER_MANUAL_DEV_AGENT_PROMPT.md](specs/UCODE_USER_MANUAL_DEV_AGENT_PROMPT.md) | Dev-agent prompt for full uCode user manual generation |
| [UDOS_MAPPING_SPEC.md](specs/UDOS_MAPPING_SPEC.md) | Legacy geospatial mapping spec for GridCore/uCode |
| [UDOS_MAPPING_DEV_AGENT_PROMPT.md](specs/UDOS_MAPPING_DEV_AGENT_PROMPT.md) | Dev-agent implementation prompt and phase checkpoints |

### usx/ — USX Surface and Grid Specs

- [README.md](specs/usx/README.md) — USX spec index
- [usx-core.md](specs/usx/usx-core.md) — Core document specification
- [usx-grid.md](specs/usx/usx-grid.md) — Grid layer specification
- [usx-style.md](specs/usx/usx-style.md) — Style/skin system
- [usx-surface.md](specs/usx/usx-surface.md) — Surface plate specification
- [usx-ui.md](specs/usx/usx-ui.md) — UI component specification

### udo/ — UDO Workflow Specifications

- [README.md](specs/udo/README.md) — UDO spec index
- [udo-agent.md](specs/udo/udo-agent.md) — Agent specification
- [udo-core.md](specs/udo/udo-core.md) — Core runtime specification
- [udo-meta.md](specs/udo/udo-meta.md) — Metadata specification
- [udo-publish.md](specs/udo/udo-publish.md) — Publishing workflow
- [udo-skill.md](specs/udo/udo-skill.md) — Skill specification
- [udo-task.md](specs/udo/udo-task.md) — Task specification
- [udo-variable.md](specs/udo/udo-variable.md) — Variable system

### usxd/ — USXD Doclang (OBF)

- [obf-core.md](specs/usxd/obf-core.md) — OBF core specification
- [obf-agents.md](specs/usxd/obf-agents.md) — OBF agent definitions
- [obf-meta.md](specs/usxd/obf-meta.md) — OBF metadata
- [obf-publish.md](specs/usxd/obf-publish.md) — OBF publishing workflow

## learning-pathway/ — Skills and Tutorials

| File | Content |
| --- | --- |
| [05-skills-framework.md](learning-pathway/05-skills-framework.md) | Skills Framework tutorial (all 6 skills) |
| [binders-and-publishing.md](learning-pathway/binders-and-publishing.md) | Binders, Vault history and archive exercise (fixture-only; AV-03/AV-04 sync pending) |

## programs/ — Adapted Programs

| File | Content |
| --- | --- |
| [README.md](../programs/README.md) | 7 classic programs, pipeline status, skills |

---

## gridcore/ — Grid, GridSmith, and Spatial

| File | Content |
| --- | --- |
| [GRID_ALGEBRA_COLUMN_SPECS.md](gridcore/GRID_ALGEBRA_COLUMN_SPECS.md) | Grid Algebra column-width system (canonical spec) |
| [GRID_ALGEBRA_COLUMN_SPECS_DRAFT_2026-07-01.md](gridcore/GRID_ALGEBRA_COLUMN_SPECS_DRAFT_2026-07-01.md) | Draft: new column algebra (historical reference) |
| [GRIDUI_GRIDCORE_EXTRACTION_PLAN.md](gridcore/GRIDUI_GRIDCORE_EXTRACTION_PLAN.md) | Extracting GridCore library from GridUI surface |
| [TERMINAL_TELETEXT_GRID_WORK_TAG.md](gridcore/TERMINAL_TELETEXT_GRID_WORK_TAG.md) | Terminal teletext grid work tag (historical reference) |
| [12_v2_render_theme_and_gui_pipeline.md](gridcore/12_v2_render_theme_and_gui_pipeline.md) | v2 render themes and GUI pipeline (historical reference) — superseded; see UCODE_ARCHITECTURE.md |
| [TERMINAL_BACKEND_UNIFICATION_PLAN.md](gridcore/TERMINAL_BACKEND_UNIFICATION_PLAN.md) | Terminal ↔ backend unification plan (historical reference) — superseded; see UCODE_DELIVERY_SPRINTS_2026.md Sprint 1/2 |
| [2026-03-16-core-spatial-vocabulary-planning.md](gridcore/2026-03-16-core-spatial-vocabulary-planning.md) | Core spatial vocabulary planning |

---

## spatial/ — Spatial Algebra and Voxel Mapping

| File | Content |
| --- | --- |
| [UDOS_SPATIAL_ALGEBRA_LOCKED_v1.2.md](spatial/UDOS_SPATIAL_ALGEBRA_LOCKED_v1.2.md) | Spatial Algebra locked spec v1.2 (historical reference) — superseded; see UCODE_ARCHITECTURE.md |
| [UDOS_UCELL_VOXEL_MAPPING_v1.md](spatial/UDOS_UCELL_VOXEL_MAPPING_v1.md) | uCell Voxel mapping spec v1 (historical reference) — superseded; see UCODE_ARCHITECTURE.md |
| [GRID_ALGEBRA_ARCHITECTURE.md](spatial/GRID_ALGEBRA_ARCHITECTURE.md) | Grid Algebra architecture (historical reference) |
| [GRIDUI_SPEC.md](spatial/GRIDUI_SPEC.md) | GridUI specification (historical reference) |
| [grid-spatial-event-model-candidate.md](spatial/grid-spatial-event-model-candidate.md) | Grid spatial event model candidate design |

---

## basic/ — BASIC Runtime and uCode1

| File | Content |
| --- | --- |
| [UCODE1_USER_GUIDE.md](basic/UCODE1_USER_GUIDE.md) | uCode1 BASIC user guide (MODE 7, teletext, graphics) |
| [CHARACTER_SET_REFERENCE.md](basic/CHARACTER_SET_REFERENCE.md) | Character set / 128 collection reference |
| [SPATIAL_CHARACTER_INTEGRATION.md](basic/SPATIAL_CHARACTER_INTEGRATION.md) | Spatial character integration |
| [SPATIAL_CHARACTER_MAPPING.md](basic/SPATIAL_CHARACTER_MAPPING.md) | Spatial character mapping |
| [SPRITE_OBJECT_REFERENCE.md](basic/SPRITE_OBJECT_REFERENCE.md) | Sprite and BOB object reference |
| [C_LAYER_CHEAT_SHEET.md](basic/C_LAYER_CHEAT_SHEET.md) | C-layer cheat sheet (map/layer editor) |
| [CLI_README.md](basic/CLI_README.md) | CLI overview |
| [CLI_COMMANDS.md](basic/CLI_COMMANDS.md) | CLI command reference |
| [QUICK_START.md](basic/QUICK_START.md) | uCode BASIC quick start |
| [README.md](basic/README.md) | Runtime docs overview |
| [MARKDOWN_STANDARDS.md](basic/MARKDOWN_STANDARDS.md) | Markdown formatting standards |
| [VAULT_DOCS_TEMPLATE.md](basic/VAULT_DOCS_TEMPLATE.md) | Vault documentation template |

---

## tutorials/ — Lessons, Demos, Learning

| File | Content |
| --- | --- |
| [README.md](tutorials/README.md) | Lessons index |
| [lesson_01.md](tutorials/lesson_01.md) | Lesson 1: uCode basics |
| [lesson_02.md](tutorials/lesson_02.md) | Lesson 2: text and graphics |
| [lesson-0.5-from-spark-to-ucode.md](tutorials/lesson-0.5-from-spark-to-ucode.md) | Lesson 0.5: from Spark to uCode |
| [lesson-1-markdown-grimoire.md](tutorials/lesson-1-markdown-grimoire.md) | Lesson 1: markdown grimoire |
| [game.md](tutorials/game.md) | Game demo surface |
| [demo-surface.md](tutorials/demo-surface.md) | Demo surface example |
| [ucode-mini-game.md](tutorials/ucode-mini-game.md) | uCode mini-game learning pathway |
| [ucode-student-tutorials.md](tutorials/ucode-student-tutorials.md) | Student tutorials index |

---

## archive/ — Legacy References

Historical documents preserved for reference. Not actively maintained.

---

_Index updated 2026-12-11 — Sprint 0 closeout: pre-lattice spatial/gridcore docs marked historical; active docs now carry one meaning for the two uCode generations_
