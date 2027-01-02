# uCode skills

Agent skills that ship with uCode. Each skill is one folder with a
`SKILL.md` (frontmatter `name`, `lane`, `owner`, `version`, `description`,
plus model fields `tier`, `task`, `max_input`, `output`, `escalate_on`).
They are the Mode 7 / GridCore authoring lane: page sets live in
[`../library/teletext/`](../library/teletext/README.md), the reader
model in `../packages/gridcore/src/teletext/`, and the craft
(fastext, mosaics, page numbering) in global-knowledge `teletext/`
— sync, never duplicate.

| Skill | Use it for |
| --- | --- |
| [teletext-page](teletext-page/SKILL.md) | Generate or update GridCore teletext pages, linked spreads, companion pages, and Fastext navigation |
| [teletext-graphics](teletext-graphics/SKILL.md) | Generate mosaic graphics, maps, and stamps using 2x3 sextants and the Bedstead register |
| [gridcore-page](gridcore-page/SKILL.md) | Apply the GridCore page rule for Mode 1 terminal and Mode 7 teletext |
| [gridcore-recipe](gridcore-recipe/SKILL.md) | Verify GridCore and teletext fixtures through the product renderer: register size, palette, reader navigation |

## Homes the skills rely on

- Page sets and manifests: [`../library/teletext/`](../library/teletext/README.md)
  (edition contract, 40-column proof, set index); authoring a
  classic edition: [`../library/teletext/classic-edition.md`](../library/teletext/classic-edition.md);
  which page numbers are taken and the allocation rule
  (Fred approved 2026-12-28: decade bases continue in the 100s,
  next set p110–p113):
  [`../library/teletext/allocation.md`](../library/teletext/allocation.md).
- Reader model, renderer, spread and mosaic code:
  `../packages/gridcore/src/teletext/` (`page.ts` geometry
  registers, `mosaic.ts` / `block2x3.ts` sextants, `spread.ts`
  book pairing, `after-hours.ts` edition types), pinned by
  `../packages/gridcore/test/`.
- Mode map and device entries:
  [`../docs/UCODE_MODES.md`](../docs/UCODE_MODES.md) and
  [`../library/devices/mode7-teletext.md`](../library/devices/mode7-teletext.md).

The host surface that renders pages for a reader (the former
`frontend-vue` UCode surface) is not in this repo; skills name it
as a host check, never as a path to edit here. A new skill lands
as a folder here plus a row in the table above, and is named in
the mode manifest (`../mode7/mode.json`) when it serves a mode.
