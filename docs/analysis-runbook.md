# Run archive analysis on real media

For a folder of your own files, use the [Dataset Lab CLI](dataset-lab.md#terminal-workflow).

RAM++ proposes image tags. Grounding DINO Tiny looks for the English tag phrases in each retained frame and returns boxes. Places365 ResNet-50 proposes scene classes. These are offline still-frame analyses of video keyframes. They produce machine evidence alongside the curated clip and label indexes. Use the [investigation](investigation.md) for interpretation, model comparisons and the pilot findings.

The default public archive has **200 clips** and includes a two-clip inference pilot in [inference/](inference/). All commands below run from the repository root. Keep an inference run and its media in directories ignored by Git.

## 1. Set up a separate Python environment

Install Python 3.12, FFmpeg with FFprobe, and enough storage for the WebMs, model weights, and a Python environment. The full WebM collection occupies about 418 MB. Model setup may take several GB. Start on CPU with the tested version combination. Use a system Python installation where `python3.12` is available.

```bash
python3.12 -m venv .ml
source .ml/bin/activate
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.6.0 torchvision==0.21.0
python -m pip install -r scripts/requirements-machine-labels.txt
python scripts/prepare_models.py .models
ffmpeg -version
ffprobe -version
```

The CPU wheel index above is for supported hosts such as Linux. For a different platform, install the corresponding PyTorch 2.6.0 and torchvision 0.21.0 wheels using the [official PyTorch selector](https://pytorch.org/get-started/previous-versions/). Use a compatible CUDA build for a GPU run. The launcher also accepts `--device mps`; validate on a small subset before relying on accelerator output.

The model preparation script verifies 15 file hashes, including the pinned RAM upstream source, RAM++ and Places365 checkpoints, the BERT tokenizer and Grounding DINO files. The Places365 checkpoint host uses HTTP and the local lock supplies the expected SHA-256. If one host is unavailable, use a trusted copy of the exact file in the expected location and rerun verification. Model weights and third-party code carry their own terms. `REEL_MODELS` can point the launcher at a different verified model directory. Inference runs with `HF_HUB_OFFLINE=1`.

## 2. Prepare real WebMs by archive key

The media root must mirror the exact `r2Key` values in [video-index.v2.json](../site/assets/data/video-index.v2.json). Read the full media key from the index for each ID. If you already have local WebMs in the conversion folder tree, copy them into this key structure before running analysis.

Load the HTTPS media base from your approved environment. The project R2 origin appears in [the environment example](../.env.example). Use the deployed origin if it has changed.

```bash
cp -n .env.example .env
set -a
source .env
set +a
python scripts/fetch_analysis_media.py --media media --base "$R2_BASE_URL" \
  --id gai0001 --id pev0001
python scripts/fetch_analysis_media.py --media media --id gai0001 --id pev0001
```

The second command is a local readiness check. The helper skips matching files and reports missing or differently sized files. A failed transfer leaves the destination available for retry. The conversion manifest records WebM sizes and original source hashes. Inference records a SHA-256 of the actual WebM it receives.

## 3. Run the pilot and the full collection

Start with the same human/generated pair as the bundled evidence. On CPU, these thread limits are a useful starting point.

```bash
OMP_NUM_THREADS=2 MKL_NUM_THREADS=2 bash scripts/analyze.sh \
  --media media --out machine-output/pilot --samples 6 --device cpu \
  --id gai0001 --id pev0001
```

For the complete archive, omit selection flags on both the media preparation and inference commands. Use a separate run directory for each cohort, model version, or sampling experiment.

```bash
python scripts/fetch_analysis_media.py --media media --base "$R2_BASE_URL"
python scripts/fetch_analysis_media.py --media media
OMP_NUM_THREADS=2 MKL_NUM_THREADS=2 bash scripts/analyze.sh \
  --media media --out machine-output/full-6 --samples 6 --device cpu
```

For another dataset with matching schema, supply the same `--index` to both commands and the matching `--manifest` to the media helper. Supported inference flags include repeated `--id`, `--samples` from 1 to 64, detector `--threshold` (default 0.35), and `--text-threshold` (default 0.25). Record the command, cohort, expected count, and any model/device changes. Jobs process clips sequentially. Re-run the same command against the same output directory to resume from complete cached evidence. Use separate directories for simultaneous jobs or distinct cohorts.

## 4. Read and review the output

| Output | Meaning |
| --- | --- |
| `evidence/<id>-<fingerprint>.json` | Per-frame accepted RGB digest, size, seek target, raw bilingual RAM++ tags, normalized Grounding DINO boxes and top-five Places365 predictions. |
| `machine-labels.v1.json` | Per-clip summary, WebM SHA-256, accepted sample count, tag counts, grounded frame counts, scene summaries and run provenance. Written atomically once that run's entire selection has completed. |

- Each time bin tries its centre and two alternate seeks. It drops black, blown-out or near-duplicate frames. The stored time is a seek target. Review shot changes or brief events separately if they matter to the artwork.
- Grounding DINO consumes English phrases in batches of twelve. A grounded-frame count uses exact normalized phrase matching. A box score concerns a prompted object candidate. Judge the translation and local context separately. RAM++ supplies no per-tag probabilities in this output.
- A scene score averages top-five contributions across accepted frames, with zero for each frame where the class falls outside the top five. Review sample counts and displayed frames alongside scores.
- An interruption leaves completed evidence and preserves the last complete summary. A completed run's summary covers exactly the IDs requested. The cache key includes the media digest, sampling policy, model configuration and pipeline code. If a cached file is corrupt, move that specific file out of `evidence/` and rerun.
- Preserve Cantonese labels and provenance. Review representative frames and boxes with a Cantonese-speaking reviewer before accepting translations or shortlisting local concepts. Store accepted/rejected terms and aliases separately from raw output. For comparisons, separate recorded and generated clips and use the same keyframe policy across both.

The current exporter produces a display sidecar, separate from embeddings and the taxonomy. Preview a reviewed summary by building with its path. The embedded pilot can be used for a private UI check.

```bash
REEL_MACHINE_LABELS=docs/inference/machine-labels.v1.json npm run build
npm run preview -- --host 127.0.0.1
```

Use the default `npm run build` for the public archive until a summary is reviewed and accepted for display. Raw evidence and model files stay outside `dist/`. The portable viewer also excludes machine-label results. For embedding or relation changes, use the review and promotion workflow in the [deployment runbook](deployment-runbook.md#semantic-artifact-selection).

## Other reproducible research

Run the paper-inspired, leave-contributor-out CLIP comparison using the committed native vectors. This local adaptation returns four eligible keywords. It is one comparison from the investigation, with the active model and archived stills held fixed.

```bash
python -m pip install -r scripts/requirements-analysis.txt
python scripts/clip_neighbour_pilot.py .
```

The [investigation](investigation.md) also defines an evaluation for SigLIP 2 and a typed association graph for Small World of Words. Those are candidate research directions. The production web build still uses the current CLIP, colour and BGE-M3 artifacts.

[RAM++ source](https://github.com/xinyu1205/recognize-anything/tree/7cb804a8609e9f4b1a50b7f31436d2df40bb9481) · [RAM++ weights](https://huggingface.co/xinyu1205/recognize-anything-plus-model) · [Grounding DINO Tiny](https://huggingface.co/IDEA-Research/grounding-dino-tiny) · [Transformers 4.49 API](https://huggingface.co/docs/transformers/v4.49.0/en/model_doc/grounding-dino) · [Places365](https://github.com/CSAILVision/places365)
