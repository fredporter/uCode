---
name: gridcore-page
lane: ucode
owner: uCode
version: 0.0.0
description: "Apply the Gridcore page rule for Mode 1 terminal and Mode 7 teletext — smart-TV fill, side-by-side traditional pages, toolbars above and below, markdown column library pages, and shared graphics with only the text cell changing. Use when building or reviewing a Gridcore page."
tier: deterministic
task: apply-gridcore-page
max_input: 6000
output: page-rule-review
escalate_on: register-or-display-rule-fail
---

Moved from MarkSmith to uCode on 2 January 2027. MarkSmith still owns `docs/GRIDCORE-PAGE-RULE.md`.

# Gridcore page

Read MarkSmith `docs/GRIDCORE-PAGE-RULE.md` and `docs/USX-DISPLAY-RULE.md`
before building a Gridcore page. uCode owns page-content skills
(`teletext-page`, `teletext-graphics`, `gridcore-recipe`) and this page
rule. Copyable recipes:
`frontend-vue/src/recipes/copy/teletext-mode7.md` and
`frontend-vue/src/recipes/copy/terminal-ansi.md`.

## Apply

1. The page is Mode 1 (terminal) or Mode 7 (teletext).
2. Mode 1 uses the square text cell (8×8) and Press Start 2P.
   Mode 7 uses the tall text cell (12×20) and Bedstead.
3. Teletext fills modern smart-TV sized outputs. Traditional 40×25 pages
   sit side by side so those screens are filled. Toolbars sit above and
   below the panels and fill the remaining space as needed.
4. Markdown renders as teletext library pages in column format.
5. Graphic blocks, sprites, glyphs, layers, and similar objects exist the
   same way in both modes. Only the grid cell size differs, and that
   difference is for the text layout.
6. Host chrome around the canvas follows USX Recipe. Root the canvas in
   `.gridcore-surface`. Use `--gridcore-*` tokens. `--usx-*` never reads
   `--gridcore-*`.
7. Font size across viewports is standardised. User settings keep font and
   icon size plus/minus. Light and dark switcher stays. Inter, Merriweather,
   and JetBrains Mono stay on Prose chrome; Mode 1 / Mode 7 text keeps its
   Gridcore face.
8. When the page is how a person opens published markdown, click-flow is
   catalogue, then document, then edit (`docs/USX-CLICK-FLOW.md`).

## Verify

```sh
python3 skills/usx-recipe/scripts/check_page_skills.py
```

Then open `/ucode?tab=terminal` and `/ucode?tab=teletext` on the running
hub. Check a narrow width, a side-by-side width, and a smart-TV sized
viewport, in light and dark. Confirm Bedstead on Mode 7 and Press Start 2P
on Mode 1. Record the mode, viewport, and any failed check.
