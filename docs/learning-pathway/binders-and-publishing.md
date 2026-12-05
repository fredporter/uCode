# Binders And Publishing

## Purpose

Explain the active family model for binders and publishing in v2.

## Binder Rule

A binder is the durable identity that groups related work.

Think of it like this:

- workspace tells you where something lives
- binder tells you what project, topic, or outcome it belongs to
- workflow advances it in bounded steps
- compile packages it into canonical release artifacts

## Vault History And Archive Exercise

Your personal User Vault is one Git repository. Shared and Public can each
contain several independent vault repositories. Global knowledge is one
Wizard-maintained repository installed in Public. It holds shared seed data
and the Sonic device catalogue. Read product guides and learning material in
the separate **Documentation** library, which indexes the source repositories.

This exercise teaches the uDOS way with a disposable, fixture-only Binder.
Never practise on your real Vault (`~/Vault`): uFlow owns execution and
grants for user data, and a lesson must not operate on real user data.

### The map first

- **One personal Vault** — your single Git-backed User Vault (`~/Vault`).
  Personal documents, Binders and drafts live here.
- **Many Shared and Public vaults** — `~/Shared` and `~/Public` can each
  contain several independent Git-backed vault repositories for collaborative
  or published material. Each is its own repository with its own history.
- **One global-knowledge repository** — a single Wizard-maintained repository
  installed in Public. It owns the shared seed data and the Sonic device
  catalogue (Layer 0 base canon). Sovereign Users layer their own knowledge
  over it; they do not edit the canon directly.
- **Documentation library** — a separate, rebuildable index over the source
  repositories (this lesson lives in uCode and is opened from Documentation).
  It is a reader view, not a vault and not a mirror to publish back to.

### Account baseline

- **Free Gmail + free GitHub.** Onboarding assumes a free Gmail account and
  a free GitHub account. No paid tiers are required for this exercise.
- **Mac-first iCloud option.** On a Mac, iCloud Drive is the natural sealed
  archive destination. On other systems use Google Drive.
- **Private GitHub remote required.** Archiving and publishing require
  GitHub: the archive index lives on a **private** GitHub remote. Without
  GitHub you can commit locally, but you cannot complete archiving or
  publishing.
- **Sealed archive copy.** The iCloud Drive or Google Drive folder holds the
  sealed copy of the archived edition, verified by checksum (below).

### The exercise (fixture data only)

1. **Create a disposable Binder.** Make a throwaway Git repository in a
   temp/fixture directory — not `~/Vault` — and draft a small Binder in it.
   Everything in this exercise happens inside this disposable copy.
2. **Review → verify → accept.** Review the draft as uFlow prepared it,
   verify the content by reading it, then accept an edition. Accepting ties
   the edition to a Git commit: `git add` + `git commit` records exactly
   what was accepted, and uFlow executes it under your grants.
3. **Inspect the diff (Compare).** Compare shows what the draft changed.
   Underneath, Compare is `git diff` (working changes) or
   `git show <commit>` (the accepted edition). Always look before accepting.
4. **Archive.** Tag the accepted edition (`git tag`), push it to the private
   GitHub remote (`git push`), place a sealed copy in a visible iCloud Drive
   or Google Drive folder, and record SHA-256 checksums
   (`shasum -a 256 <file>` on macOS) next to the archive.
5. **Restore into a fresh checkout.** `git clone` the Binder into a new
   disposable location, then verify every restored file against the archived
   checksums. Only after restore is verified may you practise local offload
   (removing the working copy to save space) — never before.
6. **Sync — pending.** `git fetch` / `git pull` / `git push` move commits
   between your checkout and the private remote. Governed, recurring sync
   (schedules, retries, conflict handling across iCloud/Google/Android)
   is **AV-04, pending**. See the pending box below — do not treat scheduled
   sync as working today.

### Which Git operations underlie the uDOS actions

| uDOS action | Git underneath |
|---|---|
| Review / accept an edition | `git status`, `git diff`, then `git add` + `git commit` |
| Compare | `git diff`, `git show <commit>`, `git log` |
| Archive | `git tag`, `git push` to the private GitHub remote, sealed copy + SHA-256 checksums |
| Restore | `git clone` into a fresh checkout, checksum verification |
| Sync | `git fetch` / `git pull` / `git push` (governed recurring sync: **AV-04 pending**) |

### Expected failures and recovery

| Failure | What happens | Recovery |
|---|---|---|
| Offline upload | The commit succeeds locally; the push cannot reach GitHub. Nothing is lost. | Stay offline, keep working locally, and retry `git push` on reconnect. Do not delete the local copy. |
| Conflict | The remote has newer commits; `git push` is rejected or `git pull` conflicts. | Stop. Inspect with `git status` / `git diff`, resolve deliberately, then commit and push. Never force-push over another session's work. |
| Insufficient space | The archive or restore cannot fit on the destination volume. | Abort before sealing. Free space or choose another destination, then re-verify checksums. Do not delete the local copy until a restore is verified. |

### Verified today vs. pending

| Behaviour | Status |
|---|---|
| Local commit, diff/compare, tag, clone/restore, checksum verification | Verified — teach and practise freely on fixture data |
| Private GitHub remote + sealed iCloud/Google Drive archive copy | Verified for manual steps; governed connector behaviour is pending |
| AV-03 connector surfaces (iCloud/Google/Android, stable IDs, duplicate retries, conflict handling, explicit unsupported actions) | **Pending AV-03 acceptance** — fixture contract defined, card still Backlog |
| AV-04 governed recurring sync (Gate A/B grants, restart/sleep/overlap, offline replay, revoked grants, pause/rollback) | **Pending AV-04 acceptance** — card still Backlog |

Until AV-03 and AV-04 are accepted, teach sync and connector behaviour as
pending: describe the intended contract, practise only the manual Git
operations above, and never present scheduled sync as working.

## Publishing Rule

The core rule remains:

- compile creates the canonical artifact
- publish, submit, persist, and execute are downstream outcomes

An approved public release publishes the accepted edition through its
authorized GitHub destination and records the commit.

## Why It Matters In v2

The family now has multiple delivery surfaces:

- Wizard-facing web publishing
- Beacon Activate local library presentation
- macOS web and email publishing
- future sync or CRM side-effects triggered by `uDOS-empire`

Those surfaces may share modules, but they should all respect the same
compile-first rule.

## Ownership Guidance

- canonical binder and workflow semantics belong with `uDOS-core`
- learning guides live in the uCode repositories and appear in the Documentation library
- runtime-specific publishing behavior belongs with the repo that owns that surface

## User-Owned Publishing

The family should still assume user-owned publishing by default:

- the user owns the source material
- the user owns the release decision
- public publishing is not the same thing as submission or approval

## Practical Distinctions

- web output is not the only valid compile outcome
- local library presentation is not the same thing as public publication
- submission is not the same thing as approval
- persistence is not the same thing as reader-facing presentation

## Next Docs

- [Skills Framework tutorial](05-skills-framework.md)
- [Binders and Publishing index entry](../README.md)
