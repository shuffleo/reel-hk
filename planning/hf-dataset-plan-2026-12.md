# Hugging Face dataset plan — Réel 香港：油麻地 AI 遊

**Status:** planning only. Do not upload, publish, deploy, rewrite data files, or delete anything until Leo confirms the decisions in §8.

**Prepared:** 10 December 2026, from the committed repo `shuffleo/reel-yau-ma-tei` plus the LocalHost context brief. No media was copied out of R2 except read-only `HEAD` checks on two public objects.

**Goal:** turn the existing Réel corpus into a citable Hugging Face dataset, as track record for the LocalHost open call (deadline 27 December 2026, 23:59 HKT). Leo has confirmed participant consent exists. Consent does not by itself settle licence, gating, bystander privacy, or generator ToS.

The exploration website stays the public interface. Hugging Face is the loadable, versioned corpus with a dataset card. Stable IDs (`gaiNNNN`, `pevNNNN`, `phyNNNN`, `pjoNNNN`, `pleNNNN`, `lbl…`) must not be recycled or remapped.

---

## 1. Inventory

Nothing below invents files that are not in Git, R2, or the documented local `media/` layout. Sizes for Git artifacts are `du` on this checkout. Source/WebM byte totals come from `data/manifests/delivery-summary.json` (generated 2026-08-07). R2 is already **public** (`https://pub-a45ce3f33c7040d9b08abe06a8db39ef.r2.dev`); a private GitHub repo does not hide those objects.

### 1.1 Video corpus (200 clips)

| Collection | Count | IDs | Source on disk (gitignored) | Delivery | Where it lives now |
|---|---|---|---|---|---|
| Recraft → Kling AI | 140 | `gai0001`–`gai0140` | `media/genai/recraft-kling/source/*.mp4` | VP9/Opus WebM, max long edge 1080, 30 fps | R2 `ai/<id><hash8>.webm`; public index `site/assets/data/video-index.v2.json` |
| Participant / Human | 60 | Eva `pev` 30, HY `phy` 17, Leo `ple` 11, Joseph `pjo` 2 | `media/participant-videos/<slug>/source/` | same WebM profile | R2 `participants/<slug>/<id><hash8>.webm`; same public index |

**Bytes (delivery-summary):**

| | Source (MP4/MOV) | WebM | Reduction |
|---|---|---|---|
| AI | 1.045 GB (mean ~7.5 MB) | 158 MB (mean ~1.13 MB) | — |
| Human | 825 MB (mean ~13.8 MB) | 260 MB (mean ~4.34 MB) | — |
| **Total** | **1.870 GB** | **418 MB** | **77.63%** |

This checkout has **no** `media/` and **no** `Participant videos/` folder. Originals and local WebMs are ignored (`.gitignore`). Publishing therefore means either (a) Leo’s machine still has `media/`, or (b) download the 200 public R2 WebMs. Do not treat R2 as a lossless archive of the phone files.

**Formats:**

- AI sources: 140 × `.mp4`.
- Human sources: 47 × `.mp4`, 13 × `.mov` (all Joseph + all Leo).
- Delivery: 200 × `.webm` / VP9. Audio: Opus on 199 clips; **`pjo0002` has no audio stream**.
- WebM frame sizes after encode: AI 139× `608×1080` + 1× `610×1080`; Human 30× `480×848`, 15× `480×640`, 13× `608×1080`, 2× `464×832`.
- Durations: AI almost fixed (~10.03–10.06 s, total ~23.5 min). Human 5.5–50.9 s (mean 17.1 s; 28 clips >15 s; 5 clips >30 s; total ~17.1 min).

**Prompt:** not stored as a per-row field. The event form is 「最油麻地的___」 / Cantonese 「最油麻地嘅___」 (visible in Joseph’s original filenames). Reconstruct `G_Prompt` as that template filled with the official keyword (AI) or the walker tags (Human). Do not invent English prompts.

**Generator:** one pipeline only. `data/model-pipelines.json` → `recraft` (image) + `kling` (video), slug `recraft-kling`. Public AI rows already publish `imageModel`, `videoModel`, `pipelineSlug`, `pipelineLabel`. Recraft stills that fed Kling are not a separate committed collection (the tldraw board is an external reference).

### 1.2 Stills / thumbnails (200 JPEGs, in Git)

| Set | Count | Path | Typical size | Bytes |
|---|---|---|---|---|
| AI stills | 140 | `site/assets/images/thumbnails/gaiNNNN.jpg` | 139× `720×1280`, 1× `720×1276` | 9.8 MB |
| Human first frames | 60 | `site/assets/images/thumbnails/participants/<id>.jpg` | scaled into a 256×455 box, **no pad/letterbox** | 3.0 MB |
| 8×8 blur-ups | 200 | `site/assets/data/thumbnail-placeholders.v1.json` (`jpegBase64`) | 8×8 JPEG | 115 KB sidecar |

Frame policy (embeddings + ImagePlot): AI thumbnail at `00:00:01`; Human first decodable frame at t=0 (`data/manifests/participant-first-frames.json`). Still frames are **not** the videos.

**Excluded stills (not in Git, not on R2, not on the site):** Joseph Lin’s 13 JPEGs, moved by `scripts/media_pipeline.py` to `media/participant-videos/joseph/excluded-stills` when that legacy folder exists. Default for HF: keep them out, same as the site. Including them needs a separate consent/review pass.

### 1.3 Labels and BEAM(S)

| Artifact | Location | Count / shape | Public? |
|---|---|---|---|
| Canonical taxonomy | `data/beams-taxonomy.json` | 5 categories × 7 official keywords = 35 | Private source; hashed public copy `site/assets/data/beams-taxonomy.v1.json` |
| Public label index | `site/assets/data/label-index.v1.json` | **86** labels: 8 taxonomy-only, 27 taxonomy+human, 51 human-only | Yes |
| Participant archive | `data/participant-media.json` | 60 videos, **183** `tagMappings`, all `reviewStatus: approved` | Private repo (full names, original paths, `rawTag`) |
| Mapping index | `data/beams-tag-mappings.json` | keyed by video id, 60 keys | Private repo |
| Curator log | `planning/beams-review.md` | 74 exact-label + 109 curator decisions; 9 `轉 tag` remaps | Private repo |

Public Video/Label rows use `beamsLabel` when a remap exists; otherwise `rawTag`. The nine remaps (shop/place names → official keywords) are: 利和秤號→老字號, 基道小學→校園, 天后廟→信仰, 工藝→手工藝, 時間流動→時間觀, 果欄→檔口, 生果批發→檔口, 百老匯電影中心→娛樂, 陳枝記→老字號. Original strings remain in the private archive.

Official keywords with **zero** Human clips (from `data/analysis/imageplot-findings.md`): 反面教材, 妖魔鬼怪, 屎橋, 廢水, 殖民色彩, 泳池, 甜品, 祠堂.

### 1.4 Embeddings, coordinates, edges

These are **derived**, not media. Do not mix CLIP, BGE, and Pixel by cosine — three spaces, not one.

| Artifact | Size | Contents | Local-path leak? |
|---|---|---|---|
| `data/manifests/video-embeddings-v2.json` | 4.7 MB | 200 × CLIP ViT-L/14 **768-d** vectors + 3D t-SNE reducer metadata | **Yes:** `imagePath` is `/Users/shuffleo/Github/…`; `model.weightsPath` is a home-dir cache path |
| `data/manifests/label-embeddings-v1.json` | 2.7 MB | 86 × BGE-M3 **1024-d** vectors (`BAAI/bge-m3` rev `5617a9f6…`) | Model card is clean; no video PII |
| `site/assets/data/video-index.v2.json` | 164 KB | 200 public rows; 3D CLIP t-SNE in `coordinates` | No local paths |
| `site/assets/data/projections/video-2d-v1.json` | 25 KB | 200 × 2D t-SNE (cosine) | No |
| `site/assets/data/projections/label-2d-v1.json` | 12 KB | 86 × 2D UMAP | No |
| `site/assets/data/projections/video-pixel-2d-v1.json` / `-3d-` | 26 / 31 KB | PCA of ten curated `IP_*` axes (`video-pixel-v1`) | No |
| `site/assets/data/video-similarity-edges.v1.json` | 2.2 MB | 19 900 undirected CLIP pairs | No |
| `site/assets/data/label-similarity-edges.v1.json` | 462 KB | 3 655 BGE pairs | No |
| `site/assets/data/video-pixel-similarity-edges.v1.json` | 47 KB | 462 Pixel-feature pairs | No |
| `data/manifests/ai-vector-space-v1.json` | small | Legacy AI-only space; **non-reproducible**, embeddings not stored | Document as historical only |

Staging copies under `data/manifests/staging/` (PCA/UMAP/t-SNE candidates, encoder benchmarks) are review artifacts. Do not publish them as the dataset.

### 1.5 ImagePlot / Pixel features

| Artifact | Size | Role |
|---|---|---|
| `data/analysis/imageplot-features.v1.csv` | 141 KB | Canonical table: `V_Id`, `V_Source`, `V_Thumb`, `V_FramePolicy`, `V_ImgHash`, 77× `IP_*` |
| `data/analysis/imageplot-features.v1.json` | 65 KB | Lineage + records |
| `site/assets/data/imageplot-features.v1.json` | 430 KB | Public compact sidecar (`id` + `IP_*`) |
| `site/assets/data/pixel-analysis.v1.json` | 77 KB | 12 Analysis cards + per-video plot points |
| `data/analysis/imageplot-findings.md` + `imageplot-stats.md` + CSVs + 3 PNGs | small | Reading and tests (“homogeneity, not collapse”) |

Extractor: ImagePlot 2.2–parity from **committed thumbnails only**, never `media/`. Column names already follow the short `V_*` / `IP_*` convention; keep them on Hugging Face.

### 1.6 What is **not** in this repo

- Original Recraft stills as a numbered set (external tldraw: `https://www.tldraw.com/p/DMTrmaW180DfkrKY5MlkW`).
- Per-clip Recraft/Kling job IDs, seeds, or full English prompts.
- GPS / street-view / Google Maps traces (Workflowy ideas, not data).
- Joseph’s 13 JPEGs.
- A licence file. README: “No license is asserted because distribution and reuse terms have not been provided.”
- The string “Kongcept” — event pages in-repo credit Mixed Initiative. Kongcept belongs on the dataset card only if Leo confirms the credit line.

### 1.7 Event facts to pin before the card

| Fact | Source | Conflict? |
|---|---|---|
| Walking tour + workshop | `planning/event-context.md`, README | — |
| Date **20 July 2025** | README, event-context, ImagePlot findings | Context brief says **19 July 2025**. Resolve before the card. |
| Meeting point | Context brief: 樂地文化, 38 Portland St, Yau Ma Tei | Not in Git JSON |
| Organizers | Brief: Kongcept + Mixed Initiative | Repo: Mixed Initiative only |
| Luma | `https://luma.com/27f132bt` | — |
| Lecture recordings | YouTube `sWVHOj37WVY`, `DZWtmCuVL5Y` | External; do not ingest into the dataset |
| Site | `https://reel-yau-ma-tei.pages.dev/` | Public |
| Consent | Leo, 10 Dec 2026, for “the dataset” | Scope vs Hugging Face / training / commercial use still a Leo decision |

---

## 2. Proposed Hugging Face structure

### 2.1 Why not video2dataset shards as the primary layout

[video2dataset](https://github.com/iejMac/video2dataset) and [img2dataset](https://github.com/rom1504/img2dataset) shine at **URL-scale** scrape → sharded WebDataset/parquet (LAION BVD-V-55M class). This corpus is 200 videos / 418 MB WebM / 13 MB JPEGs. Hugging Face [VideoFolder](https://huggingface.co/docs/hub/datasets-video) + `metadata.jsonl` is the native viewer path, keeps stable IDs in filenames, and does not invent shard keys.

Use video2dataset later only if the corpus grows (second neighbourhood, rerun tours) or Leo wants a `webdataset` config for training loaders. Do not re-download from random URLs; the authority is this repo’s IDs + R2 keys + source hashes.

### 2.2 Repo identity (Leo decides)

Suggested Hub id: **`shuffleo/reel-yau-ma-tei`** (matches GitHub). Alternatives: a Kongcept/Mixed Initiative org, or `leolau/reel-yau-ma-tei`. Create as **dataset** type. First push **private or gated**; flip public only after §8.

YAML on the dataset card should set `drop_labels: true` so folder names (`ai`, `human`) are **not** treated as class labels. Force modality tag `video`. Custom split names (`ai` / `human`) are allowed; do **not** fake a train/test split on 200 cultural-analytics clips.

### 2.3 File layout (staging folder, not this Git repo)

Build a **separate staging directory** on Leo’s machine (or a throwaway disk). Do not commit WebMs into `shuffleo/reel-yau-ma-tei`.

```text
reel-yau-ma-tei-hf/                 # staging only
├── README.md                       # dataset card (Hub README)
├── videos/
│   ├── ai/
│   │   ├── gai0001.webm            # copy/rename from R2 or local WebM
│   │   └── …                       # 140 files; filename = V_Id + .webm
│   ├── human/
│   │   ├── pev0001.webm
│   │   └── …
│   └── metadata.jsonl              # 200 lines; file_name relative to this file
├── stills/
│   ├── ai/gai0001.jpg
│   ├── human/pev0001.jpg
│   └── metadata.jsonl
├── labels/
│   └── metadata.jsonl              # 86 rows, no media
├── beams/
│   └── taxonomy.json               # copy of public beams-taxonomy.v1.json
└── analysis/                       # optional second wave
    ├── imageplot-features.parquet  # V_* + IP_*
    ├── video-embeddings.parquet    # V_Id + CLIP_768 (paths stripped)
    └── label-embeddings.parquet    # L_Id + BGE_1024
```

Hub YAML sketch:

```yaml
configs:
  - config_name: videos
    drop_labels: true
    data_files:
      - split: ai
        path: videos/ai/*.webm
      - split: human
        path: videos/human/*.webm
  - config_name: stills
    drop_labels: true
    data_files:
      - split: ai
        path: stills/ai/*.jpg
      - split: human
        path: stills/human/*.jpg
  - config_name: labels
    data_files:
      - split: all
        path: labels/metadata.jsonl
```

If the Dataset Viewer is picky about WebM, keep WebM as the **canonical** bytes (same as the site) and add an optional `videos_mp4` config only if a local transcode is justified. Do not silently re-encode without writing a new conversion manifest.

### 2.4 Columns (short names, matching existing `V_*` / `IP_*`)

`file_name` is required by VideoFolder/ImageFolder. Everything else uses the project’s short feature names.

**`videos` rows (200)**

| Column | Type | Source | Notes |
|---|---|---|---|
| `file_name` | string | staging path | e.g. `ai/gai0001.webm` or `human/pev0001.webm` |
| `V_Id` | string | `video-index.v2.json` `id` | Immutable |
| `V_Source` | `AI` \| `Human` | same | Public categorical values already used on the site |
| `V_Dur` | float | `durationSeconds` | Seconds |
| `V_R2Key` | string | `r2Key` | Provenance to the live site object |
| `V_SrcHash` | string | `original.sha256` / conversion `sourceHash` | 64-hex; join to conversion manifest |
| `V_Thumb` | string | thumbnail path | Site-relative, for join to `stills` |
| `B_Cat` | string | `categoryCode` | Primary BEAMS letter |
| `B_Cats` | list[string] | `categoryCodes` | Human clips may span several |
| `K_Name` | string | `label` | Primary keyword (official or walker) |
| `K_Names` | list[string] | `labels` | Full public tag projection |
| `G_Pipe` | string \| null | `pipelineSlug` | `recraft-kling` on AI; **null on Human** |
| `G_Img` | string \| null | `imageModel` | `recraft` / null |
| `G_Vid` | string \| null | `videoModel` | `kling` / null |
| `G_Prompt` | string | reconstructed | `最油麻地的{K_Name}` for AI; documented template + `K_Names` for Human |
| `P_Slug` | string \| null | `participantSlug` | `eva` / `hy` / `joseph` / `leo`; **null on AI** |
| `P_Seq` | int \| null | `sequence` | Weak field (mostly `1`); keep but do not over-interpret |
| `XY_Vid3` | list[float] | `coordinates` | 3D CLIP t-SNE (`video-v2`) |
| `XY_Vid2` | list[float] | `projections/video-2d-v1.json` | 2D t-SNE |
| `XY_Pix3` | list[float] | `coordinatesPixel` / pixel-3d | Pixel PCA |
| `XY_Pix2` | list[float] | pixel-2d | Pixel PCA |

Do **not** put `P_Name` (“Eva Ng”, …) on the public table. Private archive keeps legal names. Do **not** copy `localSource`, `imagePath`, or `/Users/shuffleo/…` onto the Hub.

Optional nested column `B_Map` (Human only): list of `{rawTag, B_Cat, K_Name, reviewStatus}` from `tagMappings`, so remaps stay auditable without dumping home-dir paths.

**`stills` rows (200)** — `file_name`, `V_Id`, `V_Source`, `V_FramePolicy`, `V_ImgHash`, plus the 77 `IP_*` columns already in the CSV.

**`labels` rows (86)**

| Column | Source |
|---|---|
| `L_Id` | `label-index.v1.json` `id` |
| `L_Text` | `text` |
| `L_Prov` | `provenance` (`taxonomy` / `human`) |
| `B_Cat` | `categoryCode` |
| `V_Ids` | `matchingVideoIds` |
| `V_N` | `matchingVideoCount` |
| `XY_Lab3` | 3D BGE coordinates |
| `XY_Lab2` | 2D UMAP |

### 2.5 Provenance rules

1. **ID is identity.** Filename stem = `V_Id`. R2 key stays in `V_R2Key` even if Hub bytes are a copy.
2. **Hashes.** Carry `V_SrcHash` (source SHA-256) and, if uploading WebMs from R2, record the object ETag/Content-Length in a small `delivery-copy.json` next to the card (not necessarily a Hub config).
3. **Generator vs walker.** AI rows have `G_*` and no `P_Slug`. Human rows have `P_Slug` and no `G_*`.
4. **Keyword vs raw tag.** Public `K_Names` = site projection. Private `rawTag` can ship as `K_Raw` if Leo wants the nine shop-name remaps visible; default **yes** for research honesty, after the privacy pass in §4.
5. **Embeddings.** If included, strip paths; store only `V_Id` + vector + `vectorSpaceVersion` + model id/revision. Keep CLIP and BGE in **separate** parquet files.
6. **Do not publish** conversion FFprobe dumps, migration reports, or staging encoder benchmarks.

### 2.6 What to ship in v1 vs v1.1

**v1 (track-record, before 27 Dec if Leo says go):** `videos` + `stills` + `labels` + taxonomy + dataset card. Coordinates on the video/label rows. ImagePlot `IP_*` on stills. No 768-d CLIP dump required for a credible card.

**v1.1 (optional, after the call or in parallel if easy):** embeddings parquets, Pixel/CLIP/BGE edge tables, findings markdown as `analysis/` documentation (not a loadable split).

**Out of v1 unless Leo explicitly asks:** source MP4/MOV (1.87 GB, gitignored), Joseph’s 13 JPEGs, lecture YouTube rips, tldraw Recraft stills, local WebM duplicates of R2.

---

## 3. Dataset card contents

Hub `README.md` with YAML metadata, then prose. Draft card (planning only; not uploaded to Hugging Face): [`hf-dataset-card-draft.md`](hf-dataset-card-draft.md). This section is the outline so Leo can edit claims.

### 3.1 YAML (fill after §8)

```yaml
pretty_name: "Réel 香港：油麻地 AI 遊"
language: [zh, yue, en]
license: TBD          # Leo: see §8
pretty tags:
  - video
  - hong-kong
  - yau-ma-tei
  - cultural-analytics
  - beams
task_categories: []   # not a benchmark; omit or use "other"
size_categories: n<1K
configs:              # as in §2.3
drop_labels: true
```

If gated, add `extra_gated_prompt` / `extra_gated_fields` (non-commercial checkbox, “I will not identify bystanders or shop owners”, “I will not train generative models on participant audio/faces” — Leo’s wording).

### 3.2 Description

Réel 香港：油麻地 AI 遊 is a paired corpus of **140 Recraft→Kling clips** generated from a closed deck of **35 BEAM(S) keywords** (prompt form 「最油麻地的___」) and **60 participant phone clips** recorded on a walking tour in Yau Ma Tei, Hong Kong. The work asks what a commercial image/video pipeline preserves, flattens, or omits relative to people standing on the street with the same vocabulary.

Point to the live explorer: `https://reel-yau-ma-tei.pages.dev/`. State that Hugging Face is the archival/loadable copy; the site is the spatial interface (CLIP / Pixel / BGE / BEAMS spaces, not one merged map).

### 3.3 Collection method

- **Before the walk:** 4 AI clips per official keyword (35×4=140), Recraft still → Kling ~10 s video. One pipeline only.
- **Walk:** participants picked keywords (and invented others), filmed short clips. Counts: Eva Ng 30, HY 17, Joseph Lin 2 videos (+ 13 JPEGs excluded), Leo 11.
- **Taxonomy:** BEAM(S) — B 信念和價值觀 Belief and Value; E 日常生活風格 Everyday Lifestyle; A 藝術和創造 Arts and Creation; M 記憶 Memories; S 主觀體驗概念 Subjective exp. & ideas. Exact official labels auto-approved; other tags curator-mapped; 183/183 mappings approved.
- **Delivery encode:** VP9 CRF 34, Opus 96 kbps when audio exists, longest edge 1080, 30 fps.
- **Analysis stills:** committed JPEGs; ImagePlot-parity 77 features; CLIP ViT-L/14 on those stills; BGE-M3 on label text. Finding in-repo: “homogeneity, not collapse” (AI stills more saturated; walkers more midtones/grey; walkers more vertical edges).

Date, meeting point, and co-organiser line wait on Leo (§8).

### 3.4 Intended uses

- Cultural analytics / dataset-as-artwork (Ridler-style: labelling is part of the work).
- Teaching and LocalHost-adjacent research on whose data / whose Hong Kong.
- Reproducing the published Pixel/CLIP/BGE measurements with the same IDs.
- Non-extractive visualisation (the existing explorer, new views).

### 3.5 Limitations (must be on the card)

- n=200, one neighbourhood, one afternoon, four cameras, **one** AI pipeline. Not a sample of “Hong Kong” or “generative video”.
- Eight official keywords have no Human clip.
- Stills ≠ videos; motion, soundscape, and 50 s walker takes are out of scope of ImagePlot.
- CLIP/BGE/Pixel spaces are not cross-comparable.
- `G_Prompt` is reconstructed from the event template, not an API log.
- WebM is a lossy derivative of phone MP4/MOV.
- AI clips may themselves depict plausible faces/shops that nobody consented to as photographs of real people — they are synthetic, but can still stereotype.
- Participant consent ≠ bystander or shop-owner consent (§4).
- Legacy AI vector space is unreproducible; ignore it.

### 3.6 Consent and licence

- Participants consented (Leo, 10 Dec 2026). Card should say **what** they consented to, in Leo’s words, once he pastes them.
- Licence is **unset** in Git. Hub will not show a badge until Leo picks one (§8).
- Recraft and Kling terms may restrict redistribution of generated media independently of participant consent. Card should say “AI rows are outputs of named commercial tools; check those vendors’ terms before reuse.”
- Recommended default to discuss: **CC BY-NC 4.0** for the pack as a whole, plus a gated checkbox against generative training on Human rows. Alternatives: CC BY-NC-SA 4.0; a custom research licence; `other` with full text. Avoid CC BY / CC0 while faces and shopfronts are in the Human videos.

### 3.7 Credits (confirm with Leo)

| Role | Credit |
|---|---|
| Concept / walk / dataset | Leo Lau |
| Walking tour / workshop | Mixed Initiative; **Kongcept** if Leo confirms |
| Participants | Eva Ng, HY, Joseph Lin, Leo — **or** slugs only, if names should stay off the Hub |
| BEAM(S) vocabulary | as used at the event (name the source if it is not original) |
| AI tools | Recraft, Kling |
| Embeddings | OpenAI CLIP ViT-L/14; BAAI/bge-m3 |
| Still-feature method | Lev Manovich / Cultural Analytics / ImagePlot as **methodological** credit only (formulas reimplemented; UI not copied) |
| Hosting of the explorer | Cloudflare Pages + R2 (not a rights holder) |

Do not claim Hugging Face, LocalHost, or vendor logos as co-authors.

---

## 4. Privacy review (required even with consent)

The site + public R2 already make Human WebMs fetchable by URL (`planning/deployment-notes.md`). Publishing to Hugging Face **adds** Dataset Viewer, `load_dataset`, search, and a stable citation — it does not create the first public copy. Gating HF does **not** un-publish R2. Treat R2 and HF as one distribution surface when deciding “public vs gated”.

### 4.1 Must review before v1 (Human, 60 clips)

Watch every Human WebM (or first-frame still + audio) and tick:

| Risk | Why it matters | Default if unsure |
|---|---|---|
| **Bystander faces** | Street tour; PDPO-adjacent; consent is from walkers, not passers-by | Blur, drop clip, or keep gated-only |
| **Participant faces** | Filming each other / reflections | Confirm consent covers Hub + stills |
| **Voices** | 59/60 clips have Opus audio (`pjo0002` silent) | Strip audio for a `human_muted` split, or gate |
| **Shop owners / staff** | Interiors, counters, faces behind stalls | Same as bystanders |
| **Identifiable shopfronts** | Tags already name 陳枝記, 利和秤號, 基道小學, 百老匯電影中心, 天后廟, 果欄 | Keep `K_Raw` but consider not boosting with GPS or street numbers |
| **Minors** | 校園 / 基道小學 as keyword; school-adjacent footage | Drop or blur if any child is recognizable |
| **Audio of third parties** | Market noise vs a recorded conversation | Mute if a private conversation is intelligible |

AI clips: scan for photoreal faces that could be mistaken for real Yau Ma Tei residents; disclose “synthetic, may resemble living persons.”

### 4.2 Metadata PII to strip or keep off Hub

| Field | In repo? | Hub? |
|---|---|---|
| Legal names Eva Ng, Joseph Lin, … | `data/participant-media.json` | Default **no**; `P_Slug` only |
| Original filenames with hashtags | same `original.filename` | Optional; they encode tags already in `K_Names` |
| `localSource` / `/Users/shuffleo/…` | `ai-videos.json` (public Pages!), embeddings | **Never** on Hub; consider stripping from Pages in a later site PR |
| Meeting address 38 Portland St | brief only | Card prose is enough; not a column |
| Joseph’s 13 JPEGs | local excluded folder | **Out** unless a new consent pass |

`site/assets/data/ai-videos.json` still ships `localSource` and `original.path` on the public site. That is a separate hardening task, not this plan’s upload.

### 4.3 Suggested privacy posture for LocalHost timing

1. **Card + stills + labels + AI videos** can be public: synthetic, official keywords, no walker audio.
2. **Human videos** start **gated** (manual or auto-approve with checkboxes), even though R2 is public, so Hub scrapers and `load_dataset` bots hit a gate.
3. Longer term, decide whether R2 should stay world-readable. Out of scope until Leo asks.

This split also matches “whose data”: the closed AI deck is easy to cite; the walkers’ street is slower.

---

## 5. Tooling and relation to the website

### 5.1 Build (local, after decisions)

1. Copy `.env.example` → local `.env` (already has the public `R2_BASE_URL`). **Do not commit.**
2. Script (new, later PR): read `video-index.v2.json` + `participant-media.json` + ImagePlot CSV → write `metadata.jsonl` + download/copy WebMs named `{V_Id}.webm`.
3. Prefer **local WebMs** from `media/**/webm/` if present (byte-identical to the conversion manifest). Else `curl` each `R2_BASE_URL + "/" + r2Key`.
4. Copy committed JPEGs into `stills/` (already in Git; no R2 needed).
5. Validate: 140+60 files; every `V_Id` in jsonl; hashes if local sources exist; `python -c "from datasets import load_dataset; load_dataset('path', 'videos')"` against the staging folder.
6. **Do not** run `scripts/upload_r2.py`. **Do not** change `site/assets/data/`.

`huggingface_hub` / Hub CLI (`hf`):

```bash
# after Leo logs in on his account — not in this agent session
hf auth login
hf repos create shuffleo/reel-yau-ma-tei --type dataset --private --exist-ok
hf upload shuffleo/reel-yau-ma-tei ./reel-yau-ma-tei-hf . --repo-type dataset --private
```

~418 MB + 13 MB stills is a single `hf upload`, not `upload-large-folder`. Create the Hub repo **private** first. Enable gating in the Hub UI. Switch to public only with an explicit message from Leo.

Dataset Viewer: after upload, `https://datasets-server.huggingface.co/is-valid?dataset=shuffleo/reel-yau-ma-tei` and `/splits`, `/first-rows`. Viewer parquet-izes metadata and **stores video URLs, not bytes**, up to the 5 GB auto-convert cap (this set is well under).

### 5.2 video2dataset / img2dataset — when they actually help

| Tool | Use here? |
|---|---|
| **VideoFolder + jsonl** | **Yes, v1.** |
| video2dataset | Only if Leo wants sharded `webdataset` tars for a future training config. Input table should be **this** metadata (ids, local/R2 URLs), not a web scrape. |
| img2dataset | Not for 200 JPEGs already in Git. Use if a later dump of Recraft stills comes as URLs. |
| `datasets` ImagePlot parquet | Optional v1.1; CSV already exists. |

### 5.3 How HF relates to the explorer

```text
private GitHub  --Pages-->  reel-yau-ma-tei.pages.dev  --fetch-->  public R2 WebMs
        |                         ^
        | hashed JSON, thumbs     | same V_Id
        v                         v
   (this plan)  Hugging Face dataset card + files
```

- **Same IDs.** A Hub row `V_Id=gai0001` is the site node `data-node-id=gai0001`.
- **Same hashes.** `V_SrcHash` / conversion manifest remain the lineage.
- **Different jobs.** Site = interaction, four spaces, neighbourhood edges. HF = download, citation, `load_dataset`, LocalHost appendix.
- **Do not** point the production site at Hub video URLs. R2 stays the playback CDN.
- **Do** put the Hub URL on the site footer/card and the Hub card link back to Pages, Luma, and Mixed Initiative Notion — after publish.
- Embeddings on HF are a **snapshot** of `video-v2` / `label-v1`. If the site later promotes a new reducer, bump a dataset revision rather than silently rewriting rows.

---

## 6. Sequenced tasks

Effort is **work size**, not a calendar. LocalHost submission can cite this plan + the live site even if Hub upload waits for Leo’s go-ahead (game plan had 17–21 Dec for publish **only with confirmation**).

| # | Task | Size | Depends on | Definition of done |
|---|---|---|---|---|
| 0 | Leo completes §8 checklist | S | — | Written answers in this file or a follow-up note |
| 1 | Resolve event date (19 vs 20 Jul) and Kongcept credit | S | 0 | One sentence for the card |
| 2 | Human privacy pass (60 clips + audio + stills) | M | 0 | Spreadsheet: keep / mute / blur / drop per `V_Id` |
| 3 | Recraft/Kling ToS skim for redistribution | S | 0 | Quote or paraphrase in the card Limitations |
| 4 | Paste consent scope onto the card draft | S | 0 | What Hub users may do with Human rows |
| 5 | Staging exporter script (jsonl + copy/download WebMs, strip paths) | M | 0, 2 | `load_dataset` on staging; 200/200 IDs; no `/Users/` strings |
| 6 | Dataset card draft (English; LocalHost is English-only) | M | 1, 3, 4 | README with YAML, collection, uses, limitations, credits |
| 7 | `hf` upload **private** | S | 5, 6 | Repo exists; Viewer `is-valid`; first-rows show `V_Id` |
| 8 | Enable gating + extra fields if chosen | S | 7 | Gate page matches §3.1 |
| 9 | Spot-check 5 AI + 5 Human in Viewer; compare hashes to conversion manifest | S | 7 | Written check log |
| 10 | Leo explicit “publish public / stay gated” | S | 8, 9 | Hub visibility matches the decision |
| 11 | Cross-links (site footer, proposal PDF, this planning doc URL) | S | 10 | No upload of proposal by an agent |
| 12 | Optional v1.1 embeddings parquet | S–M | 7 | Paths stripped; separate config; spaces not mixed |

**Out of scope for this plan:** merging PRs, changing JSON indexes, R2 ACL changes, deleting Joseph’s stills, submitting LocalHost, creating an HF account for Leo.

---

## 7. Definition of done (the dataset, not this planning PR)

v1 is done when **all** of the following hold:

1. Hub dataset repo exists under the chosen id, with a card that states collection method, BEAM(S), consent, licence, limitations, and credits.
2. `videos` config has 140 `ai` + 60 `human` (or fewer if the privacy pass dropped rows, with dropped IDs listed on the card).
3. Every published `V_Id` matches `video-index.v2.json`; no new IDs; no recycled IDs.
4. Stills join on `V_Id`; `IP_*` names unchanged.
5. Labels: 86 rows, provenance preserved; nine remaps documented.
6. No local filesystem paths, no `.env`, no Cloudflare tokens.
7. Dataset Viewer loads; `hf datasets info` / `load_dataset` works for someone other than the uploader (after gate if gated).
8. Site still plays from R2; this work did not redeploy Pages.
9. Leo has confirmed visibility (private / gated / public) in writing.

This **planning** PR is done when this file is on a branch and a GitHub PR is open, unmerged.

---

## 8. Decisions Leo must make

Tick in a follow-up. Defaults below are recommendations, not actions.

| # | Decision | Recommendation | Leo |
|---|---|---|---|
| D1 | **Licence** | CC BY-NC 4.0 for the pack; Human rows additionally “no generative training” in the gate text | |
| D2 | **Visibility** | Private upload first; then **gated** (auto-approve + checkboxes). Public AI-only config if he wants a fully open slice | |
| D3 | **Hub namespace / name** | `shuffleo/reel-yau-ma-tei` | |
| D4 | **Include 768-d CLIP + 1024-d BGE?** | v1.1, not blocking; strip paths | |
| D5 | **Include Human audio?** | Keep, but gated; offer a muted derivative only if the privacy pass finds intelligible third-party speech | |
| D6 | **Publish `K_Raw` / shop names?** | Yes on gated Human metadata (research honesty); card warns not to target those businesses | |
| D7 | **Legal names on the card?** | Credit “four walkers” + slugs in the table; name people only if they want to be named | |
| D8 | **Joseph’s 13 JPEGs?** | **Exclude** (status quo) | |
| D9 | **Source MP4/MOV on Hub?** | **No** for v1 (size + EXIF risk). WebM only | |
| D10 | **Event date** | Confirm 19 vs 20 July 2025 | |
| D11 | **Kongcept credit line** | Confirm role vs Mixed Initiative | |
| D12 | **Consent quote** | Paste the actual sentence(s) participants agreed to | |
| D13 | **R2 stays public?** | Independent of HF; decide later. Know that gating HF does not hide R2 | |
| D14 | **Go-ahead to upload** | Nothing leaves this repo onto Hugging Face until this box is yes | |

---

## 9. Pointers

- Dataset card draft: [`planning/hf-dataset-card-draft.md`](hf-dataset-card-draft.md)
- Site schema: [`docs/data-schema.md`](../docs/data-schema.md)
- Event: [`planning/event-context.md`](event-context.md)
- BEAM(S): [`planning/beams-taxonomy.md`](beams-taxonomy.md), [`planning/beams-review.md`](beams-review.md)
- Public-access warning: [`planning/deployment-notes.md`](deployment-notes.md)
- Findings: [`data/analysis/imageplot-findings.md`](../data/analysis/imageplot-findings.md)
- Delivery sizes: [`data/manifests/delivery-summary.json`](../data/manifests/delivery-summary.json)
- Hub docs: [Video datasets](https://huggingface.co/docs/hub/datasets-video), [Dataset cards](https://huggingface.co/docs/hub/datasets-cards), [Gated datasets](https://huggingface.co/docs/hub/datasets-gated)
- LocalHost call: https://localhost-hk.xyz/ (English only)

**Do not** run Hub upload, R2 sync, or Pages deploy from this document.
