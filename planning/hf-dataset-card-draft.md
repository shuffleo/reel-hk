---
pretty_name: "Réel 香港：油麻地 AI 遊 (Réel Yau Ma Tei)"
language:
  - zh
  - yue
  - en
license: other   # [to decide: licence, D1 — plan recommends CC BY-NC 4.0 for the pack; Human rows additionally "no generative training" in gate text]
license_name: "[to decide: D1]"
license_link: "[to decide: D1]"
tags:
  - video
  - hong-kong
  - yau-ma-tei
  - cultural-analytics
  - beams
  - generative-ai
  - participatory
size_categories:
  - n<1K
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
---

<!--
DRAFT dataset card, committed to this repo. Not yet uploaded to Hugging Face.
Prepared 11 Dec 2026 (HKT) by the research-artist assistant from
[planning/hf-dataset-plan-2026-12.md](hf-dataset-plan-2026-12.md) (PR #5, shuffleo/reel-yau-ma-tei).
Placeholders: [to decide: …] = Leo's decision (D1–D14 in the plan); [to confirm: …] = fact to check.
Hub namespace / name: [to decide: D3 — plan suggests shuffleo/reel-yau-ma-tei]
Visibility: [to decide: D2 — plan recommends private upload first, then gated; D14 go-ahead to upload]
Delete this comment block before publishing.
-->

# Réel 香港：油麻地 AI 遊 — dataset card (draft)

## Dataset description

Réel 香港：油麻地 AI 遊 ("Réel Hong Kong: Yau Ma Tei AI Tour") is a paired video corpus from a walking tour and workshop in Yau Ma Tei, Hong Kong:

- **140 AI clips** (`gai0001`–`gai0140`), generated before the event with **Recraft** (image) and **Kling** (image-to-video) from a closed deck of **35 BEAM(S) keywords**, four clips per keyword, using the prompt form **「最油麻地的___」** ("the most Yau Ma Tei ___").
- **60 participant clips** (`pev` 30, `phy` 17, `ple` 11, `pjo` 2), filmed on phones by four walkers during the tour. Participants picked keywords, and sometimes invented their own, answering the same prompt (Cantonese form 「最油麻地嘅___」).

The work asks what a commercial image/video pipeline preserves, flattens or omits compared with people standing on the street using the same vocabulary. It relates to the question "Whose data? Whose Hong Kong?".

- **Interactive explorer:** https://reel-yau-ma-tei.pages.dev/ — the spatial interface (CLIP, Pixel, BGE and BEAM(S) views). Hugging Face is meant as the archival, loadable copy; the site stays the interface. Both use the same stable IDs.
- **Event page:** https://luma.com/27f132bt
- **Event rundown:** https://mixedinitiative.notion.site/R-el-AI-20b9786d637a80f1aa32f31e9110138a

**Event date:** [to decide: D10 — Luma lists 19 July 2025, 16:30–19:30 HKT; the repository README and event notes say 20 July 2025]
**Meeting point:** 樂地文化, 38 Portland Street, Yau Ma Tei (from the Luma page).

### BEAM(S)

BEAM(S) is a framework of cultural indicators used at the event, in five categories with seven official keywords each (35 in total):

| Code | Category | Official keywords |
|---|---|---|
| B | 信念和價值觀 Belief and Value | 同鄉, 種族, 祠堂, 信仰, 妖魔鬼怪, 反面教材, 校園 |
| E | 日常生活風格 Everyday Lifestyle | 甜品, 廢水, 公園, 泳池, 檔口, 花紋, 吉祥物 |
| A | 藝術和創造 Arts and Creation | 雕塑, 壁畫, 娛樂, 手工藝, 書法, 屎橋, 排練 |
| M | 記憶 Memories | 殖民色彩, 地標, 老字號, 生招牌, 唐樓, 褪色, 路牌 |
| S | 主觀體驗概念 Subjective exp. & ideas | 落場時間, 前世今生, 天空, 時間觀, 滴水, 相聚, 呼吸 |

[to confirm: source/credit of the BEAM(S) vocabulary, if not original to the project]

## Dataset structure

VideoFolder-style layout with `metadata.jsonl` per config. Folder names `ai` and `human` are source splits, not class labels (`drop_labels: true`). There is no train/test split.

```text
videos/
  ai/gai0001.webm … gai0140.webm
  human/pev0001.webm … (pev, phy, ple, pjo)
  metadata.jsonl          # 200 rows
stills/
  ai/gai0001.jpg …
  human/pev0001.jpg …
  metadata.jsonl
labels/
  metadata.jsonl          # 86 rows
beams/
  taxonomy.json
```

### Files and formats

| Set | Count | Format | Duration | Frame size (WebM) |
|---|---|---|---|---|
| AI clips | 140 | WebM, VP9 video + Opus audio | ~10.0 s each (~23.5 min total) | 139 × 608×1080, 1 × 610×1080 |
| Participant clips | 60 | WebM, VP9 video + Opus audio (one clip, `pjo0002`, has no audio) | 5.5–50.9 s (mean 17.1 s; ~17.1 min total) | 30 × 480×848, 15 × 480×640, 13 × 608×1080, 2 × 464×832 |
| AI stills | 140 | JPEG, frame at 00:00:01 | — | 720×1280 (1 × 720×1276) |
| Participant stills | 60 | JPEG, first decodable frame | — | scaled into a 256×455 box |

The WebM files are lossy delivery encodes (VP9 CRF 34, Opus 96 kbps, longest edge 1080, 30 fps) of the source MP4/MOV files. Source files: [to decide: D9 — plan recommends not shipping source MP4/MOV in v1].

### Fields: `videos` (200 rows)

| Field | Type | Description |
|---|---|---|
| `file_name` | string | Path relative to `videos/`, e.g. `ai/gai0001.webm` |
| `V_Id` | string | Stable clip ID (`gaiNNNN`, `pevNNNN`, `phyNNNN`, `pjoNNNN`, `pleNNNN`) |
| `V_Source` | string | `AI` or `Human` |
| `V_Dur` | float | Duration in seconds |
| `V_R2Key` | string | Object key of the same clip on the explorer's public storage |
| `V_SrcHash` | string | SHA-256 of the source file |
| `V_Thumb` | string | Path of the matching still |
| `B_Cat` | string | Primary BEAM(S) category code (B/E/A/M/S) |
| `B_Cats` | list[string] | All BEAM(S) categories (participant clips may span several) |
| `K_Name` | string | Primary keyword |
| `K_Names` | list[string] | All public keywords/tags for the clip |
| `K_Raw` | list[string] | Participant's original tags before curation [to decide: D6 — plan recommends yes, on gated Human metadata] |
| `G_Pipe`, `G_Img`, `G_Vid` | string / null | `recraft-kling`, `recraft`, `kling` for AI rows; null for Human rows |
| `G_Prompt` | string | Reconstructed prompt: `最油麻地的{K_Name}` for AI rows; the template plus `K_Names` for Human rows (not an API log) |
| `P_Slug` | string / null | Walker pseudonymous slug (`eva`, `hy`, `joseph`, `leo`) for Human rows; null for AI rows |
| `P_Seq` | int / null | Sequence field (mostly 1) |
| `XY_Vid3`, `XY_Vid2` | list[float] | 3D / 2D t-SNE coordinates of CLIP ViT-L/14 embeddings of the still |
| `XY_Pix3`, `XY_Pix2` | list[float] | 3D / 2D PCA of curated ImagePlot pixel features |

The `coordinates` in the explorer are positions in an embedding (latent) space, **not geographic coordinates**. The delivery WebM files carry no GPS metadata (see Limitations).

### Fields: `stills` (200 rows)

`file_name`, `V_Id`, `V_Source`, `V_FramePolicy`, `V_ImgHash`, plus 77 `IP_*` ImagePlot-style pixel features (colour, brightness, saturation, edges and similar).

### Fields: `labels` (86 rows)

| Field | Description |
|---|---|
| `L_Id` | Label ID |
| `L_Text` | Label text |
| `L_Prov` | Provenance: `taxonomy` (official keyword) or `human` (participant tag) |
| `B_Cat` | BEAM(S) category code |
| `V_Ids`, `V_N` | Matching clip IDs and count |
| `XY_Lab3`, `XY_Lab2` | 3D coordinates / 2D UMAP of BGE-M3 label-text embeddings |

Of the 86 labels, 8 are taxonomy-only, 27 are taxonomy + human, and 51 are human-only. 183 participant tag mappings were reviewed and approved. Nine participant tags naming shops or places were remapped to official keywords: 利和秤號→老字號, 基道小學→校園, 天后廟→信仰, 工藝→手工藝, 時間流動→時間觀, 果欄→檔口, 生果批發→檔口, 百老匯電影中心→娛樂, 陳枝記→老字號.

### Not included in v1 (unless decided otherwise)

- Joseph Lin's 13 JPEG stills, excluded from the explorer. [to decide: D8 — plan recommends exclude]
- Source MP4/MOV files. [to decide: D9]
- 768-d CLIP and 1024-d BGE embeddings and similarity edge tables (possible v1.1). [to decide: D4]
- Original Recraft stills, lecture recordings, local conversion reports.

## Dataset creation

### Collection

1. **Before the walk:** 140 AI clips, 4 per official keyword, made with Recraft (still image) then Kling (~10 s video). One generation pipeline only.
2. **On the walk:** four participants filmed short clips on phones and tagged them with keywords: `eva` 30, `hy` 17, `leo` 11, `joseph` 2 videos (plus 13 stills, excluded). [to decide: D7 — credit names or slugs only]
3. **Labelling:** exact official keywords were auto-approved; other tags were mapped by a curator to BEAM(S) categories; all 183 mappings approved.
4. **Delivery:** converted to WebM for the explorer; stills extracted for analysis.

### Analysis notes (from the project repository)

Pixel-feature analysis of the stills is summarised in the repository as "homogeneity, not collapse": AI stills are more saturated; walkers' frames have more midtones/grey; walkers' stills have more vertical edges. Eight official keywords have no participant clip: 反面教材, 妖魔鬼怪, 屎橋, 廢水, 殖民色彩, 泳池, 甜品, 祠堂.

## Intended uses

- Cultural analytics and dataset-as-artwork, where labelling is part of the work.
- Teaching and research on whose data and whose Hong Kong, including LocalHost-related work.
- Reproducing the published Pixel / CLIP / BGE measurements with the same IDs.
- Non-extractive visualisation, such as the explorer or new views.

Uses beyond these: [to decide: D1 licence and D12 consent scope]

## Limitations

- Small and specific: 200 clips, one neighbourhood, one event, four cameras, one AI pipeline. Not a sample of "Hong Kong" or of "generative video".
- Eight official keywords have no participant clip.
- Stills are not videos: motion, soundscape and long walker takes are outside what the still-based features capture.
- CLIP, BGE and Pixel spaces are not comparable with each other.
- `G_Prompt` is reconstructed from the event template, not taken from an API log. Per-clip seeds, job IDs and full English prompts are not available.
- WebM files are lossy derivatives of the phone MP4/MOV files.
- **No location metadata in the delivered clips:** all 200 delivery WebMs were checked on 11 Dec 2026 and contain no GPS/location tags; the conversion strips metadata (`-map_metadata -1`). The 47 participant MP4 originals from two walkers that were checked also carry no location data. The explorer's coordinates are embedding positions, not places.
- AI clips are synthetic but may depict plausible faces or shops, and can stereotype.
- Participant consent does not equal consent from bystanders or shop owners who appear in street footage.
- The legacy AI-only vector space in the repository is not reproducible; ignore it.

## Consent and privacy

- Participants consented to the dataset (confirmed by the artist, 10 Dec 2026). Consent wording and scope: [to decide: D12 — paste the sentence(s) participants agreed to, and say whether it covers Hugging Face, model training and commercial use].
- Street footage can show bystanders, shop staff, identifiable shopfronts and possibly minors, and 59 of 60 participant clips carry audio. A privacy pass of the 60 participant clips is planned before release. [to confirm: privacy pass result per clip — keep / mute / blur / drop]
- Participant audio: [to decide: D5 — plan recommends keep, but gated]
- Participant legal names are kept out of the public table by default; only `P_Slug` is used. [to decide: D7]
- Local filesystem paths are stripped from all published files.
- Public storage of the explorer's videos: [to decide: D13 — note that gating the Hugging Face dataset does not hide the explorer's public video storage]

## Licence

[to decide: licence, D1 — plan recommends CC BY-NC 4.0 for the pack, plus a gated checkbox against generative training on Human rows. Alternatives listed in the plan: CC BY-NC-SA 4.0, a custom research licence, or `other` with full text.]

The AI clips are outputs of commercial tools (Recraft, Kling). Their terms may restrict redistribution independently of participant consent. [to confirm: Recraft/Kling terms on redistribution]

## Credits

| Role | Credit |
|---|---|
| Concept / walk / dataset | Leo Lau |
| Walking tour / workshop | Mixed Initiative; Kongcept [to decide: D11 — Kongcept credit line and role] |
| Participants | [to decide: D7 — names or "four walkers" + slugs] |
| BEAM(S) vocabulary | [to confirm: source] |
| AI tools | Recraft (image), Kling (video) |
| Embeddings | OpenAI CLIP ViT-L/14; BAAI/bge-m3 |
| Still-feature method | Lev Manovich / Cultural Analytics Lab / ImagePlot (methodological credit; formulas reimplemented) |

## Citation

[to decide: citation text once the Hub namespace (D3), licence (D1) and credits (D7, D11) are settled]

```bibtex
@dataset{reel_yau_ma_tei,
  title  = {Réel 香港：油麻地 AI 遊 (Réel Yau Ma Tei)},
  author = {Lau, Leo},
  year   = {2026},
  url    = {[to decide: D3]}
}
```
