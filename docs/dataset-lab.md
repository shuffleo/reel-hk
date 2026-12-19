# Dataset Lab

Use the browser or terminal to analyze your own collection. The browser is the interface and Python runs the models. Personal use can run entirely on your machine.

## Browser workflow

1. Open Dataset Lab from the landing page or visit `/#/lab`. Add local images and videos. Choose **Human** or **AI**, set a BEAMS group and add comma-separated labels in any script. The local explorer uses the filename as a fallback title.
2. Choose **Open in Réel explorer** to inspect Chrome-readable media. Local collections use decoded images, colour, shared tags and shared files for similarities. The original archive uses precomputed embeddings.
3. When the server is connected, choose models and run **Analyze dataset**. Analyze before entering the explorer to include model suggestions. Export the evidence as JSON and a summary as CSV. The bundled two-file sample checks the inference path first.

| Model | Output | Options |
| --- | --- | --- |
| RAM++ | English and Chinese visual tags per frame | Also supplies candidate prompts to the detector when both models are selected. |
| Grounding DINO Tiny | Normalized object boxes, scores and detected phrases | Enter short English search terms separated by commas. Set box and text confidence. Can run on custom terms alone. |
| Places365 ResNet-50 | Top five scene classes per frame and a per-file summary | Can run by itself. Scene scores describe possible scene categories. |

## Terminal workflow

Run the same API from a folder on your machine. The CLI uses Python's standard library.

```bash
python scripts/reel_lab.py analyze ./my-media --server http://127.0.0.1:8000 \
  --models ram,dino,places --terms "building,sign" --out ./results/street-study
```

Use `--recursive` to include subfolders. Add `--save-as "Street study"` with the library enabled to retain the uploaded files and report. For an authenticated server, supply the owner token through the CLI environment as `REEL_OWNER_TOKEN`. Use HTTPS for remote servers. Select a fresh output directory to preserve earlier runs. The CLI writes `report.json`, `report.csv` and `inputs.json`. The last file maps results to relative file paths and includes the saved dataset ID when available. Use `python scripts/reel_lab.py analyze --help` for all options.

## Save, reopen and publish

- Start a server with persistent storage and an owner token. Unlock it in Dataset Lab. Choose files and fill in metadata, then select **Save dataset** before clicking **Analyze dataset**. The library keeps the originals, metadata and latest report.
- Choose **Reopen** in the library to restore the files and report, then open them in the explorer. Private browser-only notes and the camera state are session-specific. Reopening requires the owner token.
- Choose **Prepare publication** next to a saved dataset. Select the files and review the public collection title, item titles and optional labels. Inspect what is visible in the imagery before publishing. Anyone with the resulting link can view the selected media, public titles and labels, source type and BEAMS group. The server writes separate media stripped of embedded metadata and removes video audio. Private filenames, source files, analysis reports and notes remain in the owner workflow.
- Keep the publication on the same server and storage volume for its URL to remain usable. **Unpublish** removes the hosted copy. Copies previously downloaded elsewhere remain with their recipients. Deleting the private dataset leaves any published snapshot in place. Update a publication by creating a new snapshot and unpublishing the earlier one when ready.

## Run the server locally

Install Node 22.12+, Python 3.12, and FFmpeg with FFprobe. The full model set downloads about 3.7 GB. Allow additional room for Python dependencies and model loading. The service binds to localhost. Set a different port if needed.

**macOS or Linux**

```bash
npm ci
npm run build
python3.12 -m venv .ml
source .ml/bin/activate
# Linux CPU. On macOS use the platform wheel command below.
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.6.0 torchvision==0.21.0
python -m pip install -r scripts/requirements-machine-labels.txt -r scripts/requirements-lab.txt
python scripts/prepare_models.py .models
OMP_NUM_THREADS=2 MKL_NUM_THREADS=2 python -m uvicorn analysis_lab:app --app-dir scripts --host 127.0.0.1 --port 8000
```

For supported macOS hosts, use `python -m pip install torch==2.6.0 torchvision==0.21.0` for the platform wheels. If wheels are unavailable on your device, use a supported Linux backend and open its URL on the Mac. CPU is the verified path. Set `REEL_DEVICE=cuda` with matching PyTorch wheels if you run your own CUDA verification.

**Windows PowerShell**

```powershell
npm ci
npm run build
py -3.12 -m venv .ml
.\.ml\Scripts\python.exe -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.6.0 torchvision==0.21.0
.\.ml\Scripts\python.exe -m pip install -r scripts/requirements-machine-labels.txt -r scripts/requirements-lab.txt
.\.ml\Scripts\python.exe scripts/prepare_models.py .models
$env:OMP_NUM_THREADS = '2'
$env:MKL_NUM_THREADS = '2'
.\.ml\Scripts\python.exe -m uvicorn analysis_lab:app --app-dir scripts --host 127.0.0.1 --port 8000
```

Open <http://127.0.0.1:8000/#/lab> in Chrome. To enable the saved library, set `REEL_DATASETS` to a writable directory and `REEL_OWNER_TOKEN` to a secret at least 24 characters long before starting Uvicorn. For example, on macOS or Linux run `export REEL_DATASETS="$PWD/reel-library"` and `export REEL_OWNER_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"` in the same terminal. In PowerShell use `$env:REEL_DATASETS = "$PWD/reel-library"` and `$env:REEL_OWNER_TOKEN = .\.ml\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"`. Keep that token for unlocking Dataset Lab and sending CLI requests. A restart needs the same storage and token. After setup, inference uses the verified local checkpoints. Downloading the packages and checkpoints needs the internet. **Places365 still has an HTTP origin in the lockfile.** The setup verifies the exact SHA-256 before installing it. See the [archive runbook](analysis-runbook.md) if an upstream host is unavailable.

## Deploy a single-server instance

From the project root on a Linux Docker host, build the CPU image and prepare the model volume.

```bash
docker build -f infra/Dockerfile.lab -t reel-lab .
docker run --rm -v reel-models:/models reel-lab python scripts/prepare_models.py /models
export REEL_OWNER_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
docker run -d --name reel-lab --restart unless-stopped \
  -p 127.0.0.1:8000:8000 \
  -e REEL_OWNER_TOKEN -e REEL_DATASETS=/reel/reel-library \
  -v reel-models:/models:ro -v reel-library:/reel/reel-library reel-lab
```

Keep the token in your server's secret store and give it only to people who manage the collections. Run one Uvicorn worker on a single host. Terminate HTTPS at your reverse proxy and forward the app and `/api/lab/` to the same service. Allow at least 100 MiB per binary upload request, configure disk and request limits for your server, and allow enough time for publication (video transcoding can take minutes). This is a shared-owner setup. Each separate owner workspace needs its own instance and volume.

The library volume contains the SQLite catalog, private originals, latest saved reports and public media copies. Back up the entire volume with the service stopped so the database and media files are in sync. The model volume is read-only for serving and can be reconstructed with `prepare_models.py`. Plan storage for originals plus separately encoded publications and temporary jobs. A bind-mounted volume must be writable by the server user (UID 10001 in the reference image). Serve published routes and media without a shared proxy cache so that unpublishing takes effect.

For archive-side preprocessing using the original indexes, see the [archive analysis guide](analysis-runbook.md). For an installation with no analysis, serve the [static build](preview-formats.md).

## Supported inputs and outputs

- JPEG, PNG, WebP, MP4, MOV, M4V, MKV and WebM. Up to 40 files, 100 MiB per file and 300 MiB per job. Images are capped at 30 megapixels. Video duration is capped at 10 minutes.
- A still is evaluated once. Videos are sampled at up to 12 time bins and frames that are nearly identical, black or blown out can be dropped. Inference uses a frame with a maximum 1280-pixel long edge. `seekSeconds` is the decoding seek target.
- The browser shows a per-file summary. JSON includes the input SHA-256, model fingerprints and settings, bilingual image tags, object boxes, and scene predictions. Failed files are counted and reported individually. CSV contains the main per-file summaries.
- Unsaved uploads are temporary and are removed when the job completes. A completed job is available to export for up to an hour or until restart. Saved originals and the latest completed saved report stay in your library. One inference job runs at a time.
- These scores and labels are candidates for review. They can miss culturally specific terms or include irrelevant matches. Archive labels and uploads are kept separate.

## API for other tools and agents

The service exposes the OpenAPI documentation at `/docs`. The platform's UI uses the same API.

1. `GET /api/lab` reports available model files and limits.
2. `POST /api/lab/jobs` accepts a selection and an ordered file manifest, then returns a job ID. Example:

   ```json
   {
     "files": [{"name": "street.mp4", "size": 2100000}],
     "models": ["dino"],
     "terms": ["building", "sign"],
     "frames": 4,
     "threshold": 0.35,
     "text_threshold": 0.25
   }
   ```

3. `PUT /api/lab/jobs/{id}/files/{index}` uploads each binary file in ascending slot order from zero. Exact declared byte counts are enforced. Set `sample: true` with an empty manifest to use the bundled inputs instead.
4. `POST /api/lab/jobs/{id}/run` queues the analysis. Poll `GET /api/lab/jobs/{id}` until complete or failed.
5. `GET /api/lab/jobs/{id}/report` retrieves the result, then `DELETE /api/lab/jobs/{id}` releases the job. Treat the random job ID as a private handle.

## Verification

A previous CPU smoke run fed the two bundled samples through all three models. It used one requested video seek and explicit terms “building” and “statue”, combined with RAM++ terms. That run is recorded in [dataset-lab-sample-r7.json](inference/dataset-lab-sample-r7.json). An [earlier sample report](inference/dataset-lab-sample.json) is also included. RAM++ uses file-backed PyTorch weights to reduce peak memory during model startup. It is a pipeline check rather than an assessment of model accuracy on Yau Ma Tei.

```bash
# Start the API as above. Select an installed Chromium with CHROMIUM_PATH if needed.
REEL_LAB_URL=http://127.0.0.1:8000 node scripts/check_dataset_lab.mjs
```

This browser test uploads a different dataset manifest, selects only Places365, checks the results and exports JSON and CSV. Server tests also cover partial uploads, invalid options and model selection without downloading checkpoints.


Run `python -m pip install -r scripts/requirements-ci.txt` and `npm run test:py` in the activated environment. To test the folder CLI, saved library, and public explorer together without downloading weights, run `REEL_TEST_PYTHON=.ml/bin/python npm run test:datasets` after building the site and installing Playwright Chromium. Set `CHROMIUM_PATH` if using a separately installed browser.
