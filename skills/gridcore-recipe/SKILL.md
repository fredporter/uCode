---
name: gridcore-recipe
lane: ucode
owner: uCode
version: 0.0.0
description: "Verify GridCore and Teletext fixtures through the product renderer, including register size, palette and reader navigation."
tier: deterministic
task: verify-gridcore
max_input: 6000
output: fixture-proof
escalate_on: renderer-mismatch
---

# GridCore recipe verification

Run this workflow from the uCode checkout. This skill verifies;
use teletext-page or teletext-graphics when editing page content
or mosaic geometry.

## Name the register before measuring

Read the canonical GridCore standards and select the matching
register from `packages/gridcore/src/teletext/page.ts`:
reading 74x25 (the default reader profile), wide 80x25, classic
40x25 — never mix them. Keep profile geometry and edition
geometry apart: an authored wide edition is 80x24 with its own
masthead (`ownHeader: true, chrome: false`), classic editions
are 40x25, and edition geometry wins when a host sizes the
surface (an explicit profile cannot override an in-memory
edition; a URL edition needs an explicit profile or it serves
wide). A verification that reports "80x24" without saying
edition, or "80x25" without saying profile, has not named its
register. The book spread is its own shape again: 81x29 (two
40x25 panels, one-cell gutter, two nav rows above and below).

## Verify against shipped fixtures

Describe the example against a shipped fixture and compile it
through the GridCore reader model in
`packages/gridcore/src/teletext/`. The shipped page sets in
`library/teletext/` are the fixtures — 19 manifests, 80 pages
(74 classic 40x25, 6 wide 80x24) — and their manifest hashes pin
the pages, so a hash mismatch is a finding, not a nuisance to
regenerate away. The pinning tests in
`packages/gridcore/test/` are the verification guide:
`classic-provider.test.ts` covers all 19 sets for compose width,
lone surrogates and the fastext cap; `spread.test.ts` pins
pairing, flipping and code-point slicing. The acceptance proof
for a new or changed set is in
`library/teletext/classic-edition.md`.

Check, in order:

1. Geometry: rendered buffer dimensions equal the named
   register; no cell out of bounds; composed spread rows are
   exactly 81 code points with no lone surrogates.
2. Palette and face: foreground/background stay in the GridCore
   palette, Bedstead is the teletext face (12x20 atlas), and
   fastext red/green/yellow/cyan appear only as navigation.
3. Visible text: masthead slots hold selector, service, page,
   title, status and clock for the edition (classic: page at
   column 18 width 3, title from 22, status and clock on row 2);
   mounting renumbers selector and page fields, so verify the
   mounted numbers, not only the authored ones.
4. Navigation: fastext is at most four links from the index
   (first four other pages, page order), every subject page
   returns to the index on cyan, page entry and fastext land on
   the spread containing the target, and destinations agree at
   narrow and spread sizes.

## When the test runner cannot run

Say so plainly and replicate the checks that own the content
instead of claiming a pass: manifest hash/byte recomputation,
geometry and bounds over every page, fastext cap, and
`python3 scripts/check_docs_drift.py` plus catalogue JSON
validity. Record which check was replicated, on which host, and
that vitest still owes a run on a Node host. (agentdigital has
no node/node_modules; everland is the usual Node host.)

Record the fixture, register, target pages and observed
destinations. When a compiler check fails, preserve the input
and exact diagnostic before escalating.
