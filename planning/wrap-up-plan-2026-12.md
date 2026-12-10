# Wrap-up plan: Réel Yau Ma Tei + HK-Maxxing

Prepared 10 December 2026 for Leo Lau. Planning only. Do not implement from this file
until Leo picks a slice. Do not deploy, publish, submit, or delete anything.

**LocalHost open call:** [localhost-hk.xyz](https://localhost-hk.xyz/) —
*WHOSE DATA? WHOSE HONG KONG?* Applications close **27 December 2026, 23:59 HKT**.
English only. Email `admin@localhost-hk.xyz`, subject `LocalHost Open Call Submission`.

**Why this document exists.** Leo wants two track-record pieces wrapped enough to
show in a portfolio / proposal before that deadline:

1. The Réel 香港：油麻地 AI 遊 dataset-exploration site in this repo
   (live: https://reel-yau-ma-tei.pages.dev/).
2. HK-Maxxing / *Damnatio memoriae*: 50 Nano Banana Pro iterations. There is
   **no GitHub repo**. This plan proposes structure only. **Do not create the
   repo until Leo asks.**

**Game plan already agreed (10 Dec 2026), for context only:**

| Window | Intent |
|---|---|
| 11–16 Dec | Wrap Réel site; start living proposal; consent already confirmed |
| 17–21 Dec | Hugging Face dataset **only with Leo’s go-ahead**; CV / portfolio; optional POC |
| 22–26 Dec | Revise proposal; budget; TaiPing Editions credit |
| 27 Dec | Submit by 23:59 HKT |

This file covers the two sites. Hugging Face publish, CV, POC, and the 5-page
proposal PDF are out of scope here except as sequencing constraints.

**Effort key (not calendar time).** S = small focused change. M = one bounded
feature or a pass of polish. L = a new interaction or a new site scaffold.

**Audit limits (10 Dec 2026).** This pass read the repo, Notion, GitHub, the live
Pages origin, and one R2 object. It served `site/` locally. It did **not** run
`npm test` (no `node_modules` in this checkout), Playwright, or Safari. Last
GitHub Actions run on `main` (`4089ae3`, 2 Sep 2026) is green:
https://github.com/shuffleo/reel-yau-ma-tei/actions/runs/33598785261

Opening this planning PR caused Cloudflare Pages to auto-build a **branch
preview** (not production). That answers the stale `Git Provider: No` note:
Git is connected. Production `https://reel-yau-ma-tei.pages.dev/` is still
`main`. The preview URL is unused for LocalHost; `planning/` is not in `site/`.

---

## 1. Réel Yau Ma Tei — current state

### 1.1 What it is

A static Cloudflare Pages explorer of the 20 July 2025 walking tour and
workshop (Kongcept + Mixed Initiative). 140 Recraft→Kling clips and 60
participant clips sit in four coordinate spaces that are **not**
cross-comparable:

| Space | What “nearby” means | Layouts |
|---|---|---|
| Video Embedding | CLIP ViT-L/14 | 3D, 2D Grid, 2D Scatter |
| Pixel Information | 10 ImagePlot-parity still features (`video-pixel-v1`) | 3D, 2D Grid, 2D Scatter, **XY Axis**, **Analysis** |
| Text Embedding | BGE-M3 labels | 3D, 2D Grid, 2D Scatter |
| BEAMS | Taxonomy, not an embedding | Keyword, Video |
| UI Kit | Experiment bar, not a fifth research space | Empty / named Codrops–VFX islands |

**Analysis finding already in the data:** “Homogeneity, not collapse.” AI stills
more saturated; walkers more midtones/grey; walker stills more vertical edges.
Twelve Observable Plot cards (EN/繁中) ship this reading. Full prose:
[`data/analysis/imageplot-findings.md`](../data/analysis/imageplot-findings.md).

**Consent.** Leo confirmed 10 Dec 2026 that participant consent exists for the
dataset. Joseph Lin’s 13 JPEG stills stay excluded. All 183 tag mappings are
approved.

### 1.2 What is done (shipped on `main` = live)

Last commit: `4089ae3` *UI Kit experiment bar, HUD scopes, and working
Codrops/VFX islands (#4)*, 2 Sep 2026. Live
`https://reel-yau-ma-tei.pages.dev/assets/data/index-manifest.json` has the
**same** video SHA-256 as this checkout
(`60f357d77d2314af…`). Pages HTML is 200. R2 WebM
`ai/gai0001e3ac2d34.webm` is `video/webm` 200 with byte-range 206. Human WebM
`participants/eva/pev000137cd18bc.webm` likewise. Local
`python3 -m http.server --directory site` serves index, JSON, JS, AI thumbs,
and Human thumbs.

Shipped capabilities (from README + code, not re-verified in a browser this
pass):

- Welcome stills-gate (0% bar, then Free explore / Guided tour / UI Kit)
- Hover-to-play from R2 (one `<video>`, HTTP-cache prefetch)
- Focus mode 80/20 of the topbar–HUD band, badges not ribbons, Escape restore
- Filters: BEAM(S), label, AI/Human, pipeline; exclusive Colorize Source / Category
- Design sliders persisted in `ui.viewSettings.v3`
- Pixel XY Axis (default X=`IP_SatMed`, Y=`IP_PctVer`) and 12-card Analysis
- BEAMS Keyword + Video layouts
- Driver.js guided tour
- Focus HUD scopes (Waveform / RGB Parade / Vectorscope / Histogram)
- Stats.js + 25-entry debug log
- UI Kit lanes: Floaters (empty), Infinite, Chrome, Voxels, Waves, Kinetic,
  Bloom, Sort, Figma. Morph/Fade on Infinite / Waves / Kinetic leave UI Kit
  for Video Embedding
- Human stills unletterboxed; hover uses native WebM aspect (`#2`)

Counts in committed runtime JSON:

| Artifact | Count |
|---|---|
| Videos | 200 (140 AI, 60 Human) |
| Thumbnails on disk | 200 (140 `gai*.jpg` + 60 under `thumbnails/participants/`) |
| Labels | 86 (35 official + 51 walker-invented; provenance mix `human` / `taxonomy`) |
| Human thumbs by slug | Eva 30, HY 17, Joseph 2, Leo 11 |

### 1.3 Architecture (do not rewrite)

```text
private GitHub  shuffleo/reel-yau-ma-tei
  site/          Cloudflare Pages (static)
  data/          private taxonomy, embeddings, analysis
  scripts/       import / validate / ImagePlot / publish bundle
  tests/         Node + Python; Playwright in `npm run test:ci-ui`

R2  reel-yau-ma-tei-media  (public)
  ai/<id><hash>.webm
  participants/<slug>/<id><hash>.webm
```

Runtime is vanilla Three r128 + Tween + Driver.js from CDNs, plus
`site/assets/js/main.js` (~216 KB). Do not add React / R3F / Tailwind / Leva /
Framer to the explorer `package.json`. Size/distance defaults live in
[`explorer-design-defaults.md`](explorer-design-defaults.md) and must not
change unless Leo gives a number. Locked traps (Fit, zoom `/15`, hover
`depthTest`, no ribbons, Observable Plot 0.6.17 only) are listed in the README
under “Explorer contracts.” Treat those as **not bugs**.

### 1.4 Bugs, copy errors, and docs drift

Not a crash list. The explorer boots. These are the things that make it look
unfinished or contradict itself.

| ID | Severity | Issue |
|---|---|---|
| R1 | High for portfolio | Welcome copy still says “UI Kit 是空白畫布.” Help text still says “UI Kit is a blank canvas space for rebuilding chrome later.” The bar now has nine lanes. First-time visitors are told the wrong product. |
| R2 | High for portfolio | No colophon. No Kongcept / Mixed Initiative / 樂地文化 credit, no event date, no Luma / lecture / tldraw / Netlify-AI-video links, no “how this was made,” no consent/credits line. A LocalHost reviewer landing on Pages gets a tool, not a work. |
| R3 | High for portfolio | `html lang="zh-Hant"` and a Chinese welcome; chrome labels are English. LocalHost applications are English-only. Analysis cards already have EN/繁中. The rest of the shell does not. |
| R4 | Medium | UI Kit is a fifth **Space** radio, equal to Video / Pixel / Text / BEAMS. Floaters is an empty `#121212` canvas by design. Reviewers will think the project is broken if they click UI Kit first. |
| R5 | Medium | Human HUD titles are placeholders: `Human pev0001`. `participantSlug` (`eva`, `hy`, `joseph`, `leo`) is in public `video-index.v2.json` and in R2 paths. Fine if that is the agreed public form; not fine if the portfolio should anonymise or name people properly. |
| R6 | Medium | [`browser-playback-checklist.md`](browser-playback-checklist.md) is entirely unchecked. Manual Chrome / Firefox / Safari playback has never been recorded as done. One line still asks for “visible ribbons,” which the README forbids (“ribbons stay gone”). Docs fight each other. |
| R7 | Medium | Desktop-only chrome. The only `@media` in `styles.css` is Analysis at 900px. Five Space radios + Layout + Orbit + Fit will overflow a phone. LocalHost reviewers may open the link on a phone. |
| R8 | Low (stale note) | `planning/deployment-notes.md` still says Cloudflare Pages `Git Provider: No`. **Superseded 10 Dec 2026:** PR #6 auto-deployed a Pages preview (`https://cursor-wrap-up-plan-2026-12.reel-yau-ma-tei.pages.dev`). There is still no in-repo Pages workflow (only `.github/workflows/test.yml`); deploy is the Cloudflare Git integration. Production remains `main`. Update the notes file when someone next touches deploy docs. |
| R9 | Low | Media still on `*.r2.dev`. README already says move to a custom media domain before treating URLs as permanent. |
| R10 | Low | No license (intentional until Leo provides terms). README says so. Hugging Face later cannot ship without this. |
| R11 | Low | Public JSON still carries `participantSlug` and R2 folders named after people. Private `data/participant-media.json` is the archive; the public projection already leaks identity via path. |
| R12 | Hygiene | Checklist vs README on ribbons; welcome vs UI Kit; help vs experiment bar. Fix copy in one pass. |

**Do not “fix” as bugs:** Fit measuring `layoutFitHalf*`, zoom `minDistance = fitDistance / 15`, hover `depthTest = false`, Colorize exclusivity, BEAMS Keyword with no label-hover dim, focus badges without ribbons, Analysis as a Pixel layout not a fifth space, `ui.viewSettings.v3`.

### 1.5 Unfinished experiments (UI Kit and friends)

Vendored under `site/assets/experiments/`. Each named lane (except Floaters)
mounts an iframe island. Media URLs point at local thumbs, one local clip
`experiments/clips/gai0001.webm`, and `/r2/` (Pages rewrite to the public R2
host). Last lane is stored in `ui.uiKitExperiment`.

| Lane | State | Portfolio advice |
|---|---|---|
| **Floaters** | Empty `#121212` canvas. Notes: “Empty placeholder for a future floater experiment.” | Either implement one real floater, or hide the lane, or keep it only behind a Lab flag. Do not leave it as the default UI Kit landing. |
| Infinite | Vendored MIT edoardolunardi/infinite-canvas. Morph/Fade to Video Embedding. | Keep as Lab. Same Codrops pattern Leo listed for HK-Maxxing. |
| Chrome | Vendored shoe-finder chrome (sidebar / minimap / liquid glass). | Lab only. Not the Réel argument. |
| Voxels | Codrops voxel drop on `gai0001` + Taste footer of our thumbs. | Lab. |
| Waves | R3F carousels 4 and 6. Morph/Fade. | Lab. |
| Kinetic | Tower / Spiral collage. Morph/Fade. | Lab. |
| Bloom / Sort / Figma | VFX-JS. Extra WebGL context while mounted; must dispose before hover-play resumes. | Lab. Dual-GPU cost is the experiment. |

Playwright `scripts/check_ui_kit_ui.mjs` covers bar order, Floaters empty,
lane mount/teardown, and Morph 3D. It does not prove every island looks good
or that Safari survives Rapier/WASM.

**Recommendation.** For LocalHost track-record, UI Kit is a **lab**, not a
fifth research space. Default public path: Video Embedding 3D → Analysis.
UI Kit behind `?lab=1` or a “Lab” disclosure. Do not spend wrap-up effort
finishing Floaters unless Leo wants that as the hero.

### 1.6 Leo’s Workflowy UX references vs the site

The Workflowy itself is **not** in this repo and was **not** found as a Notion
page. The list below is from the 10 Dec context brief. Treat it as “inspiration
Leo already named,” not a backlog to implement.

| Reference | What it is | Already in Réel? | Wrap-up? |
|---|---|---|---|
| Lev Manovich / ImagePlot | Still-image cultural analytics; scatter of actual images | **Yes** — 77-feature sidecar, Pixel space, XY Axis, Analysis. Method only; UI not copied. | Credit more visibly. Do not copy ImagePlot UI. |
| [ArtNeuralConstellation](https://arxiv.org/abs/2402.02453) | AI vs human in CLIP / CNN space | **Partially** — CLIP almost never mixes AI and Human kNN; Pixel vs CLIP kNN disagree. Analysis cards 6–8. | Surface this as the “how AI sees 油麻地” sentence for LocalHost. |
| [Nebula](https://github.com/lcoutodemos/Nebula) | Local 3D photo cloud, NL search, Similarity / Time / Colour / Grid | **Partially** — 3D cloud + layouts exist. No plain-language search, no colour layout, no 50k-point renderer. | Park search. Do not port WinUI. |
| [lingbot-map](https://technology.robbyant.com/lingbot-map) | Streaming 3D reconstruction | No | Park. Belongs with the LocalHost *proposal* walking-simulator POC, not this wrap-up. |
| are.na | Board / channel of references | No | Optional “References” colophon links. Do not embed are.na. |
| technohistogram | Histogram-as-history visual | Partial — Pixel histograms live in Analysis / ImagePlot features | Park a dedicated hist UI. |
| video2dataset / img2dataset / [BVD-V-55M](https://huggingface.co/datasets/laion/BVD-V-55M) | Dataset plumbing | No; this repo has its own conversion + R2 pipeline | Park. Relevant to a later HF dataset card, not the explorer. |
| Google Maps / Street View / LION / AI maps | Place vs generated place | No | Park for wrap-up. Named in “rethink 地方感 幸福感 BEAMS.” One map overlay is a **new product**, not a polish pass. |
| [Latent (guardabrazo)](https://latent.guardabrazo.com/) | Saved under `planning/reference/Latent.html` | Interaction cousin (3D clip cloud) | Already used as a reference; no further steal needed. |
| Codrops Infinite Canvas / depth gallery | Spatial image theatres | Infinite is **already a UI Kit lane** | Reuse the *idea* in HK-Maxxing; do not grow Réel’s iframe farm. |

### 1.7 What “wrapped up” means (definition of done)

For LocalHost **track record**, not for research completeness.

A reviewer who is not Leo can:

1. Open https://reel-yau-ma-tei.pages.dev/ on current Chrome (desktop).
2. Read, in English, what the work is, who made it, when, and that participant
   media is used with consent.
3. Enter Free explore without a blank screen; see 200 clips in Video Embedding.
4. Switch to Pixel Information → Analysis and read the homogeneity finding
   (EN or 繁中).
5. Hover a clip and hear/see playback (muted), focus one node, Escape out.
6. Not land on an empty Floaters canvas unless they opted into Lab.
7. Find credits and outbound links (Luma, lectures, Kongcept / Mixed Initiative).

**Out of wrap-up DoD:** Hugging Face dataset; custom media domain; finishing
Floaters; maps / street view / lingbot-map; NL search; new embedding models;
Safari sign-off if Chrome+Firefox pass and Safari is noted as unverified;
visitor accounts; license text until Leo writes terms.

**Evidence to attach when declaring done:**

- Manual Chrome (and if possible Firefox) pass recorded in
  `planning/browser-playback-checklist.md`, with the ribbons line corrected.
- `npm test` and `npm run validate:committed` green.
- `npm run test:ci-ui` green (hover, analysis, XY, focus-video, UI Kit).
- Welcome / help copy matches the product.
- Colophon visible without opening Explore.

### 1.8 Prioritised Réel wrap-up tasks

Do these in order. Stop after P0 if time is tight; P0 alone makes a
portfolio URL.

#### P0 — Make it a work, not a lab dump

| # | Task | Effort | Notes |
|---|---|---|---|
| R-P0-1 | Rewrite welcome + “How to read” so UI Kit is not “blank canvas.” One sentence on the four spaces. Optional: Guided tour still starts on Video Embedding. | S | Copy only. Do not change space IDs. |
| R-P0-2 | Add a colophon / About: title, 20 July 2025, Kongcept + Mixed Initiative + 樂地文化, BEAMS credit (茹國烈 + event S), ImagePlot/Manovich method credit, Recraft+Kling, CLIP/BGE, participant consent line, links (Luma, two lectures, tldraw, original AI-video Netlify). EN default with 繁中 toggle if cheap. | M | New panel or welcome footer. Do not put PII beyond agreed names. |
| R-P0-3 | Take UI Kit off the default public path. Prefer `?lab=1` or a “Lab” disclosure. Default Space remains Video Embedding. Keep the code. | M | Update welcome button: hide “UI Kit” unless lab. Playwright `check_ui_kit_ui.mjs` must still run with the flag. |
| R-P0-4 | English welcome path for LocalHost reviewers (`lang` + copy). Keep 繁中. Mirror Analysis EN/繁中 pattern. | M | Do not machine-translate findings; those already exist. |
| R-P0-5 | Record Chrome playback on live Pages into the checklist. Correct the ribbons line. Note Safari if untested. | S | No code. |

#### P1 — Honesty in the HUD and mobile

| # | Task | Effort | Notes |
|---|---|---|---|
| R-P1-1 | Decide Human titles: keep `Human pev0001`, use keyword + source, or display agreed names. Implement that one choice. | S | Ask Leo first (Q1). `participantSlug` is already public. |
| R-P1-2 | Narrow-viewport pass: collapse Space radios, don’t cover the canvas with chrome, Analysis still readable. Do not redesign 3D nav for touch unless it is free. | M | One breakpoint. Don’t retune `VIEW_SETTING_DEFAULTS`. |
| R-P1-3 | Refresh `planning/deployment-notes.md`: Pages is Git-connected; PRs get branch previews; production is `main`. No in-repo Pages workflow. Do not re-platform. | S | Evidence: Cloudflare bot on PR #6, 10 Dec 2026. |

#### P2 — Lab, only if Leo wants a visible experiment

| # | Task | Effort | Notes |
|---|---|---|---|
| R-P2-1 | Floaters: one real behaviour (billboard float of 200 thumbs) **or** remove the lane from the bar. Empty default is worse than absent. | M | Only if UI Kit stays visible. |
| R-P2-2 | Spot-check Infinite / Waves / Kinetic Morph 3D on Chrome. If an island 404s or CORS-fails, unmount notes + skip, don’t rewrite Codrops. | S | |
| R-P2-3 | Optional: pin Analysis as a “Findings” entry from welcome (third button). Strong for LocalHost. | S | |

#### P3 — Park until after 27 Dec (or until Leo overrides)

- Google Maps / Street View / LION / AI-generated maps
- lingbot-map / 3D reconstruction
- Nebula-style natural-language search
- Hugging Face dataset card (separate window, needs explicit go-ahead)
- Custom R2 domain
- License file
- New CLIP/OpenCLIP/SigLIP encoder (staging benchmarks already exist; do not promote)
- are.na embed, technohistogram as a new layout
- Finishing every UI Kit island to production chrome

---

## 2. HK-Maxxing / *Damnatio memoriae* — plan (no repo yet)

### 2.1 What we found (10 Dec 2026)

**No repo** on `github.com/shuffleo` matching HK-Maxxing, hk-maxxing, damnatio,
or banana. Shuffleo public/private repos visible to this pass: `leolau.hk`,
`reel-yau-ma-tei`, `horse-betting-agent`. **Do not create a repo.**

Notion page, status *In progress*, group *Mean HK Identity*, edited 9 Dec 2026:

- https://app.notion.com/p/4289786d637a80d898ebdad2ec0c2add
- Prompt: “A maximalist kitsch of Hong Kong aesthetics and symbolism. 極致港風. HK-maxxing.”
- Then: “50x Try harder. Add more Hong Kong-ness to the mix. Make the image super Hong Kong”
- Then: “50x Try harder. Add more China-ness to the mix. Make the image super China”
- Link: [Gemini – Neon HK-Maxxing](https://share.gemini.google/KnQ0mHD2sS8O) (fetch from this environment returned 500; almost certainly login-walled)

Context brief (Leo, 10 Dec): 50 Nano Banana Pro images from Gemini; AI-glitchy /
model-collapse-ish; “50” answers 五十年不變; inspired by Réel. Desired site:
morphing glitchy video with pause frames, forensic lens, data viz, annotation;
maybe a 50-round blur/unblur telephone game.

Google Drive search from this environment returned **no files**. Images are
not in this git repo. Adjacent Notion projects (*Average HK Visuals*, *剎那*)
are sibling ideas in *Mean HK Identity* / *Mirrors / Screen Loops* — do not
merge them unless Leo says so.

Workflowy JS list was **not** found in Notion. Brief names: Codrops depth
gallery, infinite canvas, GSAP, Three.js, Theatre.js.

### 2.2 Concept (for the site, not the LocalHost proposal)

*Damnatio memoriae*: erasure of a public image. HK-Maxxing runs the opposite
and the same move at once — pile on 港風 until the model collapses, then pile
on 中風 until Hong Kong is overwritten. Fifty steps as 五十年. The site is a
forensic player of that overwrite, not another latent-space explorer.

Keep it a **different URL and repo** from Réel. Steal patterns (static JSON,
R2, short IDs, Plot for charts), not the 216 KB `main.js` explorer.

### 2.3 Proposed repo structure (create later, not now)

Suggested name: `shuffleo/hk-maxxing` (private, like Réel). Alternative:
`damnatio-memoriae`. Leo picks.

```text
hk-maxxing/
  README.md
  planning/
    wrap-up-plan-2026-12.md   # copy or link back to this file
    prompting-log.md          # Gemini share, round notes, 港風 vs 中風
  docs/
    data-schema.md
    deployment-runbook.md
  site/                       # Cloudflare Pages output
    index.html
    assets/
      css/styles.css
      js/                     # vanilla modules; no explorer monolith
      data/
        iterations.v1.json    # 50 (or 100) image records
        annotations.v1.json   # Leo-authored first
        index-manifest.json
      images/
        iterations/I0001.jpg …  # derived stills, not raw Gemini dumps
        placeholders/           # tiny blur-ups
      vendor/                 # pinned GSAP / Three only if not CDN
  data/                       # private originals, EXIF, prompt dumps
    originals/                # gitignored or Git LFS
    manifests/conversion.json
  scripts/                    # resize, hash, validate, optional R2 upload
  tests/
  wrangler.toml               # pages_build_output_dir = "./site"
  package.json                # test + validate; not a bundler unless Vite is chosen
```

Ignore `media/` / `data/originals/` like Réel. Do not commit raw 4K Gemini
dumps if a 1600px JPEG sidecar is enough for the player.

### 2.4 Tech stack (considering Leo’s named libraries)

Goal: one small site a reviewer can scrub. Prefer **one** motion engine.

| Layer | Recommendation | Why |
|---|---|---|
| Host | Cloudflare Pages + optional R2, same as Réel | Leo already has the account; static fits 50 images. |
| Page | Vanilla HTML/JS modules **or** Vite + vanilla. No React unless Leo insists. | Réel already forbids React in the explorer. Don’t start a second framework war. |
| Playback / morph | **GSAP timeline** (pause, seek, reverse, labels at each of 50 frames) + CSS/WebGL crossfade | Named by Leo. Pause-frames are a timeline problem. `gsap.timeline({ paused: true })` + a scrubber. |
| 3D / depth | **Three.js** only if the depth-gallery path is chosen as the hero | Codrops atmospheric depth gallery (planes on Z, scroll = camera Z) maps cleanly to 50 iterations. |
| Spatial alt | Codrops **Infinite Canvas** as a Lab view, not the home view | Already vendored in Réel UI Kit; steal the *chunk idea*, not the iframe. |
| Sequencer / forensic | **Theatre.js** as optional studio for Leo, not for visitors | Good for timing the glitch and pause holds. Ships extra UI. Phase 2, not Phase 1. |
| Charts | Observable Plot 0.6.x, same pin as Réel | One charting decision across both works. |
| Annotation | Committed JSON + overlay. No visitor writes in Phase 1. | Deadline. Visitor auth is a product. |
| Images | Pages for ≤50 compressed JPEGs; R2 if originals stay large | 50 files do not need a bucket on day one. |

**Phase 1 hero (default if Leo does not pick):** a full-viewport **GSAP
scrubber**: image N crossfades to N+1, tick marks for each round, spacebar
pause, click a tick to inspect. Depth gallery is Phase 2 if the scrubber
feels too flat. Infinite canvas is Lab. Theatre.js is Leo’s editing desk.

**Do not** copy Réel’s four-space explorer. Do not add Rapier, Next islands,
or VFX-JS unless a single glitch pass needs it.

### 2.5 Data model

Runtime JSON camelCase (match Réel public artifacts). Analysis tables use
short feature names (`I_Id`, `A_Id`, …).

**`iterations.v1.json`** — one row per still. Identity is immutable.

| Field | Analysis name | Notes |
|---|---|---|
| `id` | `I_Id` | `i0001` … `i0050` (or `i0100` if both 港 and 中 series exist). Never recycle. |
| `round` | `I_Round` | 1–50 (or 1–50 per series). |
| `series` | `I_Series` | `hk` or `cn` or `hk-then-cn`. **Unknown until Leo confirms** whether Notion’s two “50x” blocks are one sequence or two. |
| `parentId` | `I_ParentId` | Previous still; `null` on round 1. Encodes the telephone chain. |
| `prompt` | `I_Prompt` | Exact Gemini instruction for that round. |
| `seedPrompt` | `I_Seed` | The maximalist kitsch opener. |
| `model` | `I_Model` | e.g. `nano-banana-pro` / Gemini image id Leo actually used. |
| `thumb` | `I_Thumb` | Pages path. |
| `full` | `I_Full` | Pages or R2 key. |
| `sha256` | `I_Hash` | Source file. |
| `width` / `height` | `I_W` / `I_H` | Pixel size of the committed still. |
| `note` | `I_Note` | Optional Leo caption for the pause-frame. |

**`annotations.v1.json`** — Leo-authored in Phase 1. Visitors only if Leo
explicitly wants that (Q7).

| Field | Analysis name | Notes |
|---|---|---|
| `id` | `A_Id` | `a0001` … immutable. |
| `iterationId` | `A_IId` | Join to `I_Id`. |
| `kind` | `A_Kind` | `whole` \| `region` \| `compare`. |
| `body` | `A_Body` | Markdown-ish plain text. EN for LocalHost; 繁中 optional. |
| `author` | `A_Author` | `leo` in Phase 1. |
| `box` | `A_Box` | `{ x, y, w, h }` in 0–1 of the still, for `region`. |
| `compareId` | `A_Cmp` | Other `I_Id` when `kind=compare` (e.g. round 1 vs 50). |
| `createdAt` | `A_Ts` | ISO-8601. |

Forensic overlay reads `A_Box` and draws one rectangle. Compare annotations
drive a split view, not a new coordinate space.

Optional later sidecar `I_SatMed` / `I_PctVer` if Leo wants ImagePlot on these
50. Do **not** join them to Réel CLIP space.

### 2.6 Phased build (only after Leo creates the repo and drops the images)

#### Phase 0 — Intake (blocked on Leo)

- Confirm image count and series (50 vs 50+50).
- Export from Gemini share or a Drive folder Leo names.
- Record prompts per round in `planning/prompting-log.md`.
- Confirm annotation author (Leo only vs visitors).
- Confirm stack: GSAP scrubber vs depth gallery as hero.
- Leo creates the empty private GitHub repo; agent does not.

#### Phase 1 — Forensic player (portfolio minimum)

- Scaffold `site/` static player: 50 stills, timeline, pause, next/prev,
  keyboard.
- `iterations.v1.json` + hashed thumbs.
- About/colophon: title, Nano Banana Pro, 五十年不變, link to Réel as the
  earlier method.
- Deploy to Pages when Leo says publish (not before).
- Effort: **M–L** once files exist.

#### Phase 2 — Annotation + forensic lens

- Overlay for `region` boxes; side panel for `whole` notes.
- Compare view for round 1 vs 50 (and HK vs CN if two series).
- Optional Theatre.js studio for Leo’s timing, compiled out of the public
  bundle.
- Effort: **M**.

#### Phase 3 — Data viz

- One Plot page: round vs a visual statistic, or a simple “collapse”
  reading if ImagePlot is run on the 50.
- Do not clone Réel Analysis (12 cards). One or two charts.
- Effort: **S–M**.

#### Phase 4 — Telephone / blur-unblur (optional)

- 50-round blur/unblur as a *second* mode, not the home view.
- Needs a generation API or precomputed intermediates. If intermediates
  don’t exist, **park**. Do not call Gemini from the public site.
- Effort: **L** and likely past 27 Dec.

#### Phase 5 — Depth gallery / Infinite (Lab)

- Codrops depth gallery as an alternate layout of the same JSON.
- Infinite canvas only if Leo wants “lose the 50” as a feeling.
- Effort: **M** each, after Phase 1.

**Track-record bar for LocalHost:** Phase 1 live + 5–10 of Leo’s annotations
(Phase 2 lite). Depth gallery and telephone game are gravy.

### 2.7 What not to do

- Do not create the GitHub repo from this agent.
- Do not publish images without Leo’s confirmation (Gemini share may be
  private; watermarks / SynthID may matter).
- Do not fold this into `reel-yau-ma-tei`.
- Do not merge *剎那* or *Average HK Visuals* into this site unless Leo
  asks.
- Do not build visitor accounts, comments, or uploads for 27 Dec.

---

## 3. Sequencing against 27 Dec

P0 Réel is the only slice that is fully unblocked today (images, R2, Pages,
consent all exist). HK-Maxxing is blocked on files + a repo Leo creates.

Suggested order of **agent work** after Leo replies to the open questions:

1. Réel P0 (copy, colophon, hide Lab, EN welcome, Chrome checklist).
2. HK-Maxxing Phase 0 intake the hour the images and repo exist.
3. HK-Maxxing Phase 1 player.
4. Réel P1 if P0 is merged.
5. HK-Maxxing Phase 2 annotations if Leo has written any.
6. Everything else waits until after the PDF is in good shape.

If only one site can be “done,” finish **Réel P0**. It is already live and
is the dataset-exploration site named in the LocalHost proposal sketch.

---

## 4. Open questions for Leo

Please answer in-line. Defaults in italics are what this plan will follow if
a later agent has to start without a reply.

### Réel

1. **Human labels in the HUD.** Keep `Human pev0001`, show keyword + AI/Human,
   or show first names (`Eva`, `HY`, `Joseph`, `Leo`)? Public JSON already has
   `participantSlug`. *Default: keyword + source, no first names in the HUD.*
2. **UI Kit on the public URL.** Hide behind `?lab=1`, keep as a Space radio,
   or implement Floaters before 27 Dec? *Default: hide behind lab flag.*
3. **Colophon names.** Confirm the credit line: Kongcept, Mixed Initiative,
   樂地文化, 茹國烈 / BEAMS, participants as a group vs named. *Default:
   organisations named; walkers as “participants” unless Q1 says otherwise.*
4. **English vs 繁中 default.** LocalHost is English-only. *Default: EN
   welcome first, 繁中 toggle, `lang` follows toggle.*
5. **Pages deploy.** **Answered 10 Dec 2026:** Git is connected. PRs get
   Cloudflare branch previews; production tracks `main`. Wrangler notes in
   `deployment-notes.md` are stale. No further question unless Leo wants
   previews turned off so planning PRs do not mint `*.pages.dev` URLs.
6. **Hugging Face.** Still 17–21 Dec and only after an explicit go-ahead?
   *Default: yes. Not part of this wrap-up DoD.*

### HK-Maxxing

7. **Where are the 50 images?** Gemini share, local disk, Drive folder, phone?
   Can Leo drop a zip or a folder path? This environment cannot open
   `https://share.gemini.google/KnQ0mHD2sS8O`.
8. **50 or 100?** Notion has two “50x” blocks (Hong Kong-ness, then
   China-ness). Is that one chain of 50, two chains of 50, or 50 HK followed
   by 50 CN? *Default: one chain of 50 until shown otherwise.*
9. **Annotation by whom?** Leo-only committed JSON, or visitors writing in
   public? *Default: Leo-only for track-record. Visitors after 27 Dec.*
10. **Hero interaction.** GSAP scrubber, Codrops depth gallery, infinite
    canvas, or Theatre.js studio? *Default: GSAP scrubber; depth gallery as
    Phase 5.*
11. **Repo name and visibility.** `hk-maxxing` vs `damnatio-memoriae`;
    private vs public. *Default: private `shuffleo/hk-maxxing`, created by
    Leo.*
12. **Publish.** May a Pages URL go public before 27 Dec, or is local/demo
    enough for the portfolio PDF? *Default: do not publish until Leo says so.*
13. **JS libraries — confirm the Workflowy list.** Please paste or screenshot
    the list if it is longer than Codrops depth gallery, infinite canvas,
    GSAP, Three.js, Theatre.js. *Default: that set only.*
14. **Telephone game.** Are blur/unblur intermediates already generated, or
    is that a wish? *Default: park Phase 4 unless files exist.*
15. **Relation to Réel.** Should HK-Maxxing link to
    https://reel-yau-ma-tei.pages.dev/ as “method from the Yau Ma Tei walk”?
    *Default: yes, one sentence in the colophon.*

---

## 5. Pointers

- Live site: https://reel-yau-ma-tei.pages.dev/
- Repo: https://github.com/shuffleo/reel-yau-ma-tei (private)
- Event: https://luma.com/27f132bt
- Rundown: https://mixedinitiative.notion.site/R-el-AI-20b9786d637a80f1aa32f31e9110138a
- Lectures: https://www.youtube.com/watch?v=sWVHOj37WVY ,
  https://www.youtube.com/watch?v=DZWtmCuVL5Y
- HK-Maxxing Notion: https://app.notion.com/p/4289786d637a80d898ebdad2ec0c2add
- LocalHost call: https://localhost-hk.xyz/
- Explorer contracts: [README](../README.md), [explorer-design-defaults.md](explorer-design-defaults.md)
- Findings: [`data/analysis/imageplot-findings.md`](../data/analysis/imageplot-findings.md)
