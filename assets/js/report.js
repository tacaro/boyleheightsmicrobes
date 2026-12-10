/* Report page: render report.md and build the table of contents. */
(function () {
  "use strict";

  const article = document.getElementById("report");
  const toc = document.getElementById("toc");

  function slugify(text) {
    return text.toLowerCase()
      .replace(/[“”"'’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
  }

  fetch("report.md", { cache: "no-cache" }) // revalidate so edits show up right after a push
    .then((r) => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    })
    .then((md) => {
      article.innerHTML = marked.parse(md);

      // The H1 is shown in the hero.
      const h1 = article.querySelector("h1");
      if (h1) {
        document.getElementById("report-title").textContent = h1.textContent;
      }

      // External links open in a new tab.
      article.querySelectorAll('a[href^="http"]').forEach((a) => {
        a.target = "_blank";
        a.rel = "noopener";
      });

      // Table of contents from H2s.
      const used = new Set();
      const heads = [...article.querySelectorAll("h2")];
      heads.forEach((h) => {
        let id = slugify(h.textContent) || "section";
        while (used.has(id)) id += "-x";
        used.add(id);
        h.id = id;
        const li = document.createElement("li");
        li.innerHTML = `<a href="#${id}"></a>`;
        li.firstChild.textContent = h.textContent;
        toc.appendChild(li);
      });

      // Highlight the section in view.
      const links = new Map([...toc.querySelectorAll("a")].map((a) => [a.getAttribute("href").slice(1), a]));
      let current = null;
      const setActive = (id) => {
        if (id === current) return;
        current = id;
        links.forEach((a, key) => a.classList.toggle("is-active", key === id));
      };
      const onScroll = () => {
        const offset = 120;
        let active = heads[0] && heads[0].id;
        for (const h of heads) {
          if (h.getBoundingClientRect().top - offset <= 0) active = h.id;
        }
        setActive(active);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();

      if (location.hash) {
        const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (target) target.scrollIntoView();
      }
    })
    .catch((err) => {
      article.innerHTML = `<div class="report-error"><strong>Could not load the report.</strong>
        <p>If you opened this file directly from disk, serve the folder instead:
        <code>python3 -m http.server</code>, then visit <code>http://localhost:8000</code>.</p>
        <p class="muted">${String(err && err.message).replace(/</g, "&lt;")}</p></div>`;
    });
})();
