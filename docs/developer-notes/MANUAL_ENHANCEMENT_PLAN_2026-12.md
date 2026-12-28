---
title: uCode manual enhancement — plan for December 2026
tags: [plan, manual, ucode, docs]
status: draft
spec: wiki_spec_obsidian.md
updated: 2026-12-01
---

# uCode manual enhancement — plan

## Why now

`global-knowledge` declares uCode **the tech stack** for the knowledge base, and its
`tech/README.md` routes every programming question to this manual. That makes the manual
canonical by reference: if it is wrong, the knowledge base is wrong in a place it points
at. It is also the only document the revival lessons can send a reader to.

So the manual gets the same treatment as any other source of truth: reconciled against
the runtime, pointed at runnable programs, and honest about what uCode does not do.

## Current state, measured

| Thing | Size |
| --- | --- |
| `docs/uCode-User-Manual.md` | 1 312 lines, 13 sections |
| `docs/manual/` chapters | 7 chapters + README, 1 077 lines |
| Library titles | 9 — 2 `verified`, 4 `configured`, 3 `research` |
| Tests | 10 modules under `tests/` |

The manual teaches sections 1–13; the chapters teach a beginner path 01–07. They overlap
in intent and do not overlap in content, which is the drift risk.

## Findings to fix

**F1 — Two tutorials for one language.** Manual §4 (BASIC Fundamentals) and
`manual/02-control-flow.md` both teach loops and conditionals with different examples.
A learner who reads both meets two different vocabularies for the same idea.

**F2 — Examples that no longer point at runnable programs.** The manual shows code inline.
Some of it exists in `library/catalogue.json` (`basic-lab`, `nethack-basic-prototype` are
`verified`); the rest does not, and nothing says which is which.

**F3 — Three titles are aspirational.** `repton`, `elite` and `nethack-upstream` are
`research`: chapters 06 (game development) and 07 (physical computing) cannot honestly
promise them as examples until they run.

**F4 — Chapter 07 is the thinnest chapter and the most demanding.** 67 lines of physical
computing against six ESP32 records in the device library. The knowledge base now records
what those boards can do; the chapter does not use it.

**F5 — The manual never says what uCode is not.** No section states the non-goals: no
general-purpose Python, no web stack, no promise of hardware the library does not record.
Without that, readers infer capability from silence.

**F6 — No cross-reference either way.** The revival lessons in
`global-knowledge/learn/revival/` cite the manual by path; the manual does not know they
exist.

## Work packages

### WP1 — Reconcile §4 with `manual/02-control-flow.md`
One vocabulary, one worked example per construct, and one of the two documents owns each
idea. Acceptance: no construct taught twice with different syntax; a learner can read §4
then 02 without meeting a new name.

### WP2 — Every example names a program that exists
Each code block either matches a program in `library/catalogue.json` or is marked as
illustrative. Acceptance: for every chapter, the program it starts from resolves in the
catalogue, and the two `verified` titles are used where they fit.

### WP3 — Chapter 07 rewritten against the device library
Six ESP32 records exist with real support facts. Chapter 07 must work within them, and
say plainly which boards it has been tried on. Acceptance: no hardware claim in the
chapter that `datasets/device-capabilities.json` cannot support.

### WP4 — A stated non-goals section
Three paragraphs: what uCode does not do, what it will not become, and what a reader
should reach for instead (uCore skills, for anything outside a BASIC program). Acceptance:
a reader can tell from the manual whether uCode is the right tool before starting.

### WP5 — Cross-references
Manual chapters link to the relevant revival lesson; the lessons already link back.
Acceptance: both directions resolve, and `knowledge_lint` stays at 0 errors.

## Sequencing

1. **WP4 then WP1.** Non-goals first, because they bound the rewrite; §4 next, because 02
   depends on it.
2. **WP2.** Mechanical once WP1 settles the examples.
3. **WP3.** Needs the device records to stay stable; they are at `unverified` today, so
   the chapter states capability rather than proving it.
4. **WP5.** Last, because it links to documents that may still move.

## Verification

- `pytest` under `tests/` passes; every program referenced by a chapter is exercised.
- `global-knowledge/bin/build_index.py --check` and the doctrine lint stay clean after
  cross-references land.
- No claim is added that the runtime cannot execute — checked by running the examples.

## Non-goals

- Rewriting the runtime, the AMOS shim or the GridCore algebra.
- Promoting `repton`, `elite` or `nethack-upstream` from `research`. If they become
  runnable, that is a separate sprint with its own evidence.
- Turning the manual into a general programming course. It teaches *this* language on
  *this* runtime.
