# Multilingual labels and word associations

The browser treats interface language, original label wording, embedding model, and association source as separate choices. A person can use the English interface while viewing Traditional Chinese and English labels from the same collection.

| Language or script | Current support |
| --- | --- |
| English (`en`) | English interface and label rendering. The research tool accepts SWOW-EN18 English cue and response counts. |
| Traditional Chinese (`zh-Hant`) | Translated interface and the archive's primary label script. The audit can join Mandarin SWOW-ZH23 through explicitly reviewed Simplified Chinese forms. |
| Simplified Chinese (`zh-Hans`) | Unicode label display and Mandarin SWOW-ZH23 association input. A separate interface translation has yet to be written. |
| Cantonese (`yue-Hant-HK`) | Label display and a distinct language tag for the planned Hong Kong association pilot. There is currently no Cantonese association file bundled with Réel. |
| Other languages | Unicode dataset labels and BCP 47-tagged research inputs. Add a reviewed interface JSON dictionary for the UI, a capable pinned model for semantic similarity, and a release for human association counts. Fonts and linguistic quality need to be checked per language. |

BGE-M3 currently supplies the archive label similarity graph. Researchers can compare it with GTE multilingual base and multilingual E5 large instruct from the same pinned registry. Model language counts describe the models' coverage. They do not certify recall for short Cantonese expressions, local names or code-switching. [BGE-M3](https://huggingface.co/BAAI/bge-m3) · [GTE multilingual base](https://huggingface.co/Alibaba-NLP/gte-multilingual-base) · [Multilingual E5 large instruct](https://huggingface.co/intfloat/multilingual-e5-large-instruct)

## Add a label language or a translated alias

1. Keep one stable ID per concept. Store the source wording in `text`, its tag in `language`, and film IDs in `matchingVideoIds`. Put disambiguating context in an optional `gloss`.
2. Add a reviewed `forms` map with exact strings used by external sources. For example:

   ```json
   {
     "id": "label-123",
     "text": "後巷",
     "language": "zh-Hant",
     "forms": {"en": ["alley"], "zh-Hans": ["后巷"], "yue-Hant-HK": ["後巷"]},
     "gloss": "The back lane between buildings",
     "matchingVideoIds": ["clip-123"]
   }
   ```

   Existing archive rows can use a separate alias JSON file keyed by their original stable IDs. The matcher uses Unicode NFC, case folding and whitespace normalization. Two labels sharing an alias are reported as ambiguous and skipped for that form. Add local vocabulary explicitly. A translated or script-converted string can refer to a different concept.
3. Run the comparison. The checked-in projection stays stable until an editor reviews changes and publishes a new index using the existing release workflow.

## Compare the graphs

Try the committed archive first. This uses the published semantic graph and derives co-occurrence from clips, with no model downloads:

```bash
python3 scripts/compare_label_graphs.py --out /tmp/reel-label-review.json
```

To re-embed an English or other-language catalog, install the dependencies in `scripts/requirements-text-embeddings.txt`. Then choose one or more models:

```bash
python3 scripts/compare_label_graphs.py --labels collection-labels.json \
  --default-label-language en \
  --model bge-m3 --model gte-multilingual-base --model multilingual-e5-large-instruct \
  --out /tmp/model-comparison.json
```

To add a human association release, obtain its count table from the original publisher. Use a UTF-8 CSV or TSV with a cue, response and count. Rename headers or pass their actual names in `--columns`. Use a single convention such as first responses (R1) throughout an analysis:

```bash
python3 scripts/compare_label_graphs.py --aliases reviewed-aliases.json \
  --association /path/to/english-r1.csv --association-language en \
  --source SWOW-EN18 --release '2018 R1' \
  --out /tmp/reel-private-english-audit.json
```

For Mandarin set the association language to `zh-Hans` and identify the exact SWOW-ZH23 release in the provenance. English and Mandarin releases carry their own terms. Check their permissions before redistributing transformed data. For comparison, the generated report can stay local. [Small World of Words releases](https://smallworldofwords.org/en/project/research) · [SWOW-ZH documentation](https://www.cailab.cn/swow/)

The report lists the top five neighbours for each source, cue coverage, ambiguous forms, and the count and denominator for every joined directional edge. The denominator includes responses outside the Réel catalog, so the score retains its original meaning. Co-occurrence measures shared clip IDs. Embedding scores use cosine similarity.

For a source whose terms allow the desired publication, add `--graph-out approved-associations.json` to the comparison. Build with `REEL_ASSOCIATIONS=approved-associations.json npm run build` or the equivalent Sites build. The app adds **Word associations** to the BEAMS Mind Map when a sidecar is present and identifies the source and language. The single-file offline preview omits the association sidecar. The archive ships its existing semantic graph and derives the “Seen together” layer from the filtered collection.

## Hong Kong association pilot

Choose around 20 cues across BEAMS. Include everyday labels, local names and a few cues with possible English or Mandarin matches. Ask participants to type their first response in Cantonese or the language they used to think of the word. Record response rank, cue ID and language. Include “I don’t know this cue” and distinguish it from an empty answer. Obtain consent for the intended aggregate publication and store contact details separately if collecting them.

For each cue, inspect its top associations beside BGE-M3, GTE and E5 neighbours and the clips that share the tags. Have a local speaker review glosses and false matches. Keep the original response wording, flag mixed-language or regional senses and publish aggregate directional counts with sample sizes. Re-run the release checks when a new language is added.
