# Boyle Heights Microbes

A static website for the Caltech microbiology report on the June 2026 Lineage Logistics warehouse fire in Boyle Heights. It has three pages:

- **Report** (`index.html`): the text of `report.md` and its key figures.
- **Bacteria browser** (`browser.html`): a Krona chart, micrograph and measurements for every sample.
- **Map** (`map.html`): an OpenStreetMap view of the four sample sites. Clicking a site shows its Krona chart and micrograph, with a date menu when the site was sampled more than once.

Plain HTML, CSS and JavaScript with no build step. Leaflet and marked are copied into `assets/vendor/`.

## Preview locally

The pages load `report.md` and `data/samples.json` at runtime, so serve the folder instead of opening the files directly:

```sh
python3 -m http.server
# open http://localhost:8000
```

## Edit content

| To change… | Edit |
|---|---|
| Report text, headings, figure captions | `report.md` (Markdown; figures are inline `<figure>` blocks) |
| Report figures | `assets/figures/` |
| Sample metadata | `samples.xlsx`, then rebuild the data (below) |
| Krona charts | `krona/L#.krona.html` (a sample with no file shows as "Not sequenced") |
| Site coordinates, descriptions, colors, storm-drain line | `SITES` / `DRAIN_PATH` in `scripts/build_data.py`, then rebuild |
| Which micrograph represents a sample | `IMAGE_SETS` / `IMAGE_OVERRIDES` in `scripts/build_data.py`, then rebuild |
| Leave a sample off the site | `EXCLUDED_SAMPLES` in `scripts/build_data.py`, then rebuild |

## Rebuild the data

`scripts/build_data.py` merges `samples.xlsx`, `cell_density.csv` and the ECHO micrographs from the analysis repo (`../boyle_heights_water/data` by default). It writes `data/samples.json` and `assets/microscopy/L#.jpg`.

```sh
pip install openpyxl pillow numpy
python3 scripts/build_data.py                       # uses ../boyle_heights_water/data
python3 scripts/build_data.py --data-root /path/to/data
python3 scripts/build_data.py --skip-images         # only rewrite samples.json
```

The script picks each sample's representative micrograph from the in-focus half of its image set: the image whose cell count is closest to the set's median. All micrographs get the same brightness stretch, so samples can be compared by eye.

## Deploy (GitHub Pages)

Settings → Pages → Build and deployment → **Deploy from a branch** → `main` / `(root)`. The empty `.nojekyll` file tells Pages to serve the files as they are.

Everything in the repository is published, including spreadsheets. Keep files you don't want public out of the repo, or list them in `.gitignore`.

## Notes

- Map tiles © OpenStreetMap contributors, used under the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
- The storm-drain line on the map is approximate. It was traced from the LA County Flood Control storm drain map (`sitemap.pdf`).
