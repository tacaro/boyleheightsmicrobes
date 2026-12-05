/* Bacteria browser: sample list + Krona viewer. URL hash = sample id (e.g. #L5). */
(function () {
  "use strict";
  const { loadData, fmtDate, fmtDateLong, fmtDay, esc, siteDot, statsHTML, kronaHTML,
    micrographHTML, KRONA_HELP, setupLightbox, loadError } = window.BH;

  const listEl = document.getElementById("sample-list");
  const viewEl = document.getElementById("sample-view");
  const filtersEl = document.getElementById("filters");
  const SITE_ORDER = ["upstream", "spout", "downstream", "warehouse"];

  let data, ordered, filter = "all", currentId = null;

  setupLightbox();

  loadData().then((d) => {
    data = d;
    ordered = [...d.samples].sort((a, b) => a.date.localeCompare(b.date) || a.num - b.num);
    renderFilters();
    renderList();
    const fromHash = location.hash.slice(1);
    const first = ordered.find((s) => s.krona) || ordered[0];
    select(data.byId[fromHash] ? fromHash : first.id, { replace: true });
    window.addEventListener("hashchange", () => {
      const id = location.hash.slice(1);
      if (data.byId[id] && id !== currentId) select(id, { fromHash: true });
    });
  }).catch((err) => loadError(viewEl.firstElementChild, err));

  function renderFilters() {
    const opts = [["all", "All sites", null]].concat(
      SITE_ORDER.map((k) => [k, data.sites[k].label, data.sites[k].color]));
    filtersEl.innerHTML = opts.map(([k, label, color]) =>
      `<button type="button" class="chip" data-filter="${k}" aria-pressed="${k === filter}">
        ${color ? siteDot(k, color) : ""}${esc(label)}</button>`).join("");
    filtersEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b) return;
      filter = b.dataset.filter;
      filtersEl.querySelectorAll("[data-filter]").forEach((x) =>
        x.setAttribute("aria-pressed", String(x.dataset.filter === filter)));
      renderList();
    });
  }

  function visible() {
    return ordered.filter((s) => filter === "all" || s.site === filter);
  }

  function renderList() {
    let html = "", lastDate = null;
    for (const s of visible()) {
      if (s.date !== lastDate) {
        html += `<li class="sample-list__date" aria-hidden="true">${fmtDate(s.date)} · day ${s.day}</li>`;
        lastDate = s.date;
      }
      const site = data.sites[s.site];
      html += `<li><button type="button" class="sample-item" data-id="${s.id}"
          aria-current="${s.id === currentId}" aria-label="${esc(site.label)}, ${fmtDate(s.date)}, sample ${s.id}${s.krona ? "" : ", not sequenced"}">
        ${siteDot(s.site, site.color)}
        <span class="sample-item__title">${esc(site.label)}</span>
        <span class="sample-item__id">${s.id}</span>
        ${s.krona ? "" : `<span class="badge">Not sequenced</span>`}
      </button></li>`;
    }
    listEl.innerHTML = html || `<li class="sample-list__date">No samples</li>`;
  }

  listEl.addEventListener("click", (e) => {
    const b = e.target.closest(".sample-item");
    if (b) select(b.dataset.id);
  });

  listEl.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    step(e.key === "ArrowDown" ? 1 : -1, true);
  });
  document.addEventListener("keydown", (e) => {
    if (e.target !== document.body) return; // don't hijack scrolling or form controls
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      step(e.key === "ArrowDown" ? 1 : -1, false);
    }
  });

  function step(dir, focus) {
    const vis = visible();
    if (!vis.length) return;
    let i = vis.findIndex((s) => s.id === currentId);
    i = i < 0 ? 0 : Math.min(vis.length - 1, Math.max(0, i + dir));
    select(vis[i].id);
    if (focus) listEl.querySelector(`[data-id="${vis[i].id}"]`)?.focus();
  }

  function select(id, opts = {}) {
    currentId = id;
    if (!opts.fromHash) {
      const url = "#" + id;
      opts.replace ? history.replaceState(null, "", url) : history.pushState(null, "", url);
    }
    listEl.querySelectorAll(".sample-item").forEach((b) =>
      b.setAttribute("aria-current", String(b.dataset.id === id)));
    const active = listEl.querySelector(`[data-id="${id}"]`);
    if (active) active.scrollIntoView({ block: "nearest" });
    renderSample(data.byId[id]);
  }

  function renderSample(s) {
    const site = data.sites[s.site];
    const sameSite = ordered.filter((x) => x.site === s.site);
    document.title = `${s.id} · ${site.label}, ${fmtDate(s.date)} · Bacteria browser`;
    viewEl.innerHTML = `<div class="sample-view__inner">
      <header class="sample-head">
        <div>
          <div class="eyebrow">Sample ${s.id}</div>
          <h2>${siteDot(s.site, site.color)}${esc(site.label)} · ${fmtDateLong(s.date)}</h2>
          <p>${fmtDay(s.day)}.${s.note ? " " + esc(s.note) : ""}</p>
        </div>
        ${statsHTML(s)}
      </header>
      <div class="sample-body">
        <div class="krona-col">
          ${kronaHTML(s)}
          ${s.krona ? `<p class="krona-help">${KRONA_HELP} <a href="${esc(s.krona)}" target="_blank" rel="noopener">Open full screen ↗</a></p>` : ""}
        </div>
        <div class="sample-side">
          <section>
            <h3>Microscopy</h3>
            ${micrographHTML(s)}
          </section>
          <section>
            <h3>Site</h3>
            <p class="site-blurb">${esc(site.description)}</p>
            <div class="open-links">
              <a href="map.html#${s.id}">View on map →</a>
              ${sameSite.length > 1 ? `<span class="muted">${sameSite.length} samples from this site</span>` : ""}
            </div>
          </section>
        </div>
      </div>
    </div>`;
    viewEl.scrollTop = 0;
  }
})();
