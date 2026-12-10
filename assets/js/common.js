/* Shared helpers for the Bacteria browser and the map. */
(function () {
  "use strict";

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];
  const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };

  let dataPromise = null;

  function loadData() {
    if (!dataPromise) {
      dataPromise = fetch("data/samples.json", { cache: "no-cache" }) // revalidate after rebuilds
        .then((r) => {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        })
        .then((d) => {
          d.byId = Object.fromEntries(d.samples.map((s) => [s.id, s]));
          return d;
        });
    }
    return dataPromise;
  }

  function parseDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return { y, m, d };
  }
  function fmtDate(iso) {
    const { y, m, d } = parseDate(iso);
    return `${MONTHS[m - 1]} ${d}, ${y}`;
  }
  function fmtDateLong(iso) {
    const { y, m, d } = parseDate(iso);
    return `${MONTHS_LONG[m - 1]} ${d}, ${y}`;
  }
  function fmtDay(day) {
    return `Day ${day} after the fire started`;
  }

  /** 2.3e8 -> "2.3 × 10⁸" (plain text, superscript digits). */
  function fmtSci(x, digits = 2) {
    if (x == null || !isFinite(x)) return "—";
    if (x === 0) return "0";
    const e = Math.floor(Math.log10(Math.abs(x)));
    const m = x / Math.pow(10, e);
    const ms = m.toFixed(digits - 1).replace(/\.0+$/, "");
    const es = String(e).split("").map((c) => SUP[c]).join("");
    return `${ms} × 10${es}`;
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function siteDot(site, color) {
    return `<span class="site-dot site-dot--${esc(site)}" style="background:${esc(color)}" aria-hidden="true"></span>`;
  }

  function statsHTML(s) {
    const cells = s.cells_per_ml != null
      ? `${fmtSci(s.cells_per_ml)}<small>± ${fmtSci(s.cells_per_ml_se)} (SE), by microscopy</small>`
      : `—<small>No cell count for this sample</small>`;
    return `<dl class="stats">
      <div class="stat"><dt>Bacteria per mL</dt><dd>${cells}</dd></div>
    </dl>`;
  }

  function kronaHTML(s) {
    if (!s.krona) {
      return `<div class="krona-frame krona-frame--empty"><div class="krona-empty">
        <strong>Not sequenced</strong>
        <span>This sample was imaged by microscopy but its DNA was not sequenced, so there is no community profile.</span>
      </div></div>`;
    }
    return `<div class="krona-frame">
      <iframe src="${esc(s.krona)}" title="Krona chart of the bacterial community in sample ${esc(s.id)}" loading="lazy"></iframe>
    </div>`;
  }

  const KRONA_HELP = "Community composition from DNA sequencing (SingleM, GTDB taxonomy). " +
    "Click a wedge to zoom in; click the center to zoom back out.";

  function micrographHTML(s) {
    if (!s.image) {
      return `<div class="micrograph--empty">No microscopy image for this sample.</div>`;
    }
    const im = s.image;
    const note = im.note ? ` ${esc(im.note)}` : "";
    return `<figure class="micrograph">
      <button type="button" data-lightbox="${esc(im.src)}" data-caption="Sample ${esc(s.id)}: ${esc(im.source_file)}"
              aria-label="Enlarge micrograph of sample ${esc(s.id)}">
        <img src="${esc(im.src)}" alt="Fluorescence micrograph of DNA-stained cells in sample ${esc(s.id)}" loading="lazy">
      </button>
      <figcaption>Representative field (image ${im.index} of ${im.of}). Cells stained with SYBR Gold; scale bar 30 µm.
        Brightness scaled identically for all samples.${note}</figcaption>
    </figure>`;
  }

  /* One shared lightbox for micrographs. */
  function setupLightbox() {
    const dlg = document.createElement("dialog");
    dlg.className = "lightbox";
    dlg.innerHTML = `<button class="lightbox__close" type="button" aria-label="Close">×</button><img alt=""><p></p>`;
    document.body.appendChild(dlg);
    const img = dlg.querySelector("img");
    const cap = dlg.querySelector("p");
    dlg.querySelector(".lightbox__close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-lightbox]");
      if (!btn) return;
      img.src = btn.dataset.lightbox;
      img.alt = btn.querySelector("img")?.alt || "";
      cap.textContent = btn.dataset.caption || "";
      dlg.showModal();
    });
  }

  function loadError(el, err) {
    el.innerHTML = `<div class="report-error"><strong>Could not load the data.</strong>
      <p>If you opened this file directly from disk, serve the folder instead:
      <code>python3 -m http.server</code>, then visit <code>http://localhost:8000</code>.</p>
      <p class="muted">${esc(err && err.message)}</p></div>`;
  }

  window.BH = {
    loadData, fmtDate, fmtDateLong, fmtDay, fmtSci, esc, siteDot,
    statsHTML, kronaHTML, micrographHTML, KRONA_HELP, setupLightbox, loadError,
  };
})();
