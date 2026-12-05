/* Interactive map: four sample sites; selecting one shows its Krona chart and a
   micrograph, with a date menu when a site was sampled more than once.
   URL hash = sample id (e.g. #L5). */
(function () {
  "use strict";
  const { loadData, fmtDate, fmtDateLong, fmtDay, esc, siteDot, statsHTML, kronaHTML,
    micrographHTML, KRONA_HELP, setupLightbox, loadError } = window.BH;

  const SITE_ORDER = ["upstream", "spout", "downstream", "warehouse"];
  const LABEL_SIDE = { upstream: "left", spout: "right", downstream: "right", warehouse: "right" };

  const panel = document.getElementById("panel");
  const narrow = () => window.matchMedia("(max-width: 860px)").matches;

  let data, bySite, map, markers = {}, currentSite = null;

  setupLightbox();

  loadData().then((d) => {
    data = d;
    bySite = {};
    for (const k of SITE_ORDER) {
      bySite[k] = d.samples.filter((s) => s.site === k)
        .sort((a, b) => a.date.localeCompare(b.date) || a.num - b.num);
    }
    initMap();
    route({ initial: true });
    window.addEventListener("hashchange", () => route({}));
  }).catch((err) => loadError(panel.firstElementChild, err));

  function route({ initial }) {
    const id = location.hash.slice(1);
    const s = data.byId[id];
    if (s) selectSite(s.site, s.id, { fromHash: true });
    else if (SITE_ORDER.includes(id)) selectSite(id, null, { fromHash: true });
    else showOverview({ fromHash: !initial });
  }

  /* ---------------------------------------------------------------- map */

  function initMap() {
    map = L.map("map", { minZoom: 12, maxZoom: 19, zoomSnap: 0.5 });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');

    // OpenStreetMap tiles; the default layer is shown desaturated (CSS) for a light look.
    const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
    const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
    const muted = L.tileLayer(OSM_URL, { maxZoom: 19, attribution: OSM_ATTR, className: "tiles-muted" });
    const color = L.tileLayer(OSM_URL, { maxZoom: 19, attribution: OSM_ATTR });
    muted.addTo(map);
    L.control.layers({ "OpenStreetMap (muted)": muted, "OpenStreetMap (color)": color }, null, { position: "topright" }).addTo(map);
    L.control.scale({ position: "bottomright" }).addTo(map);

    const drain = L.polyline(data.drain_path, {
      color: "#005be7", weight: 3, opacity: 0.9, dashArray: "7 6", lineCap: "round",
    }).addTo(map);
    drain.bindTooltip("Storm drain route from the warehouse to the river (approximate)", {
      sticky: true, className: "drain-label",
    });

    for (const k of SITE_ORDER) {
      const site = data.sites[k];
      const icon = L.divIcon({
        className: "site-marker",
        html: `<span class="pin pin--${k}" style="background:${site.color}"></span>`,
        iconSize: [18, 18], iconAnchor: [9, 9],
      });
      const m = L.marker([site.lat, site.lon], {
        icon, title: `${site.label}: ${bySite[k].length} sample${bySite[k].length === 1 ? "" : "s"}`,
        alt: site.label, keyboard: true, riseOnHover: true,
      }).addTo(map);
      const side = LABEL_SIDE[k];
      m.bindTooltip(site.label, {
        permanent: true, direction: side, offset: [side === "left" ? -12 : 12, 0],
        className: "site-label",
      });
      m.on("click", () => selectSite(k));
      markers[k] = m;
    }

    const legend = L.control({ position: "bottomleft" });
    legend.onAdd = () => {
      const div = L.DomUtil.create("div", "map-legend");
      div.innerHTML = `<h4>Sample sites</h4><ul>${SITE_ORDER.map((k) =>
        `<li>${siteDot(k, data.sites[k].color)}${esc(data.sites[k].label)}</li>`).join("")}
        <li><span class="line" aria-hidden="true"></span>Storm drain (approx.)</li></ul>`;
      L.DomEvent.disableClickPropagation(div);
      return div;
    };
    legend.addTo(map);

    fitAll();
    window.addEventListener("resize", () => map.invalidateSize());
  }

  function fitAll() {
    const pts = SITE_ORDER.map((k) => [data.sites[k].lat, data.sites[k].lon]).concat(data.drain_path);
    map.fitBounds(L.latLngBounds(pts), { padding: [48, 48] });
  }

  function highlight(site) {
    for (const [k, m] of Object.entries(markers)) {
      const el = m.getElement();
      if (el) el.classList.toggle("is-selected", k === site);
      m.setZIndexOffset(k === site ? 1000 : 0);
    }
  }

  /* ---------------------------------------------------------------- panel */

  function showOverview({ fromHash } = {}) {
    currentSite = null;
    highlight(null);
    if (!fromHash) history.replaceState(null, "", location.pathname);
    document.title = "Map · Boyle Heights Microbes";
    panel.innerHTML = `<div class="panel__inner">
      <header>
        <div class="eyebrow">Sample sites</div>
        <h2>Where we sampled</h2>
        <p class="panel__desc">Firefighting water from the Lineage warehouse ran through storm drains and into the LA River at the spout.
          Select a site on the map or below to see its bacteria and a micrograph.</p>
      </header>
      <ul class="site-picker">
        ${SITE_ORDER.map((k) => {
          const site = data.sites[k], n = bySite[k].length;
          return `<li><button type="button" data-site="${k}">
            ${siteDot(k, site.color)}
            <strong>${esc(site.label)}</strong>
            <span class="count">${n} sample${n === 1 ? "" : "s"}</span>
            <span class="muted">${esc(site.description)}</span>
          </button></li>`;
        }).join("")}
      </ul>
    </div>`;
    panel.querySelectorAll("[data-site]").forEach((b) =>
      b.addEventListener("click", () => selectSite(b.dataset.site)));
    panel.scrollTop = 0;
  }

  function selectSite(siteKey, sampleId, { fromHash } = {}) {
    const site = data.sites[siteKey];
    const samples = bySite[siteKey];
    const sample = samples.find((s) => s.id === sampleId) || samples.find((s) => s.krona) || samples[0];
    const siteChanged = currentSite !== siteKey;
    currentSite = siteKey;
    highlight(siteKey);

    if (siteChanged) {
      map.panInside([site.lat, site.lon], { padding: [60, 60] });
      const picker = samples.length > 1
        ? `<label for="date-select">Sampling date · ${samples.length} samples</label>
           <select id="date-select">${samples.map((s) =>
             `<option value="${s.id}">${fmtDate(s.date)} · day ${s.day} · ${s.id}${s.krona ? "" : " (not sequenced)"}</option>`).join("")}
           </select>`
        : `<span class="label">Sampling date</span><div class="single">${fmtDateLong(sample.date)} · day ${sample.day} · ${sample.id}</div>`;
      panel.innerHTML = `<div class="panel__inner">
        <button type="button" class="back-link" id="back">← All sites</button>
        <header>
          <div class="eyebrow">Sample site</div>
          <h2>${siteDot(siteKey, site.color)}${esc(site.label)}</h2>
          <p class="panel__desc">${esc(site.description)}</p>
        </header>
        <div class="date-select">${picker}</div>
        <div id="sample-detail" class="sample-detail"></div>
      </div>`;
      panel.querySelector("#back").addEventListener("click", () => showOverview());
      const sel = panel.querySelector("#date-select");
      if (sel) sel.addEventListener("change", () => showSample(data.byId[sel.value]));
      panel.scrollTop = 0;
      if (narrow() && !fromHash) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    showSample(sample, { fromHash });
  }

  function showSample(s, { fromHash } = {}) {
    const sel = panel.querySelector("#date-select");
    if (sel) sel.value = s.id;
    if (!fromHash) history.replaceState(null, "", "#" + s.id);
    document.title = `${data.sites[s.site].label}, ${fmtDate(s.date)} · Map · Boyle Heights Microbes`;
    panel.querySelector("#sample-detail").innerHTML = `
      <p class="sample-meta">Sample ${s.id}. ${fmtDay(s.day)}.${s.note ? " " + esc(s.note) : ""}</p>
      ${statsHTML(s)}
      <section>
        <h3>Bacterial community</h3>
        ${kronaHTML(s)}
        ${s.krona ? `<p class="krona-help">${KRONA_HELP} <a href="${esc(s.krona)}" target="_blank" rel="noopener">Open full screen ↗</a></p>` : ""}
      </section>
      <section>
        <h3>Microscopy</h3>
        ${micrographHTML(s)}
      </section>
      <div class="open-links"><a href="browser.html#${s.id}">Open in the Bacteria browser →</a></div>`;
  }
})();
