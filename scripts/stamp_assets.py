#!/usr/bin/env python3
"""Add a content hash to every local CSS/JS link in the site's HTML pages.

    <link rel="stylesheet" href="assets/css/style.css?v=1a2b3c4d">

GitHub Pages tells browsers to cache files for 10 minutes. Without a version,
visitors can get a fresh page with a stale stylesheet. The hash changes only
when the file changes, so browsers fetch a new copy exactly when needed.

Run before committing, from the repo root:
    python3 scripts/stamp_assets.py
"""

import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSET_REF = re.compile(r'(?P<attr>href|src)="(?P<path>assets/[^"?#]+\.(?:css|js))(?:\?v=[^"]*)?"')


def file_hash(path, cache={}):
    if path not in cache:
        cache[path] = hashlib.sha1((ROOT / path).read_bytes()).hexdigest()[:8]
    return cache[path]


def main():
    changed = []
    for page in sorted(ROOT.glob("*.html")):
        text = page.read_text()

        def stamp(m):
            path = m["path"]
            if not (ROOT / path).exists():
                raise SystemExit(f"{page.name}: missing {path}")
            return f'{m["attr"]}="{path}?v={file_hash(path)}"'

        new = ASSET_REF.sub(stamp, text)
        if new != text:
            page.write_text(new)
            changed.append(page.name)
    print("updated: " + ", ".join(changed) if changed else "all asset links already current")


if __name__ == "__main__":
    main()
