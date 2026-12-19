# Run and preview Réel

| Package | Entry point | What runs |
| --- | --- | --- |
| Production | From the repository root, run `npm ci`, `npm run build`, then `npm run preview`. | Full source, current site, Dataset Lab API and setup, tests, and research and project documentation. |
| Static preview | Extract the ZIP. Run `python3 -m http.server 8000` in the folder with `index.html`, then open `http://localhost:8000/`. | The current landing page and interactive archive. The video files stream from the archive origin. |
| Offline preview | Extract the ZIP and double-click `Reel_Offline_Preview.html`. Open it in Chrome if another application opens by default. | The bilingual map, eleven workshop photos, About, the interactive archive, all 200 stills, and one playable archive sample. |

The server-based builds load JavaScript modules and fetch separate archive files. Launch them over HTTP so the browser can load their assets. The legacy explorer is at `site/index.html`. The current production entry is `app/index.html`, and the default Vite build emits `dist/index.html`.

## Play video and analyze datasets

The offline build embeds the media for `gai0001`, the generated sculpture clip in the Dataset Lab sample. All other video records show stills in this build. The landing page and archive can run without network access, while the linked workshop recaps open external pages.

The static preview streams videos directly from Cloudflare R2. The custom preview or deployment origin needs to be allowed in the [archive CORS policy](deployment-runbook.md#cloudflare-setup). The approved local origins include `http://localhost:8000` and `http://127.0.0.1:8000`. The [private ChatGPT Site](https://reel-yau-ma-tei.goodnotes.chatgpt.site/) serves clips under its own origin using [the media Worker](../infra/sites/clip-worker.mjs).

Dataset Lab uses the FastAPI runtime and model weights. Follow the [Dataset Lab setup](dataset-lab.md) from the production package for uploads, the sample run with all three models, and JSON and CSV export. Static and offline builds also open Chrome-readable local files in the shared explorer. Model inference, report generation, the saved dataset library and published collection links use the Python service.

## Rebuild the distributions

- `npm run build` writes the static distribution to `dist/`.
- `npm run portable` writes the self-contained entry to `portable/Reel_Lenso.html`. Copy it as `Reel_Offline_Preview.html` for handoff.
- `npm run build:sites` writes `dist-sites/client/` and `dist-sites/server/`. It derives the media route allowlist from the public video index. For ChatGPT Sites deployment, use this output as `dist/` in the project's authorized Sites checkout, with its existing `.openai/hosting.json` project identity and the Worker runtime. Preserve that site's access policy. For Cloudflare Worker development outside Sites, use `dist-sites/server/wrangler.json`.

After building the static and portable versions, run `python3 scripts/package_release.py r18 ../release` to write and verify the three ZIPs.
