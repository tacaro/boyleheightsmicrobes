/* Report page: render report.md and build the table of contents. */
(function () {
  "use strict";

  const article = document.getElementById("report");
  const toc = document.getElementById("toc");
  const imageViewer = document.getElementById("image-viewer");
  const viewerImage = imageViewer.querySelector("img");
  const viewerCaption = imageViewer.querySelector("p");

  // Prefer project figures when they correspond to a markdown figure; all other
  // references keep their embedded markdown image as a fallback.
  const localFigures = {
    image2: "assets/figures/LLAR_E_coli_by_year.png",
    image4: "assets/figures/microscopy.jpg"
  };

  function preferLocalFigures(markdown) {
    Object.entries(localFigures).forEach(([reference, source]) => {
      const definition = new RegExp("^\\[" + reference + "\\]:.*$", "m");
      markdown = markdown.replace(definition, "[" + reference + "]: " + source);
    });
    return markdown;
  }

  function enableImageViewer() {
    document.querySelectorAll(".report img, .hero__figure img").forEach((image) => {
      image.classList.add("report-image");
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.setAttribute("aria-label", "Open image larger");

      const open = () => {
        viewerImage.src = image.currentSrc || image.src;
        viewerImage.alt = image.alt || "Enlarged report image";
        const caption = image.closest("figure")?.querySelector("figcaption")?.textContent || image.alt;
        viewerCaption.textContent = caption || "";
        imageViewer.showModal();
      };

      image.addEventListener("click", open);
      image.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
    });
  }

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
      article.innerHTML = marked.parse(preferLocalFigures(md));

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

      enableImageViewer();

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
