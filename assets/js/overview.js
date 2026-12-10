/* Render the Brief section of report.md on the overview page. */
(function () {
  "use strict";

  const article = document.getElementById("brief-report");
  fetch("report.md")
    .then((response) => {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.text();
    })
    .then((markdown) => {
      const fullReportMarker = /^## .*Full Report.*$/m;
      const briefStart = markdown.search(/^## \*\*How many bacteria\*\*/m);
      const fullReportStart = markdown.search(fullReportMarker);
      const brief = markdown.slice(briefStart, fullReportStart > briefStart ? fullReportStart : markdown.length);
      article.innerHTML = marked.parse(brief);
      article.querySelectorAll('a[href^="http"]').forEach((link) => {
        link.target = "_blank";
        link.rel = "noopener";
      });
    })
    .catch((error) => {
      article.innerHTML = `<div class="report-error"><strong>Could not load the report overview.</strong><p class="muted">${String(error.message).replace(/</g, "&lt;")}</p></div>`;
    });
})();
