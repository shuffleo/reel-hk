# Réel 香港 油麻地

**What makes an image feel like a place? When people and image models look at the same neighbourhood, what does each notice, repeat, or leave out? Can something feel unmistakably like Yau Ma Tei even if it was never filmed there?**

Réel is an interactive artwork and a tool for comparing collections of images and videos. It grew out of a walk and workshop in Hong Kong’s Yau Ma Tei on 20 July 2025. The archive places 60 recordings made during the walk alongside 140 short videos generated using Recraft and Kling. Participants used BEAMS, a framework for looking at a city through beliefs and values, everyday life, arts and creation, memories, and subjective experience, to decide what to film.

[Open the private preview](https://reel-yau-ma-tei.goodnotes.chatgpt.site/) · [Preview downloads and entry points](docs/preview-formats.md)

## Explore the artwork

Follow the walk on the landing map, then start exploring. Use the **Video embeddings** view to find clips a vision model places near each other, **Colour data** to compare visible properties such as brightness and hue, and **Labels** to trace words through the archive. Try comparing Human and AI in the filter panel. Open **Search videos** in the upper-right toolbar to browse the BEAMS groups, scan each label’s filmstrip, or search for a clip. A grouping in one view is a cue to look again in another.

The archive uses CLIP for video similarity and BGE-M3 for its word graph. Projections compress many dimensions into a view you can navigate. The detail pages place individual observations within the collection so you can inspect the clips behind a pattern. The interface is available in English and Traditional Chinese, and labels can use Unicode, including mixed scripts. See [multilingual labels and human word associations](docs/multilingual-labels.md) for the research behind the word graph.

## Run the viewer locally

Install Node.js 22.12+ and run these commands from the extracted production source.

```bash
npm ci
npm run build
npm run preview -- --host 127.0.0.1
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). For the static preview ZIP, run `python3 -m http.server 8000` in the folder with `index.html` and open [http://localhost:8000](http://localhost:8000). Archive video playback depends on the configured media host and its allowed browser origins. The double-click offline preview includes the interactive archive, stills, and one playable clip. The [preview guide](docs/preview-formats.md) explains the three formats.

## Analyze your own collection

**Try the browser first.** Open **Dataset Lab** from the landing page. Add a batch of images or videos, mark each as human-made or generated, and add labels in your own language. Choose **Open in Réel explorer** to browse files Chrome can decode. Local collections use decoded stills and tags for their similarity views. The archive uses precomputed embeddings.

**Run the models.** Start the [Dataset Lab server](docs/dataset-lab.md), then go to [http://127.0.0.1:8000/#/lab](http://127.0.0.1:8000/#/lab). Select **Run the two-file sample** to check inference. Upload your files, choose the models, run **Analyze dataset**, then download JSON evidence and a CSV summary. RAM++ proposes image tags, Grounding DINO finds objects matching short English prompts, and Places365 suggests scene classes. Review the outputs alongside the images before drawing conclusions.

| Input | Requirements |
| --- | --- |
| Stills | JPEG, PNG or WebP, up to 30 megapixels |
| Video | MP4, MOV, M4V, MKV or WebM, up to 10 minutes per clip. H.264 MP4 or WebM works well for Chrome previews. |
| Batch | Up to 40 files, 100 MiB per file and 300 MiB total. Analysis can sample up to 12 times per video. |

**Analyze a folder from the terminal.** With the server running, use Python 3.12 to run the shipped CLI.

```bash
python scripts/reel_lab.py analyze ./my-media \
  --models ram,dino,places --terms "building,sign" --out ./results/street-study
```

The output directory contains `report.json`, `report.csv`, and `inputs.json` linking report entries back to paths. Add `--recursive` for nested folders. The terminal and the browser use the same API and model settings.

**Save, reopen, or publish.** On a server with the library enabled, unlock Dataset Lab with the owner's access token. Choose **Save dataset** before analysis to retain originals, metadata and the latest completed report. Return to the library and choose **Reopen**, then open the collection in the explorer. To share it, choose **Prepare publication**, select the files, and review their public titles and labels. The link opens a read-only collection in the same explorer. Published videos use silent preview copies. Use **Unpublish** to remove that snapshot from your server. From the CLI, add `--save-as "Street study"` to save before analysis.

## Deploy on your server

Use Node.js to build the frontend and Python 3.12 with FFmpeg and FFprobe to run analysis. The [installation and deployment tutorial](docs/dataset-lab.md) gives copyable commands for macOS, Windows and a Linux CPU container. It covers `scripts/prepare_models.py`, which downloads and verifies about 3.7 GB of checkpoints, and how to start Uvicorn. For a hosted library, mount persistent local storage for the SQLite catalog, originals, reports and publication copies. Put the service behind HTTPS, keep the owner token in your server configuration, and back up the storage volume. A separate volume stores model weights.

A static host can serve `dist/` for viewing the archive and opening local media. Model inference, saving, reopening and public collection links use the Python service. For a custom archive that requires rebuilding the published video and text indexes, use the [archive processing guide](docs/analysis-runbook.md) and [data schema](docs/data-schema.md).

## Edit the wording

Edit [English](app/locales/en.json) and [Traditional Chinese](app/locales/zh-Hant.json) directly, or export a review spreadsheet with `python scripts/export_translation_review.py Reel_UI_Copy.csv`. The [copy guide](docs/ui-copy.md) explains how to check and import the edited CSV, which also covers the bilingual About panel, walking route and map markers.

## Project structure

| Path | What it contains |
| --- | --- |
| `app/` | Bilingual React site, landing, explorer controls, detail screens and Dataset Lab |
| `site/assets/js/` | Shared Three.js scene, layouts, camera and media interactions |
| `site/assets/data/` | Archive indexes, projections, connections and measurements |
| `scripts/` | Python model setup, inference, API, folder CLI and build tools |
| `infra/` and `docs/` | Hosting files, user guides and project research |

Run `npm run test:js` for frontend tests. Use `npm run test:py` after installing the [server and test dependencies](docs/dataset-lab.md#verification). The [documentation index](docs/index.md) links the current guides and historical project reports.

Made by Leo Lau and Mixed Initiative. The project welcomes researchers, artists and communities who want to explore a collection of their own. [Contact Leo Lau](mailto:shuffleo@gmail.com).
