import { RENDERER_BUILD_COMMAND, loadRenderer } from "../lib/renderer.js";

/** Display host: the five uCode surfaces, drawn by the renderer itself. */
export function createDisplayView() {
  const wrap = document.createElement("section");
  wrap.className = "view";
  wrap.innerHTML = `
    <header class="view__head">
      <h1>Display</h1>
      <p>Terminal, teletext, pixel, grid and layer surfaces from
      <code>@udos/viewport-renderer</code>, hosted by the shell.</p>
    </header>
    <div class="view__panel">
      <div class="view__host" id="display-host"></div>
      <p class="view__keys">Terminal: one unified PTY — type shell commands, or <kbd>basic</kbd> / <kbd>bbcbasic</kbd> for BBC BASIC (<kbd>QUIT</kbd> returns). Local mode: <kbd>HELP</kbd>, <kbd>CEEFAX</kbd>,
      <kbd>GRID SET 10 10 X</kbd>. Teletext: number keys 0-9, <kbd>ESC</kbd> back. Pixel/Grid/Layer canvases are keyboard-editable when focused: arrows move the cursor, <kbd>Enter</kbd> applies the tool, typing places a grapheme (Grid), <kbd>Delete</kbd> erases, <kbd>Ctrl+Z</kbd>/<kbd>Ctrl+Y</kbd> undo/redo, <kbd>+</kbd>/<kbd>-</kbd> zoom. Save downloads <code>ucode-project.json</code>; Load opens a project file.</p>
    </div>`;

  const host = wrap.querySelector("#display-host");
  let tabHost = null;
  let destroyed = false;

  loadRenderer().then((renderer) => {
    if (destroyed || !host) return;
    if (!renderer?.TabHost) {
      host.innerHTML = `
        <div class="view__notice">
          <p><strong>The render bundle is not built yet.</strong></p>
          <p>Run <code>${RENDERER_BUILD_COMMAND}</code> at the repository root, then reload.</p>
        </div>`;
      document.dispatchEvent(new CustomEvent("ucode:renderer", { detail: { ready: false } }));
      return;
    }
    try {
      tabHost = new renderer.TabHost({ target: host, width: 960, height: 600 });
      document.dispatchEvent(new CustomEvent("ucode:renderer", { detail: { ready: true } }));
    } catch (error) {
      host.innerHTML = `<div class="view__notice"><p>Renderer failed to start:</p><pre>${String(error)}</pre></div>`;
      document.dispatchEvent(new CustomEvent("ucode:renderer", { detail: { ready: false } }));
    }
  });

  return {
    element: wrap,
    destroy() {
      destroyed = true;
      tabHost = null;
      host?.replaceChildren();
    },
  };
}
