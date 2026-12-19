# Réel 香港 · 油麻地

> Historical project record. See the [current documentation](../index.md) for setup and deployment.
# Investigation report

**Design and research review · 15 December 2026 · Prepared for Leo Lau / Mixed Initiative**

## Decisions to take into the next build

| Question | Recommendation | Evidence to collect next |
|---|---|---|
| Which UI kit has more potential? | **Lenso for the full product. Frost as the stronger alternative for the exhibition-like desktop interaction.** Lenso's sheet, segmented navigation, focus and selection behaviour fit the mobile-heavy brief. Frost's spring-led controls feel more authored over the footage. | Compare against the real WebGL stage on a phone and laptop, especially sheet scroll, 200-clip performance, glass legibility and Hong Kong Traditional Chinese typography. |
| Map implementation | Start with the supplied raster and a responsive route overlay. Store approved stops and media links as data. | Source map rights and attribution, exact stop order, approved event photographs, and captions. |
| Keep CLIP? | **Yes, as the published baseline. Benchmark SigLIP 2 in parallel.** The current embeddings are sufficient to explore the archive, and fixed-frame inputs and crop policy are potential confounds. | A matched-frame, source-balanced local benchmark before changing neighbourhoods. |
| Which machine labels? | RAM++ for candidate tags, Grounding DINO for spatial evidence on concrete phrases, and Places365 as an optional scene audit. | A bilingual, human-reviewed pilot showing which outputs are useful for understanding Yau Ma Tei and which are generic or misleading. |
| Can the paper's analysis run here? | Yes for an exploratory CLIP neighbourhood audit now. The style-probe and historical/emotion claims need fresh evidence in this domain. | Expand with matched keyframes and independent human readings. A small pilot is below. |
| Use Small World of Words? | Keep the current text embeddings. Evaluate SWOW-ZH privately as a separate human-association signal. Prioritise collecting a Cantonese graph with this community for publication. | Audit coverage, colliding script variants, language register and permissions. |

## What was inspected and visualised

Four annotated wireframes, the supplied map, the repo's static site, archive indices, BEAMS taxonomy, embeddings, projection artifacts and offline benchmark scaffolding. The public index has **200 clips** (140 AI, 60 Human) and **86 labels**. The landing sketch's “16 Humans” could refer to event attendance. The repo documents media from four contributing participants, so the prototype uses counts of recordings and leaves the attendance claim for confirmation.

The visual comparison renders the same layout and states with native Frost and Lenso components. The shared stage uses **51 archive stills, all 86 labels and the actual published coordinates and similarity edges**. Chrome and motion are real interactions in the study. The rotating stage uses positioned DOM thumbnails, the notes are local, and the walking route uses interim points. The built explorer continues to run in its own project.

### Visual language and component fit

| Surface | Frost direction | Lenso direction |
|---|---|---|
| Landing and the Start action | Tinted rectangular glass, restrained rim and warmer editorial palette. Pair Frost Button with archive stills in the body. | Optical GlassButton with round geometry. Keep the editorial layout and title so this reads as Réel even with familiar control shapes. |
| Content selector | Frost DropMenu springs from the trigger. Build keyboard selection, click-away, focus return and current value into its wrapper. | Stage uses GlassButton + an anchored list. In production use Menu or Select/PopupButton for navigation, selection and access keys. |
| View modes and actions | Glass Dock-style strip and a single moving highlight. Organise Fit, Orbit, Nav and Mute into one visually grouped island. | Glass SegmentedControl for compatible view choices; GlassButtons and a grouped popover for navigation. Keep icon-only controls labelled. |
| Filter, Notes, About | Desktop frosted inspector. Vaul supplies mobile drag and dismissal. Frost's tab/control styling pairs with a shared domain filter. | Desktop Drawer or custom non-modal inspector. Sheet on mobile provides grabber, detents and focus behaviour. TextArea for note entry. |
| Detail and HUD | Mostly typographic chrome so visitors read the video and the category. Use the subtle mechanical edge of Frost around utility controls. | Keep optical glass to controls and sheet. An opaque-enough detail text surface preserves contrast on the scope and related clips. |
| Material and build | Tailwind v4 scan includes Frost, and tokens load after Tailwind. | StyleX build and matching tokens release. Glass tint is separately controllable; validate portalled material and on-device fallback. |

I favour Lenso for a visitor-facing site because mobile panel interactions and selection have more leverage than the choice of button shape. Frost remains worth a direct comparison for the cinematic entrance and desktop artwork. Judge both on the same walkthrough, with matched footage and copy: **enter → select Colour → open Filter → restore a note → inspect a label → share and back out**. Evaluate legibility over footage, sense of place, selection clarity, focus return, reduced motion and compositing cost before picking. Lenso's UI SDK primitives concern input and overlays. The previously installed Vercel AI SDK UI handles streaming AI interfaces and remains available if that product work is later specified.

Sources: [Frost setup](https://ui.modimihir.com/setup) · [Frost Dock](https://ui.modimihir.com/components/dock) · [Frost DropMenu](https://ui.modimihir.com/components/drop-menu) · [Lenso quick start](https://ui.lenso.dev/en/docs/react/getting-started/installation/) · [Lenso materials](https://ui.lenso.dev/en/docs/react/getting-started/materials/) · [Lenso Sheet](https://ui.lenso.dev/en/docs/react/components/sheet/) · [Vaul](https://vaul.emilkowal.ski/) · [Vercel AI SDK](https://vercel.com/ai-sdk)

### Motion and map

- Use the provided map at native proportions. Keep coloured anchors and their photo sprites in the same coordinate system as the artwork. The first map can ship without tiles or an API account. A route overlay and a nested camera transform let the travelling shot carry labels, line and pop-up photos together. If an inspectable geographic map becomes a goal, evaluate a vector basemap with licensed data and attribution. A Google Maps version would introduce its own API setup and styling rules, while the Snazzy Maps preset remains a useful tone reference.
- Use a single scroll-controlled route timeline with an always-available Start action. Keep ambient photo bursts independent and cap concurrent sprites. The supplied map already has baked labels. For the final responsive render, a clean base export plus real text labels would make small-screen legibility and accessibility easier. Use event photos between text and route chapters if approved. Current prototype stills are sourced from participant footage.
- For the main-stage wordmark, try a white CSS difference layer within the stage's compositing context. Ensure bright, mid-tone, and multicolour footage remain legible, then provide a solid-ink/scrim fallback where difference gives low contrast.
- Compare two label treatments: a small whole-word wiggle that preserves the stroke shape, and a restrained soft overlap/merge on active detail or focus. The references with thresholded, blurred text are better suited to transitions between short controlled words. Dense Traditional Chinese text needs a smaller effect and an undistorted text layer. The prototype exposes both effects as **Wiggle** and **Soft merge**, plus **Still**, strength and backdrop. Try them on 唐樓 or 雕塑 and compare whether the text stays readable at mobile size. Treat additional CodePen references as optional visual inputs; the two linked pens did not load in the research environment.
- Video background: use the current *video luminance* waveform as the signal, with a sparse displacement pass, grain, dark ink and a static still fallback. Label background: try a faint field, with a few actual neighbours or graph traces as underlying geometry. The prototype's label contours are decorative. The final data-driven version should avoid implying connections that do not exist.

Sources: [Codrops map choreography](https://tympanus.net/codrops/2026/05/21/creating-scroll-driven-svg-map-animations-with-gsap/) · [Google Maps styling](https://developers.google.com/maps/documentation/javascript/cloud-customization) · [Snazzy Maps reference](https://snazzymaps.com/style/72543/assassins-creed-iv) · [Media Between Text](https://www.fancycomponents.dev/docs/components/blocks/media-between-text) · [Codrops gooey type](https://tympanus.net/codrops/2020/04/28/morphing-gooey-text-hover-effect/) · [Magic UI Morphing Text](https://magicui.design/docs/components/morphing-text) · [CSS mix-blend-mode](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mix-blend-mode)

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
| Places365 (ResNet18 baseline) | Fixed-category scene probabilities | Optional, cheap comparative audit for street/interior/market-like contexts. Record when the closed scene categories do poorly on Hong Kong spaces. |
| SigLIP 2 | Score for a supplied image–text phrase | Optional second opinion on whole-scene concepts. Calibrate it per prompt family against human review. |
| Human annotation | Place-specific words, contextual experience and interpretation | Final authority for BEAMS and relationships such as 老字號 or 前世今生. Human and model provenance should stay visible and selectable. |

Run a 40-clip pilot with 5–8 decoded, non-duplicate keyframes per clip, ~200–320 frames after checking that cuts and short clips are represented. Avoid black fades and padding. Preserve the original timestamp and aspect ratio. Start Grounding DINO with RAM++ candidates plus a small list of curated Hong Kong objects so the first pass can also be audited for misses. Keep intermittent and persistent matches separate. Evidence should include frame count, timestamp, image region if available, raw model score, model and weight hash, prompt, and the review decision. Thresholds belong to each model and label family. Reject or demote detections from ambiguous/one-off frames through a review queue, with explicit exceptions for genuine brief objects. Review precision by tag and source, false negatives on a stratified sample, top rejected examples and coverage of Cantonese aliases. Publish reviewed machine labels under an explicit provenance filter that is off by default until reviewed examples hold up. The visual AI source and AI annotation provenance are independent axes. Do not infer precise landmark identity from broad tags.

No new checkpoints were executed for this report. The repo includes stills, vectors and remote media pointers. Real keyframe extraction needs access to the original clips or an authorised R2 cache and a known codec/timestamp policy. Run models offline with pinned revisions. Vercel AI SDK is unnecessary for that workflow.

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
