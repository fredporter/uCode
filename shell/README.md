# uCode app shell

The shell is the browser chrome around uCode's own render surfaces: a header and
section navigation, a host for the five tabs that `@udos/viewport-renderer`
draws, a library browser over `library/catalogue.json`, and an About page that
states the boundary.

It is **static**: plain ES modules, one stylesheet, no bundler, no framework and
no network calls. That keeps it honest about what uCode is — a runtime and render
repo — while giving the surfaces a place to live.

## Run it

Serve the **repository root**, not this directory, because the shell reads
`packages/` and `library/` by relative path:

```bash
python3 -m http.server 8080 --directory .        # then open /shell/
npm run serve:embed                              # the existing embed server, for bundles only
```

Under uCore, `Engineering → Approvals` starts a preview that serves the repository
root with `shell/index.html` as the entry document (`repo-shell` strategy).

Build the render bundle first — `packages/*/dist` is ignored by git:

```bash
npm --workspace @udos/viewport-renderer run build
```

Without it the Display section says so and shows the command; the shell still
works.

## What is here

| Path | Role |
| --- | --- |
| `index.html` | the shell document: header, nav, status, main, footer |
| `src/app.js` | hash routing (`#/display`, `#/library`, `#/about`), nav, status, keys `1`-`3` |
| `src/views/display.js` | mounts `TabHost` from the renderer bundle, or explains its absence |
| `src/views/library.js` | filters and details `library/catalogue.json` |
| `src/views/about.js` | what the shell is, and what it deliberately is not |
| `src/lib/renderer.js` | loads the bundle once, on demand |
| `src/shell.css` | the chrome; dark by default |

## Boundary

The shell is chrome and nothing else:

- it does not import Python, run programs or own a terminal protocol — the
  terminal is a **render surface**;
- it does not copy or cache the catalogue; it reads the repository's file;
- it does not introduce a framework dependency or a build step into uCode.

Runtime ownership still sits in `runtimes/`, `ucode_runtime/` and `programs/`, and
the desktop remains uCore's job.
