/**
 * uCode app shell — chrome, routing and status around the repository's own
 * render surfaces. Static by design: no bundler, no framework, no network.
 */
import { createDisplayView } from "./views/display.js";
import { createLibraryView } from "./views/library.js";
import { createAboutView } from "./views/about.js";

const ROUTES = [
  { id: "display", label: "Display", build: () => createDisplayView() },
  { id: "library", label: "Library", build: () => createLibraryView() },
  { id: "about", label: "About", build: () => createAboutView(state) },
];

const state = { renderer: "unknown", catalogueFormat: null, catalogueCount: null };

const nav = document.getElementById("nav");
const main = document.getElementById("main");
const status = document.getElementById("status");
const footRight = document.getElementById("foot-right");

let current = null;

function setStatus(text, tone) {
  status.textContent = text;
  if (tone) status.dataset.tone = tone;
  else delete status.dataset.tone;
}

function routeId() {
  const id = (window.location.hash || "#/display").replace(/^#\/?/, "").split("?")[0];
  return ROUTES.some((route) => route.id === id) ? id : "display";
}

function renderNav(active) {
  nav.replaceChildren(
    ...ROUTES.map((route, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = route.label;
      button.title = `${route.label} (${index + 1})`;
      if (route.id === active) button.setAttribute("aria-current", "page");
      button.addEventListener("click", () => {
        window.location.hash = `#/${route.id}`;
      });
      return button;
    }),
  );
}

function mount() {
  const id = routeId();
  if (current) {
    current.view.destroy?.();
    current.view.element.remove?.();
  }
  const route = ROUTES.find((entry) => entry.id === id) || ROUTES[0];
  const view = route.build();
  main.replaceChildren(view.element);
  current = { id: route.id, view };
  renderNav(route.id);
  setStatus(`${route.label.toLowerCase()} · ready`);
  document.title = `uCode — ${route.label}`;
}

window.addEventListener("hashchange", mount);

document.addEventListener("ucode:renderer", (event) => {
  const ready = Boolean(event.detail?.ready);
  state.renderer = ready ? "ready" : "missing";
  setStatus(ready ? "renderer ready" : "renderer not built", ready ? "ok" : "warn");
});

document.addEventListener("ucode:catalogue", (event) => {
  state.catalogueFormat = event.detail?.format || null;
  state.catalogueCount = event.detail?.count ?? null;
  footRight.textContent = event.detail?.error
    ? "catalogue unavailable"
    : `${state.catalogueCount ?? 0} titles · ${state.catalogueFormat ?? "catalogue"}`;
});

window.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
  const index = Number(event.key);
  if (Number.isInteger(index) && index >= 1 && index <= ROUTES.length) {
    window.location.hash = `#/${ROUTES[index - 1].id}`;
  }
});

footRight.textContent = "no catalogue read yet";
if (!window.location.hash) window.location.hash = "#/display";
mount();
