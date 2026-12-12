# uCode — agent contract

The workspace contract at `/Users/fredbook/Code/AGENTS.md` governs everything here.
Read it first; it wins where this file is silent.

## One branch, one checkout

- Work on `main`, in the primary checkout `/Users/fredbook/Code/uCode`.
- **No** `codex/*`, `sprint/*`, `feat/*`, `fix/*` branches and **no git worktrees** for
  a UI tweak, fix or experiment. `git worktree list` should show one entry.
- `git pull --rebase --autostash`, then `git status`, before touching anything.
- Commit and push in the same session. Never amend, rebase or force-push a commit you
  did not author in this session.

## Where things live

- `packages/gridcore/` is the grid authority: the layer lattice (`src/layers/`), the
  dot/teletext primitives and the character catalogue. `layers/layer-grid.ts` owns the
  pinned 80 × 96 sub-cell grid — do not redefine those numbers locally.
- `seeds/gridcore/` is the single home for seed assets; run
  `python3 scripts/check_seed_assets.py` if you add or move one.
- Teletext art and the Rust engine live in `uCodePlus`, not here.

## Verify before pushing

    cd /Users/fredbook/Code/uCode && python3 scripts/check_docs_drift.py
    cd /Users/fredbook/Code/uCode && python3 -m pytest tests/test_docs_drift.py -q
    cd packages/gridcore && npx tsc --noEmit
    cd packages/gridcore && npx vitest run
    cd /Users/fredbook/Code/uCode && npm test
