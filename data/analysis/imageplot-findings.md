# Looking at 200 clips from Réel 香港：油麻地 AI 遊

This is a cultural reading of a measured corpus, not a Pixel-view shipping log. Machine tables live in [`imageplot-stats.md`](imageplot-stats.md). Embedding-pattern CSVs sit beside this file. Coordinates, edges, and IDs were not changed to produce it.

**How to read each entry.** *Evidence* is a fact or a formal test (Mann–Whitney + Cliff’s δ + BH-FDR, or a cosine mean with a pair count). *Finding* is one sentence, tagged `fact`, `test`, or `hypothesis`. *Meaning* is what that number does to place, time, identity, or technology. Every Meaning paragraph cites Evidence. No soul scores.

**Corpus.** 200 still frames from committed site thumbnails (ImagePlot 256px longest-side). 140 Recraft→Kling clips (`pipelineSlug`: `recraft-kling`), 60 Human phone clips from the 20 July 2025 walk. 319 video–label rows. 35 official BEAM(S) keywords; 51 extra walker labels. Prompt form: 「最油麻地的___」. Still frames are not the videos; temporal motion is out of scope. One AI pipeline only.

**Three spaces, not merged.** Pixel = 77 ImagePlot-parity measurements (public Pixel view uses ten standardized axes). Pixel was recomputed after r18 cropped 47 participant thumbnails. CLIP = OpenAI ViT-L/14 on the original pre-crop thumbnails (`video-v2`); its coordinates and edges are unchanged. BGE-M3 = label text (`label-v1`). CLIP distance is not BGE similarity. t-SNE in the explorer is a view of a model, not a map of Yau Ma Tei.

**Lenses, used one at a time.** Manovich: plot the distribution, keep the exception. Steyerl: rich vs poor image; later, the statistical mean image. Koblin: two crowds of traces, two clocks. Ridler: the labelled dataset is the work. Method for looking comes from Leo Lau, [Problems and Opportunity of Human Touch in AI Art](https://leolau.hk/writings/problems-and-opportunity-of-human-touch-in-ai-art-23a33cee4ef68360002482c557cad13f/): split authenticity into historical / type / expressive / experiential; treat Recraft–Kling, CLIP, BGE, and Pixel as materials with properties; punch up at pipelines and 港風 type-fluency, not at walkers; keep interesting flaws. Experiential authenticity (whether a clip “hit” someone) is not measured here.

This file is an organizer reading their own event. That is disclosed, not laundered into neutrality.

---

## 1. The closed deck and the walk

**Evidence.** AI: 140 clips, four per official keyword. Human: 60 clips; 50 multi-label. Official attachments 226 vs extra 93. Unique labels: 35 official, 51 extra ([`embedding-patterns.v1.json`](embedding-patterns.v1.json)). Eight official keywords have zero Human clips: 反面教材, 妖魔鬼怪, 屎橋, 廢水, 殖民色彩, 泳池, 甜品, 祠堂 ([`clip-keyword-ai-human.v1.csv`](clip-keyword-ai-human.v1.csv)).

**Finding (`fact`).** The generator filled a closed 35-word deck evenly; walkers reused some of those words, invented 51 others, and left eight official words unused.

**Meaning (Ridler — build your own dataset).** *Myriad (Tulips)* treats labelling as the artwork. 「成為 AI 記憶工程師」 asked walkers to do the same: not to fine-tune Recraft or Kling (this repo did not), but to author instances. The unused words are not walker failure. They show where the rule-set (BEAMS + 「最油麻地的___」) and the street diverged. Historical authenticity is already split in the JSON: `pipelineSlug` vs `participantSlug`, public `source: Human`. Provenance is not aura; it is how we can still tell which crowd made which row.

## 2. Saturated output, grey street

**Evidence.** `IP_SatMed` median AI 0.180 vs Human 0.139, Cliff’s δ = 0.344, p_BH = 7.5×10⁻⁴. `IP_SatH00` (least-saturated bin) median AI 0.159 vs Human 0.244, δ = −0.275, p_BH = 4.8×10⁻³. Both estimates shrink versus the padded baseline and survive BEAMS-category standardization ([`imageplot-stats.md`](imageplot-stats.md), [`ai-human-raw-tests.v1.csv`](ai-human-raw-tests.v1.csv), [`ai-human-std-tests.v1.csv`](ai-human-std-tests.v1.csv)).

**Finding (`test`).** On the same vocabulary, Recraft→Kling stills are more saturated; Human stills carry more near-grey pixels. The gap is not an artefact of who picked B vs E vs M.

**Meaning (Steyerl — type authenticity / distortion).** Steyerl’s poor image is degraded and fast; the Recraft still is the opposite: a *rich* image, platform-native, high chroma. Distortion here is not a claim about training-set membership (this repo has no LAION IDs). It is an output shift relative to the walker sample on the same words. Type authenticity asks whether a still “looks 油麻地.” Categorical fluency without inheriting the street is the tourist-cafe problem in Leo’s essay: the right ingredients, packed too tightly. Punch up at that default. Do not read Human grey as incompetence.

## 3. Histogram tails

**Evidence.** Grey bin `IP_GryH01`: median AI 0.067 vs Human 0.030, δ = 0.535, p_BH = 5.3×10⁻⁸. Brightest bin `IP_GryH15`: median AI 0.0057 vs Human 0.0006, δ = 0.437, p_BH = 1.4×10⁻⁵. `IP_BrtEnt` median AI 4.62 vs Human 4.52, δ = 0.271, p_BH = 0.0053. Letterboxing and text overlays can dominate edge/entropy outliers ([`imageplot-stats.md`](imageplot-stats.md)).

**Finding (`test`).** AI stills put more mass at both ends of the brightness histogram; Human stills sit in midtones. That is a distribution, not “AI is brighter.”

**Meaning (Manovich — keep the interesting flaw).** ImagePlot exists to stop us substituting a median for a culture. The tails are the Recraft–Kling *material*: crushed blacks and spare whites, the look of a mean cinematic still. Walker midtones and overlay outliers stay in the plot. Cleaning them out would be the neater story. Hue circular-mean medians also differ (AI 48.9° vs Human 30.9°). That is consistent with a warmer default, tagged `hypothesis` only: degrees are not a named filter, and we did not classify “golden hour” by eye on 200 frames.

## 4. Vertical structure

**Evidence.** `IP_PctVer` (Sobel, vertical share of strong edges): median Human 0.292 vs AI 0.248, δ = −0.309, p_BH = 0.0020. `IP_PctHor` moves the other way: AI 0.311 vs Human 0.250, δ = 0.338, p_BH = 0.00081. Survives standardization.

**Finding (`test`).** Human stills contain a larger share of vertical edges; AI stills, horizontal. Participant stills now retain their original aspect ratios; geometry and framing can both contribute to this result.

**Meaning (sense of place as posture).** 地方感 is not a vibe we award to Human rows. It is time on the street plus what the camera is pointed at: signage, facades, people standing. Vertical edges are one cheap index of that posture. AI stills, answering 「最油麻地的___」 without standing there, lean horizontal. Place, here, is attachment measured as geometry — and only that.

## 5. BEAMS is a thinking tool, not a look

**Evidence.** Kruskal–Wallis on 17 curated Pixel features by primary `B_CatCode`: 0 / 17 BH rejects ([`imageplot-stats.md`](imageplot-stats.md)). CLIP within- vs across-BEAMS cosine margin on all pairs: 0.0089 (within 0.631, across 0.622), matching the earlier semantic-tuning diagnostic. Split by source: AI margin 0.015, Human 0.008 ([`clip-beams-cosine.v1.csv`](clip-beams-cosine.v1.csv)).

**Finding (`test`).** Primary BEAMS category does not organize still-frame Pixel features. CLIP barely separates those categories either.

**Meaning (Manovich — type authenticity fails at category).** Yu’s BEAM spectrum is a way to *think* a city (belief, everyday, arts, memory, plus this event’s S). It is not a visual style space. If type authenticity means “looks like its BEAMS box,” both Pixel and CLIP fail that test. The interesting flaw is the one to keep: a useful taxonomy that does not paint.

## 6. CLIP’s latent space is CLIP’s

**Evidence.** CLIP keyword margin is larger than BEAMS: all-pair within-keyword cosine 0.670 vs across 0.622 (margin 0.048). AI same-keyword pairs 0.758 vs AI across-keyword 0.661 (margin 0.097). Human keyword margin 0.048 ([`clip-keyword-cosine.v1.csv`](clip-keyword-cosine.v1.csv)). kNN source purity at k=10: AI 0.991, Human 0.842, all 0.947 ([`clip-knn-source-purity.v1.csv`](clip-knn-source-purity.v1.csv)).

**Finding (`fact`).** CLIP clusters same official keyword more than it clusters BEAMS boxes, and it almost never puts a walker still in an AI clip’s ten nearest neighbors.

**Meaning (AI as material).** The explorer’s CLIP cloud is a view of ViT-L/14, not an unconscious of 油麻地. Proximity there is not geography. The material property is: this encoder hears the repeated Recraft–Kling *look* of a word more than it hears B/E/A/M/S. Layers of agency when looking: walker, organizer’s rule-set, Recraft–Kling, CLIP, and the scraped visual culture compressed into that encoder. Do not collapse those into “AI vs Human.”

## 7. Same word, two worlds

**Evidence.** Mean CLIP cosine: AI–AI 0.663 (9730 pairs), Human–Human 0.633 (1770), AI–Human 0.576 (8400) ([`clip-source-cosine.v1.csv`](clip-source-cosine.v1.csv)). Per official keyword, AI–Human pair means range from 路牌 0.466 and 種族 0.479 to 唐樓 0.684 and 公園 0.674; 天空 0.771 has n_Human=1. Formal AI∩Human n≥5: 0 keywords ([`clip-keyword-ai-human.v1.csv`](clip-keyword-ai-human.v1.csv)).

**Finding (`fact`).** Sharing a keyword does not make an AI still and a walker still near in CLIP. Under the locked n≥5 gate, that remains descriptive.

**Meaning (Ridler — historical origin split on one word).** The label is shared; the labelled instance is not. Fine-tuning did not happen. What happened is Cage-like conditions (35 words, four generated clips each) plus a walk that sometimes refused the word. 路牌 is a useful low-cosine example: a street object whose generated type and whose photographed instance do not meet in CLIP. Authenticity here is historical (who made the row) plus expressive (whether the walker kept the word), not type match.

## 8. Pixel neighbors are not CLIP neighbors

**Evidence.** kNN overlap between CLIP cosine and Pixel cosine (same ten standardized ImagePlot axes as the public Pixel space): 0.089 at k=5 vs chance 0.025; 0.133 at k=10 vs chance 0.050 ([`clip-pixel-knn-overlap.v1.csv`](clip-pixel-knn-overlap.v1.csv)).

**Finding (`fact`).** A clip’s Pixel neighbors and CLIP neighbors mostly disagree. Overlap is above chance and still low.

**Meaning (Steyerl + two distances).** “Looks like” in chroma and edges is not “means like” in CLIP. That is the point of keeping two spaces. Steyerl’s later mean image is a statistical average; Pixel measures the still’s own histogram, CLIP measures resemblance to a web-trained encoder. If 港風 is type-fluency in CLIP, Pixel can still show the grey street. Expose performative authenticity by holding both distances in view, not by calling Human “real.”

## 9. Extra vocabulary

**Evidence.** 51 extra labels, all `provenance` containing `human`. 23 / 51 have a nearest official keyword in a *different* BEAMS box. Examples: 街坊 → 路牌 (B→M), 住屋 → 呼吸 (M→S), 竹棚 → 祠堂 (A→B), 鐵閘 → 屎橋 (M→A), 信互助網絡 → 信仰 (B→B, cosine 0.544). Tight same-box neighbors: 招牌 → 生招牌 0.808, 老店 → 老字號 0.782 ([`label-extra-neighbors.v1.csv`](label-extra-neighbors.v1.csv)). BGE within–across BEAMS margin: 0.029 on all 86 labels, 0.024 on the 35 official ones. 37 / 86 labels have their single nearest neighbor in another box ([`label-beams-cosine.v1.csv`](label-beams-cosine.v1.csv), [`embedding-patterns.v1.json`](embedding-patterns.v1.json)).

**Finding (`fact`).** Walkers added a second lexicon. BGE often maps it onto the nearest official word, including across BEAMS boxes, and even official keywords are only weakly boxed.

**Meaning (expressive authenticity; punch up).** We cannot inspect a self. We can count words the closed deck did not budget for: 街坊, 住屋, 信互助網絡, 老樹, 鐵閘. That is expressive in Leo’s sense: a relation to history and values, inferred from labels, not from claimed sincerity. 信互助網絡 → 信仰 is BGE hearing the character 信, a property of the text model, not a joke about the walk. Appropriation, structurally: a commercial pipeline was asked 「最油麻地的___」 without the street’s consent; the event already searched Have I Been Trained / LAION for 油麻地. This repo cannot prove those photos were in LAION. What it can show is the inverse move: walkers named what the prompt did not.

## 10. Two clocks

**Evidence.** Duration AI median 10.06 s, sd 0.013, min 10.03, max 10.06. Human median 13.68 s, mean 17.13, sd 10.22, min 5.46, max 50.87 ([`embedding-patterns.v1.json`](embedding-patterns.v1.json)).

**Finding (`fact`).** Kling clips are timed to a ~10 s machine clock. Walker clips are not.

**Meaning (Koblin — effort is not soul).** *Flight Patterns* and *The Sheep Market* make a crowd’s micro-traces visible. Here there are two crowds: 140 generated traces with one duration, 60 walked traces with a spread. Effort is not a soul metric (Leo: handmade work can be hollow). The two clocks are still a fact about how each crowd was allowed to take time. Machine time is a Recraft–Kling property. Walking time is uneven because people stopped, or didn’t, or kept recording.

## 11. Homogeneity, not collapse

**Evidence.** Per-clip mean CLIP cosine to others of the same source: AI 0.663 vs Human 0.633. Mann–Whitney on those 140 vs 60 means: Cliff’s δ = 0.366, p = 4.2×10⁻⁵ ([`embedding-patterns.v1.json`](embedding-patterns.v1.json)). Combined with kNN purity 0.991 for AI (entry 6).

**Finding (`test`).** AI stills are more like other AI stills than Human stills are like other Human stills. That is homogeneity in this sample.

**Meaning (defaults / collapse *risk*).** Model collapse, strictly, is iterative training on a model’s own outputs. This corpus is one generation pass. We do not claim Recraft or Kling collapsed. We do claim the sample is tight: a default look, high kNN self-purity, saturated tails. Collapse *risk* is the name for what happens if that look is fed back as “Yau Ma Tei.” The null would have been AI–AI cosine ≤ Human–Human. It was not.

## 12. Three spaces, none of them the street

**Evidence.** Pixel: AI/Human effects on saturation, grey tails, vertical edges; BEAMS Kruskal 0/17. CLIP: source purity 0.95 at k=10; BEAMS margin 0.009; Pixel∩CLIP kNN overlap 0.13 at k=10. BGE: BEAMS margin 0.029; 51 extra labels. Historical records: extractor `imageplot-behavioral-parity-2.2.v1`, feature CSV sha256 `c96bd4511d060fd252eb15e5945622fb98ec18bd89018bda799023dcd583c758`, CLIP `video-v2`, labels `label-v1` ([`imageplot-stats.md`](imageplot-stats.md), [`embedding-patterns.v1.json`](embedding-patterns.v1.json)).

**Finding (`fact`).** The three spaces disagree about what is near what. None of them is Yau Ma Tei. Documentation makes that inspectable.

**Meaning (accountable process).** Leo: treat the system as material; document how the work arrived. Hashes and pipeline fields are historical authenticity, not kintsugi gold. The gold — if the metaphor is allowed once, as method not ornament — is choosing to keep the mismatch: rich vs poor stills, keyword vs look, official vs extra words, 10 s vs 50 s. Memory engineering, for this artefact, is not stuffing CLIP with more 港風. It is leaving the three distances visible so a later walk can argue with them.

---

## What changed after cropping

The main saturation, brightness-tail and edge-orientation results keep their direction and remain significant after false-discovery correction, though their effects shrink. Eight features newly pass the correction (including aspect ratio, a direct consequence of different framing); six no longer pass: `IP_SatH13`, `IP_GTC_Brt`, `IP_SatH04`, `IP_GBL_Hue`, `IP_SatH03`, and `IP_GTL_Sat`. Treat those results as sensitive to thumbnail preparation.

## What this cannot claim

- Experiential authenticity: no audience survey of what “hit.”
- LAION membership of any Yau Ma Tei photograph.
- Fine-tuning of Recraft or Kling on the walk.
- Temporal ImagePlot (motion, cuts, sound).
- A second AI pipeline, so no model-vs-model look.
- That Human = authentic and AI = fake. 港風 already sells authenticity as a type.

Pixel view remains shipped because the Pixel effects are stable, audience-legible, and non-redundant with CLIP. That decision is in [`imageplot-stats.md`](imageplot-stats.md). This file is the reading of those effects.
