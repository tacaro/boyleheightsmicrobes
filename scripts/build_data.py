#!/usr/bin/env python3
"""Build the site's data file and microscopy images.

Reads
  samples.xlsx                                  sample metadata (one row per L#)
  krona/L#.krona.html                           Krona charts (presence = sequenced)
  <data-root>/cell_density.csv                  cells/mL per microscopy image set
  <data-root>/ECHO/*.jpg, ECHO/props/*.csv      micrographs + per-image cell tables

Writes
  data/samples.json                             everything the pages need
  assets/microscopy/L#.jpg                      one representative micrograph per sample

Usage (from the repo root):
  python3 scripts/build_data.py [--data-root ../boyle_heights_water/data]

Requires: openpyxl, Pillow, numpy.
"""

import argparse
import csv
import datetime as dt
import json
import re
import statistics
from pathlib import Path

import numpy as np
import openpyxl
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

FIRE_START = dt.date(2026, 6, 17)
FIRE_END = dt.date(2026, 6, 24)  # burned for 8 days

# Site locations (WGS84). The drain path is approximate: traced from the
# LA County Flood Control storm drain map (fig_output/sitemap.pdf).
SITES = {
    "upstream": {
        "label": "Upstream",
        "lat": 34.004236, "lon": -118.197976,
        "color": "#00a1b6",
        "description": "LA River, about 150 m northwest (upstream) of the spout.",
    },
    "spout": {
        "label": "Spout",
        "lat": 34.003523, "lon": -118.196173,
        "color": "#e7b800",
        "description": "Where storm drain DDI 0026 empties into the LA River.",
    },
    "downstream": {
        "label": "Downstream",
        "lat": 34.002733, "lon": -118.195395,
        "color": "#fb4e06",
        "description": "LA River, about 100 m southeast (downstream) of the spout.",
    },
    "warehouse": {
        "label": "Warehouse",
        "lat": 34.01537647285969, "lon": -118.19378881514224,
        "color": "#9b1d42",
        "description": "Lineage Logistics cold-storage warehouse, Boyle Heights.",
    },
}

DRAIN_PATH = [
    [34.015376, -118.192417],
    [34.014998, -118.192417], [34.014625, -118.192381], [34.014247, -118.192381],
    [34.013869, -118.192381], [34.013483, -118.192368], [34.012949, -118.192426],
    [34.012642, -118.192525], [34.012282, -118.192594], [34.011918, -118.192649],
    [34.011554, -118.192704], [34.011197, -118.192787], [34.010833, -118.192862],
    [34.010489, -118.192965], [34.010127, -118.193101], [34.009787, -118.193273],
    [34.009458, -118.193463], [34.009126, -118.193637], [34.008794, -118.193806],
    [34.008463, -118.193951], [34.00813, -118.194096], [34.00778, -118.194239],
    [34.007431, -118.194389], [34.007087, -118.194542], [34.006745, -118.194704],
    [34.006396, -118.194843], [34.006045, -118.194986], [34.005695, -118.195142],
    [34.005343, -118.195293], [34.004994, -118.195468], [34.004719, -118.195667],
    [34.004432, -118.195868], [34.00406, -118.196015], [34.003523, -118.196173],
]

# Which microscopy image set (file prefix in ECHO/) belongs to each sample.
# None = no micrographs for that sample.
# Samples left off the site entirely.
EXCLUDED_SAMPLES = {8}

IMAGE_SETS = {
    1: "6-19-100m",
    2: "6-21-sw",
    3: "6-21-100m",
    4: "6-21-150m-upstream",
    5: "6-21-spout",
    6: "6-23-spout",
    7: "6-23-100m",
    9: "6-27-north-pigfeet",
    10: "7-5-100m-10xdil",
    11: "7-5-spout",
    12: "6-21-southend",
    13: "7-2-spout",
    14: "9-8-100m-upstream_starthere",
    15: "9-8-100m-downstream_starthere",
    16: None,
    17: "9-8-spout_starthere",
}

# Force a specific micrograph for a sample, e.g. {3: "6-21-100m_0002_fitc.jpg"}.
# Otherwise one is picked automatically (see pick_representative).
IMAGE_OVERRIDES = {
    3: "6-21-100m_0011_fitc.jpg",
    5: "6-21-spout_0008_fitc.jpg",
    10: "7-5-100m-10xdil_0008_fitc.jpg",
    11: "7-5-spout_0005_fitc.jpg",
    12: "6-21-southend_0007_fitc.jpg",
    14: "9-8-100m-upstream_starthere_0002_fitc.jpg",
    15: "9-8-100m-downstream_starthere_0001_fitc.jpg",
    17: "9-8-spout_starthere_0008_fitc.jpg",
}

# Extra context shown under a micrograph.
IMAGE_NOTES = {
    10: "Sample was diluted 10× before imaging.",
}

# Public-facing replacements for terse field-sheet comments.
NOTE_OVERRIDES = {
    4: "150 m upstream of spout",  # field sheet says 100 m; 150 m is correct
    14: "Post rain 9/7, upstream 150 m, 70mL filtered",  # field sheet says 100 m
    12: "Additional warehouse sample (south end of the warehouse).",
    13: "Additional sample from the spout.",
    16: "Post-rain sample from the spout (trial filtration), 60 mL filtered.",
}

# Fixed display stretch applied identically to every micrograph so that
# brightness stays comparable between samples: out = in * 255 / WHITE_POINT.
WHITE_POINT = 150
IMAGE_WIDTH = 1200


def read_samples(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb.worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h else "" for h in next(rows)]
    idx = {name: i for i, name in enumerate(header)}
    out = []
    for r in rows:
        num = r[idx["sample_id (L#)"]]
        if num is None:
            continue
        date = r[idx["date"]]
        if isinstance(date, dt.datetime):
            date = date.date()
        out.append({
            "num": int(num),
            "date": date,
            "site": str(r[idx["sub_site"]]).strip().lower(),
            "comment": (r[idx["comment"]] or "").strip(),
        })
    return sorted(out, key=lambda s: s["num"])


def read_cell_density(path):
    with open(path, newline="") as f:
        return {
            row["sample_id"]: (float(row["cells_per_ml"]), float(row["cells_per_ml_se"]))
            for row in csv.DictReader(f)
        }


def sharpness(path):
    """Variance of the Laplacian of the green channel (higher = better focus)."""
    im = Image.open(path).convert("RGB")
    im.thumbnail((1024, 1024))
    g = np.asarray(im)[..., 1].astype(np.float32)
    lap = 4 * g[1:-1, 1:-1] - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:]
    return float(lap.var())


def pick_representative(echo_dir, prefix):
    """Return (path, index, total). Among the in-focus half of the set (sharpness
    at or above the set median), pick the image whose cell count is closest to
    the median count of the whole set."""
    pat = re.compile(r"^" + re.escape(prefix) + r"_(\d{4})_fitc\.jpg$")
    images = sorted(p for p in echo_dir.iterdir() if pat.match(p.name))
    if not images:
        raise FileNotFoundError(f"no images for prefix {prefix!r} in {echo_dir}")
    counts = {}
    for p in images:
        props = echo_dir / "props" / p.name.replace(".jpg", "_properties.csv")
        if props.exists():
            with open(props) as f:
                counts[p] = max(sum(1 for _ in f) - 1, 0)
    if not counts:
        return images[0], 1, len(images)
    sharp = {p: sharpness(p) for p in counts}
    sharp_med = statistics.median(sharp.values())
    focused = [p for p in counts if sharp[p] >= sharp_med]
    med = statistics.median(counts.values())
    best = min(focused, key=lambda p: (abs(counts[p] - med), p.name))
    return best, images.index(best) + 1, len(images)


def export_image(src, dest):
    a = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
    a = np.clip(a * (255.0 / WHITE_POINT), 0, 255).astype(np.uint8)
    im = Image.fromarray(a)
    h = round(im.height * IMAGE_WIDTH / im.width)
    im = im.resize((IMAGE_WIDTH, h), Image.LANCZOS)
    im.save(dest, quality=84, optimize=True, progressive=True)


def tidy(text):
    text = text.strip()
    return text[:1].upper() + text[1:] if text else text


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data-root", default=str(ROOT.parent / "boyle_heights_water" / "data"),
                    help="folder holding cell_density.csv and ECHO/")
    ap.add_argument("--skip-images", action="store_true", help="only rewrite samples.json")
    args = ap.parse_args()

    data_root = Path(args.data_root)
    echo_dir = data_root / "ECHO"
    density = read_cell_density(data_root / "cell_density.csv")
    img_out = ROOT / "assets" / "microscopy"
    img_out.mkdir(parents=True, exist_ok=True)

    samples = []
    for s in read_samples(ROOT / "samples.xlsx"):
        n = s["num"]
        if n in EXCLUDED_SAMPLES:
            continue
        sid = f"L{n}"
        krona = ROOT / "krona" / f"{sid}.krona.html"
        prefix = IMAGE_SETS.get(n)
        cells = density.get(prefix) if prefix else None

        image = None
        if prefix:
            src, i, total = pick_representative(echo_dir, prefix)
            if n in IMAGE_OVERRIDES:
                src = echo_dir / IMAGE_OVERRIDES[n]
                if not src.exists():
                    raise FileNotFoundError(src)
                i = int(re.search(r"_(\d{4})_fitc", src.name).group(1))
            dest = img_out / f"{sid}.jpg"
            if not args.skip_images:
                export_image(src, dest)
            image = {
                "src": f"assets/microscopy/{sid}.jpg",
                "source_file": src.name,
                "index": i,
                "of": total,
                "note": IMAGE_NOTES.get(n),
            }

        samples.append({
            "id": sid,
            "num": n,
            "date": s["date"].isoformat(),
            "day": (s["date"] - FIRE_START).days,
            "site": s["site"],
            "note": NOTE_OVERRIDES.get(n, tidy(s["comment"])),
            "cells_per_ml": round(cells[0]) if cells else None,
            "cells_per_ml_se": round(cells[1]) if cells else None,
            "krona": f"krona/{sid}.krona.html" if krona.exists() else None,
            "image": image,
        })
        print(f"{sid:>4}  {s['date']}  {s['site']:<10}  krona={'yes' if krona.exists() else 'no ':<3}  "
              f"image={image['source_file'] if image else '-'}")

    keep = {f"{x['id']}.jpg" for x in samples if x["image"]}
    for old in img_out.glob("L*.jpg"):
        if old.name not in keep:
            old.unlink()
            print(f"removed stale {old.relative_to(ROOT)}")

    unknown = {s["site"] for s in samples} - SITES.keys()
    if unknown:
        raise SystemExit(f"unknown site(s) in samples.xlsx: {unknown}")

    out = {
        "generated": dt.date.today().isoformat(),
        "fire_start": FIRE_START.isoformat(),
        "fire_end": FIRE_END.isoformat(),
        "sites": SITES,
        "drain_path": DRAIN_PATH,
        "samples": samples,
    }
    (ROOT / "data").mkdir(exist_ok=True)
    with open(ROOT / "data" / "samples.json", "w") as f:
        json.dump(out, f, indent=1)
    print(f"wrote data/samples.json ({len(samples)} samples)")


if __name__ == "__main__":
    main()
