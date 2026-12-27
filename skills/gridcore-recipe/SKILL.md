---
name: gridcore-recipe
description: Verify GridCore and Teletext fixtures through the product renderer, including register size, palette and reader navigation.
---
# GridCore recipe verification

Read the canonical GridCore standards and select the matching register
(`packages/gridcore/src/teletext/page.ts`: reading 74x25, wide 80x24
authored, classic 40x25 — never mix them). Describe the example against
a shipped fixture and compile it through the GridCore reader model in
`packages/gridcore/src/teletext/`. Verify the rendered buffer dimensions,
palette and visible text. For linked spreads, check page input, Fastext,
and the return from companion pages in uCode's reader.

Use the shipped page sets in `library/teletext/` as fixtures (manifest hashes pin the pages) and the pinning tests in `packages/gridcore/test/` as the verification guide; the acceptance proof is in `library/teletext/classic-edition.md`.
Record the fixture, register, target pages and observed destinations.
When a compiler check fails, preserve the input and exact diagnostic
before escalating. Use teletext-page or teletext-graphics when editing
page content or mosaic geometry.
