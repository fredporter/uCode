import { RENDERER_BUILD_COMMAND, rendererReady } from "../lib/renderer.js";

/** About: what this shell is, and what it can and cannot reach. */
export function createAboutView(state) {
  const wrap = document.createElement("section");
  wrap.className = "view";
  wrap.innerHTML = `
    <header class="view__head">
      <h1>About this shell</h1>
      <p>The shell hosts uCode's own render surfaces. It is chrome, not a runtime:
      the interpreter, the library and the tooling stay in Python and in
      <code>packages/</code>.</p>
    </header>
    <div class="view__panel">
      <dl class="library__detail">
        <dt>surface</dt><dd>static ES modules, no build step</dd>
        <dt>renderer</dt><dd id="about-renderer"></dd>
        <dt>catalogue</dt><dd id="about-catalogue"></dd>
        <dt>runtime</dt><dd>Python entry points stay outside the shell (CLI, bridges)</dd>
        <dt>boundary</dt><dd>uCode owns runtime packages and render targets; uCore hosts the desktop</dd>
      </dl>
      <p class="view__keys">Build the render bundle with <code>${RENDERER_BUILD_COMMAND}</code>.</p>
    </div>`;

  const renderer = wrap.querySelector("#about-renderer");
  renderer.textContent = rendererReady() ? "loaded" : "not built yet";
  const catalogue = wrap.querySelector("#about-catalogue");
  catalogue.textContent = state.catalogueFormat
    ? `${state.catalogueFormat} · ${state.catalogueCount ?? 0} titles`
    : "not read yet";

  return { element: wrap, destroy() {} };
}
