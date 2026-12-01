/**
 * The render surface bundle is a build artifact (the package `dist` folders are
 * ignored by git), so it is loaded on demand and its absence is a state, not an
 * error.
 */
const RENDERER_URL = "../packages/viewport-renderer/dist/index.global.js";

let pending = null;

export function rendererReady() {
  return Boolean(globalThis.uDosViewportRenderer?.TabHost);
}

export function loadRenderer() {
  if (rendererReady()) return Promise.resolve(globalThis.uDosViewportRenderer);
  if (pending) return pending;
  pending = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = RENDERER_URL;
    script.async = true;
    script.onload = () => resolve(rendererReady() ? globalThis.uDosViewportRenderer : null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return pending;
}

export const RENDERER_BUILD_COMMAND =
  "npm --workspace @udos/viewport-renderer run build";
