const CATALOGUE_URL = "../library/catalogue.json";

/** Library: the repository's own title catalogue, read on demand. */
export function createLibraryView() {
  const wrap = document.createElement("section");
  wrap.className = "view";
  wrap.innerHTML = `
    <header class="view__head">
      <h1>Library</h1>
      <p>Titles from <code>library/catalogue.json</code> — the same file the
      runtime and tooling read. Nothing is downloaded.</p>
    </header>
    <div class="library">
      <div class="view__panel">
        <input class="library__search" type="search" placeholder="Filter titles…" aria-label="Filter titles" />
        <ul class="library__list" id="library-list"></ul>
      </div>
      <div class="view__panel library__detail" id="library-detail">
        <p class="shell__empty">Choose a title.</p>
      </div>
    </div>`;

  const list = wrap.querySelector("#library-list");
  const detail = wrap.querySelector("#library-detail");
  const search = wrap.querySelector(".library__search");
  let titles = [];
  let selected = null;

  const matches = () => {
    const needle = (search.value || "").trim().toLowerCase();
    if (!needle) return titles;
    return titles.filter((entry) =>
      [entry.id, entry.title, entry.platform, entry.runtime, entry.summary]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    );
  };

  function renderList() {
    const shown = matches();
    list.replaceChildren(
      ...shown.map((entry) => {
        const li = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "library__item";
        button.textContent = entry.title || entry.id;
        button.setAttribute("aria-current", String(entry.id === selected?.id));
        const meta = document.createElement("small");
        meta.textContent = [entry.platform, entry.runtime].filter(Boolean).join(" · ");
        button.appendChild(meta);
        button.addEventListener("click", () => {
          selected = entry;
          renderList();
          renderDetail();
        });
        li.appendChild(button);
        return li;
      }),
    );
    if (!shown.length) {
      list.innerHTML = `<li class="shell__empty">No titles match that filter.</li>`;
    }
  }

  function renderDetail() {
    if (!selected) {
      detail.innerHTML = `<p class="shell__empty">Choose a title.</p>`;
      return;
    }
    const entry = selected;
    const tags = [
      entry.status ? `<span class="library__tag" data-status="${entry.status}">${entry.status}</span>` : "",
      ...(entry.skins || []).map((skin) => `<span class="library__tag">${skin}</span>`),
    ].join("");
    detail.innerHTML = `
      <h2>${entry.title || entry.id}</h2>
      <p>${entry.summary || ""}</p>
      <div>${tags}</div>
      <dl>
        <dt>id</dt><dd>${entry.id}</dd>
        <dt>year</dt><dd>${entry.year ?? "—"}</dd>
        <dt>platform</dt><dd>${entry.platform || "—"}</dd>
        <dt>runtime</dt><dd>${entry.runtime || "—"}</dd>
        <dt>entry</dt><dd>${entry.entry || "—"}</dd>
        <dt>evidence</dt><dd>${entry.evidence || "—"}</dd>
      </dl>`;
  }

  search.addEventListener("input", renderList);

  fetch(CATALOGUE_URL, { headers: { accept: "application/json" } })
    .then((response) => {
      if (!response.ok) throw new Error(`catalogue returned ${response.status}`);
      return response.json();
    })
    .then((data) => {
      titles = Array.isArray(data.titles) ? data.titles : [];
      if (titles.length) selected = titles[0];
      renderList();
      renderDetail();
      document.dispatchEvent(
        new CustomEvent("ucode:catalogue", { detail: { count: titles.length, format: data.format } }),
      );
    })
    .catch((error) => {
      detail.innerHTML = `<div class="view__notice"><p>Could not read the catalogue.</p><pre>${String(error)}</pre></div>`;
      document.dispatchEvent(new CustomEvent("ucode:catalogue", { detail: { count: 0, error: String(error) } }));
    });

  return {
    element: wrap,
    destroy() {
      search.removeEventListener("input", renderList);
    },
  };
}
