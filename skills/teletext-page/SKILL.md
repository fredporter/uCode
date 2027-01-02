---
name: teletext-page
lane: ucode
owner: uCode
version: 0.0.0
description: "Generate or update GridCore teletext pages, linked spreads, companion pages, and Fastext navigation in uCode."
tier: deterministic
task: author-teletext-page
max_input: 8000
output: teletext-page
escalate_on: allocation-or-fastext-fail
---

# GridCore teletext pages

Run this workflow from the uCode checkout.

## Geometry first

Build content as a 40x25 classic Bedstead page unless the set is a
wide edition. The profile registers in
`packages/gridcore/src/teletext/page.ts` are reading 74x25, wide
80x25 and classic 40x25 — never mix them. An authored wide edition
is 80x24 with its own masthead (`ownHeader: true, chrome: false`,
all 24 rows belong to the page); that is an edition shape, not the
wide profile. Edition geometry wins when a host sizes the surface:
an explicit profile cannot override an in-memory edition, and a
URL edition needs an explicit profile or it serves wide (see
`library/devices/mode7-teletext.md`).

Classic pages compose in the desktop reader as a book spread, not
an 80-wide page: two 40x25 panels plus a one-cell gutter is 81
columns, with two nav rows above and two below — 81x29 in total
(`spread.ts`: `SPREAD_COLS` 81, `SPREAD_ROWS` 29). Pairing is book
order (0|1, 2|3, ...), the left panel is the earlier page, and an
odd final page leaves the right panel empty. Never stretch a
classic page to 80 and never clip one from a wide page — clipping
After Hours at x>=40 loses 58% of its text cells (the 40-column
proof in `library/teletext/README.md`).

## Allocation

Before allocating page numbers, read the allocation register in
`library/teletext/allocation.md` and the set index in
`library/teletext/README.md`. Fred approved decade bases
continuing in the 100s on 2026-12-28: the next set takes
p110-p113, then p120, p130 … p190, then the 200s decades.
Allocate only the next base in that sequence, record it in the
register when taken, and leave p888 alone (the
broadcast subtitle page) if an 880s base is ever chosen. A classic
edition of a wide set shares the wide set's numbers, as After
Hours does; it never takes a fresh base.

## Authoring a set

Follow `library/teletext/classic-edition.md` for masthead slots,
book-spread pairing, manifest and acceptance proof, and land a
new set the established way: four native classic pages (index at
the base, then three subject pages), its own manifest with
hashes, a pinning test in `packages/gridcore/test/`, and entries
in the teletext index and the library expansion queue. Classic
masthead slots: selector column 1 (width 4), service 6, page 18
(width 3), title 22 to the right edge, status row 2 column 1,
clock row 2 column 29. The provider renumbers the selector and
page fields to the number a page is mounted at, so author them
for the set's own numbers and let mounting rewrite them.

Wrap content by display cell and count astral characters as one
code point — spread composition slices by code point so a
surrogate pair is never halved. Double-height is a control code
(`control.ts`, `DOUBLE_HEIGHT` 0x0d) carried in the cell stream,
not paired authored rows; do not invent a second row to fake it.

## Navigation

Classic teletext has exactly four FASTEXT keys (red, green,
yellow, cyan; F1-F4). The provider links the index page's fastext
to the first four other pages in page order, each colour once; a
larger set's remaining pages are reached from the index body
listing and by page entry. Every subject page links back to the
index on cyan INDEX. Do not declare more than four fastext links
or a subject-to-subject fastext chain — the provider will not
serve them. A fastext or page-entry jump lands on the spread
containing the target page, so check destinations as spreads,
not single pages, at both narrow (single panel) and spread
sizes. The reader surface that dispatches pages to a host is not
in this repo, so fastext and companion mappings are declared in
the set manifest and index page, then verified in the host.

Reuse the existing header, status and fastext rows. Use supplied
or original copy and retain provenance for archive material.

## Verify before landing

- Manifest hashes and byte counts match the shipped pages.
- Every page is exactly its edition geometry, no cell out of
  bounds, no lone surrogates in composed spread rows.
- Fastext count is at most four and every target resolves inside
  the set; each subject page returns to the index.
- The pinning test covers the set the way
  `classic-provider.test.ts` covers all 19 shipped sets / 80
  pages (compose width, lone surrogates, fastext cap).
- `python3 scripts/check_docs_drift.py` passes and
  `library/catalogue.json` is still valid JSON.
