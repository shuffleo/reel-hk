# Réel 香港 · 油麻地
# Investigation report · Lenso release candidate

**15 December 2026 · Mixed Initiative**

## What the archive can tell us

The same Cantonese word can turn into a camera decision or a generation prompt. A visitor can now move from a recorded street corner to a word, then to a generated clip, and back to the composition where they began. The model that arranges these records also influences which neighbours visitors encounter. The archive should let them inspect that influence.

**Keep the published CLIP layout for this release.** Compare SigLIP 2 with matched keyframes before changing public neighbours. **Keep machine suggestions separate.** In the actual pilot, the system extracted a building from a participant recording but omitted the specificity of 唐樓. That gap is material for the artwork. Replacing the human tag with “building” would lose it.

## Code and data audit

| Layer | Evidence in the repository | Consequence |
|---|---|---|
| Archive | 140 generated clips, 60 participant clips, 86 labels and four media contributors in the repository. | Display media counts. Event attendance remains unverified. |
| Published data | The manifest selects indexes, projections, pixel features, taxonomy, placeholders and cosine edges. The page checks the loaded assets against the manifest. | One consistent set of assets for both the canvas and detail pages. |
| Scene | The existing main.js owns the Three.js camera, OrbitControls, billboard meshes, sprite labels, pointer picking, texture cleanup, GSAP driver and fit calculation. | The React layer calls the same renderer. A previous 51-image DOM stand-in was removed. |
| Mobile and desktop | The two presentations share selected space, layout, filters, mute and camera. Lenso supplies glass buttons, segmented controls, sheets and text entry. | One dark, neutral appearance. Original images retain their colour for visual analysis. Colourise is a deliberate data overlay. |
| Identity | Archive IDs, descriptive hash URLs and local view snapshots serve different jobs. | URLs identify a record and survive a refresh. Notes retain a camera and filter state on one browser. A shared note service remains a separate decision. |
| Offline analysis | Separate Python job, local WebMs, 15 checksummed dependencies and a locked model configuration. | No GPU or model traffic in the visitor application. Review and promotion remain explicit. |

## Observed failures and changes

1. A browser assertion on canvas existence passed while a JavaScript initialization error left the scene black. The bridge now starts after the scene variables initialize. The browser suite checks the error surface, active node count and pixels sampled after a rendered frame.
2. The oversized map plane could align to the corner of its container. A geometry check now tests initial centring before Start. Normal and reduced motion start with the same image registration.
3. With motion enabled, spreading a Three.js vector included GSAP’s circular animation state. A note appeared on screen but could disappear on reload. The note serializer now copies finite x, y, z, target and zoom values. The tests inspect the actual stored value.
4. The RAM repository’s original timm version caused Grounding DINO initialization to fail inside Transformers. The tested environment uses timm 1.0.15 and direct Grounding DINO classes. The regression fixtures contain output from the models.

## Design decisions

The wordmark and photographic contact strip introduce the project. Animated snapshots lift away from map dots. The scroll position moves the map camera along an illustrative path. The final stop order is outstanding. The map image contains baked-in text, so close crops, overlapping snapshots and narrow screens still merit review. Separate vector labels and verified stop-to-photo links would resolve those constraints.

The interface uses neutral glass, short press feedback and menus that open from their trigger. The slower transitions are reserved for entering the scene and moving the archive itself. Users can interrupt a menu, change layout while the scene is moving or skip the map. The detail view uses animated typography and thin contours for a word, and a luminance waveform sampled from the video for a clip. The contours are decorative. No inferred local geography or word graph is encoded in them.

The Tune control adjusts motion, glass, map zoom, photo timing, orbit speed and two label treatments. Watch the thin strokes in 藝術 and the spacing in longer words. Use **Wiggle** as the starting point, **Soft merge** for deliberate overlap and **Still** as a legibility control. Reduced motion takes priority over decorative movement.

Design references include [Lenso](https://ui.lenso.dev/), [Emil Kowalski’s interaction guidance](https://github.com/emilkowalski/skills), [Vercel’s interface and React guidance](https://github.com/vercel-labs/agent-skills) and [the Codrops map example](https://tympanus.net/codrops/2026/05/21/creating-scroll-driven-svg-map-animations-with-gsap/).

## Actual inference pilot

Two WebMs were downloaded from the archive’s configured R2 host. Both used the same six-bin sampling policy. Similar frames were dropped, so the number of accepted samples differs. This is an integration check on two specific works. It cannot establish a human-versus-AI effect.

| Clip | Retained frames | RAM++ examples | Grounding DINO | Places365 highest aggregate |
|---|---:|---|---|---|
| gai0001 · generated · 雕塑 | 2 of 6 | bronze statue, building, person | 14 boxes across two frames. Bronze statue was grounded on both. | museum/outdoor · 0.401 |
| pev0001 · recorded · 唐樓, 密集, 建築, 住屋 | 6 of 6 | building, sky, city, laundry | 17 boxes across six frames. Building was grounded on four. | apartment_building/outdoor · 0.365 |

**How to interpret the numbers.** A single object can receive several overlapping phrases. Box counts therefore say little about the number of unique objects. The detector was prompted by RAM++ and shares its vocabulary constraints. It supplies spatial evidence. It cannot independently validate a local reading. A scene score is the mean contribution of a category to the top five across accepted frames. A category absent from a frame’s top five contributes zero. “Museum” is a scene hypothesis about generated imagery, never a place identification.

**Evidence included in the source archive.** The files under docs/inference contain the raw bilingual tag lists, normalized boxes, scores, scene predictions, seek targets, pixel checksums, video hashes, model configuration and summary. Recomputing the report from the evidence is a regression test. The analysis runbook gives the exact commands. No artist labels, coordinates or production similarity edges were changed.

## Visual embeddings · CLIP, SigLIP 2 and controls

The committed Video v2 manifest uses **OpenAI CLIP ViT-L/14**, with 768-dimensional image vectors. It uses one representative still per clip. The current AI policy records a one-second thumbnail. Human inputs use their committed first frames. The benchmark scaffolding already separates encoder choice from frame aggregation and has a pending review state. The 2D and 3D layouts are projections of the underlying feature spaces. Use cosine scores from the native vectors when judging retrieval quality.

| Candidate | Likely contribution | Local check |
|---|---|---|
| Existing CLIP ViT-L/14 | Stable published neighbours and an immediate baseline. | Rerun CLIP on **matched** keyframe policies for both sources. Sample same-word works, camera motion, text-heavy frames and composition. |
| SigLIP 2 So400m patch16 at 384 | Strong candidate for fine visual distinctions and multilingual image–text retrieval, plus more image detail at the requested resolution. | Compare native preprocessing against an aspect-preserving alternative, including a SigLIP 2 NaFlex checkpoint if vertical material suffers. Cantonese retrieval is an empirical test. |
| Smaller SigLIP 2 B/16 | Cost and speed control, especially useful if quality gains mostly come from consistent sampling. | Measure throughput, memory, and clip-level retrieval against So400m. |
| DINOv2 ViT-B/14 | A visual-only comparison that can expose texture and composition patterns without a text objective. | Check how much it clusters by scene/layout, and sample obvious false neighbours. |
| Current colour feature space | An interpretable low-level audit of light, colour and edges. | Check how often nearest neighbours are shared with the semantic models and whether presentation crops are driving overlap. |

**Protocol.** Start with 40 clips with coverage across official BEAMS words, wide/vertical formats, and both sources. On the same FFmpeg-decoded timestamps, save the committed-still baseline and uniform interior samples (for example 10/30/50/70/90%). Compare one still, normalized mean vectors and shot-weighted pooling. Retain frame timestamps and digests. Create human-judged relevance independently of the prompt tags. Use same-language Cantonese, Traditional Chinese variants and English glosses as language probes. Report precision/nDCG at five, cross-source retrieval, group-held-out errors, aspect and framing sensitivities, and runtime. Keep the top disagreements as visual examples. Run across all 200 clips only after a meaningful and repeatable pilot signal. Publish a versioned alternate artifact with stable clip IDs, its own coordinates and edges, and its own note/bookmark reference. Never join raw cosine values across model spaces.

Sources: [SigLIP 2 model card](https://huggingface.co/google/siglip2-so400m-patch16-384) · [SigLIP 2 paper](https://arxiv.org/abs/2502.14786) · [DINOv2](https://github.com/facebookresearch/dinov2) · Repo files `data/manifests/video-embeddings-v2.json`, `scripts/benchmark_video_encoders.py` and `data/manifests/staging/video-encoder-benchmark-v1.json`.

## Keyframe tagging · an evidence-producing workflow

| Model | Output here | Recommended part of the pipeline |
|---|---|---|
| RAM++ | Multiple candidate tags per image, including broader categories via open-set prompts | First pass on each keyframe. Keep model raw strings and bilingual reviewed aliases. |
| Grounding DINO | Prompted object detections with boxes and token/box scores | Second pass for visually localisable terms, e.g. a hanging signboard or a street stall. Supply a short reviewed phrase set and inspect false positives. |
| Places365 (ResNet50 pilot) | Fixed-category scene probabilities | Optional, cheap comparative audit for street/interior/market-like contexts. Record when the closed scene categories do poorly on Hong Kong spaces. |
| SigLIP 2 | Score for a supplied image–text phrase | Optional second opinion on whole-scene concepts. Calibrate it per prompt family against human review. |
| Human annotation | Place-specific words, contextual experience and interpretation | Final authority for BEAMS and relationships such as 老字號 or 前世今生. Human and model provenance should stay visible and selectable. |

Expand the two-clip feasibility check to a 40-clip pilot with 5–8 decoded, non-duplicate keyframes per clip, ~200–320 frames after checking that cuts and short clips are represented. Avoid black fades and padding. Preserve the original timestamp and aspect ratio. Start Grounding DINO with RAM++ candidates plus a small list of curated Hong Kong objects so the first pass can also be audited for misses. Keep intermittent and persistent matches separate. Evidence should include frame count, timestamp, image region if available, raw model score, model and weight hash, prompt, and the review decision. Thresholds belong to each model and label family. Reject or demote detections from ambiguous/one-off frames through a review queue, with explicit exceptions for genuine brief objects. Review precision by tag and source, false negatives on a stratified sample, top rejected examples and coverage of Cantonese aliases. Publish reviewed machine labels under an explicit provenance filter that is off by default until reviewed examples hold up. The visual AI source and AI annotation provenance are independent axes. Do not infer precise landmark identity from broad tags.


Sources: [Recognize Anything / RAM++](https://github.com/xinyu1205/recognize-anything) · [Grounding DINO](https://github.com/IDEA-Research/GroundingDINO) · [Places365](https://github.com/CSAILVision/places365)

## ArtNeuralConstellation · what transferred in the pilot

The paper contrasts generated artworks with WikiArt across five lines of inquiry: Wölfflin's principles, broader art principles, CLIP-based out-of-distribution analysis, time, and viewers' emotion/likability. Its paper and code support adapting the method to this project. Its learned style and historical interpretations were developed around artworks and would require validation on Hong Kong street footage. Emotion and likability merit a consented participant study or paired viewing session if you want to investigate them.

I ran an exploratory **CLIP neighbourhood pilot** against the existing committed embeddings. For each official BEAMS keyword with at least five Human clips and eligible Human reference sets, hold out one contributor at a time. Compare each held-out Human clip and each AI clip to the **same** remaining Human reference clips for that keyword. Score each query by mean cosine to its top two reference neighbours, take the median within each query group, and average across eligible contributor folds. The same AI clips recur across folds. Four keywords qualified.

| BEAMS keyword | Human clips | AI clips | Eligible held-out contributors | Human median score, fold mean | AI median score, fold mean | AI − Human |
|---|---:|---:|---:|---:|---:|---:|
| 信仰 | 6 | 4 | 3 | .704 | .703 | −.001 |
| 公園 | 7 | 4 | 3 | .779 | .744 | −.036 |
| 檔口 | 9 | 4 | 3 | .727 | .719 | −.009 |
| 老字號 | 9 | 4 | 3 | .729 | .694 | −.035 |

The larger gaps in 公園 and 老字號 give you two groups to inspect side by side; 信仰 offers an almost matched comparison. These are descriptive scores on tiny, overlapping keyword groups. Frame timing, contributor, composition, generation pipeline and Human tag versus AI prompt assignment can influence the outcome. The analysis supports an archive-specific question about which generated depictions sit closer to this particular human collection. It does not establish that a clip is out-of-distribution, representative of Yau Ma Tei, or recognisably AI-generated.

A fuller adaptation should reuse the existing ImagePlot/Evidence research, then add a matched-frame nearest-neighbour report and leave-contributor-out bootstrap or clustered uncertainty. Put a short contact sheet next to each result. Consider a small blinded rating session for spatial depth, edge clarity, shot scale or other well-defined Wölfflin-inspired dimensions. Report inter-rater agreement and keep aesthetic judgement and inference as different lines of evidence. The prototype source ZIP includes the reproducible pilot at `research/clip-neighbour_pilot.py`.

Sources: [CVPRW 2024 paper](https://openaccess.thecvf.com/content/CVPR2024W/GCV/papers/Khan_AI_Art_Neural_Constellation_Revealing_the_Collective_and_Contrastive_State_CVPRW_2024_paper.pdf) · [Research code](https://github.com/faixan-khan/ArtNeuralConstellation)

## Small World of Words · useful as a comparison graph

SWOW-ZH23 is a **Mandarin Chinese** cue–response research resource. Its directional frequency data can give a useful comparison for familiar terms and can make interesting disagreements with embedding links visible. For example, a cue may trigger a culturally salient association in one direction while the text embedding considers two expressions symmetric neighbours. Traditional-script conversion helps find correspondence, but it does not resolve Cantonese register, regional meaning, or local place names. Review aliases before using any match.

1. Locally audit the 86 archive labels against the permitted research release. Distinguish exact cue, script-normalized cue, gloss-only and absent. Keep original script, direction, release and response count.
2. Compare the top five SWOW associations with BGE-M3 neighbours and tag co-occurrence in the archive. Sample strong agreements and surprising disagreements per BEAMS category. Do not blend scores until a human relevance audit shows a benefit.
3. Keep three edge types legible: **semantic similarity**, **observed together in this archive**, and **participant association**. SWOW-ZH should remain a research comparison unless the terms expressly permit the intended publication. The Mandarin release has download terms restricting redistribution and modification. Consult the project for permission before shipping a derived public graph.
4. For a genuinely local association layer, use a short Cantonese cue–response exercise at a future Mixed Initiative session. Keep directional count and sample size, reasonable publication thresholds, consent and editorial context. A Cantonese lexical resource such as Words.hk can help review alias and gloss candidates subject to its own terms. It serves a different purpose from an association graph.

Sources: [SWOW research releases](https://smallworldofwords.org/en/project/research) · [SWOW-ZH23 release and terms](https://www.cailab.cn/swow/) · [Words.hk dataset paper](https://aclanthology.org/2022.dclrl-1.7/)
