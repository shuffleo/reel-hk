# BEAM(S) classification instruction

This is the canonical taxonomy for Réel 香港：油麻地 AI 遊. The supplied visual reference is stored beside this document as `beams-taxonomy.png`.

| Code | Chinese | English | Official keywords |
|---|---|---|---|
| B | 信念和價值觀 | Belief and Value | 同鄉、種族、祠堂、信仰、妖魔鬼怪、反面教材、校園 |
| E | 日常生活風格 | Everyday Lifestyle | 甜品、廢水、公園、泳池、檔口、花紋、吉祥物 |
| A | 藝術和創造 | Arts and Creation | 雕塑、壁畫、娛樂、手工藝、書法、屎橋、排練 |
| M | 記憶 | Memories | 殖民色彩、地標、老字號、生招牌、唐樓、褪色、路牌 |
| S | 主觀體驗概念 | Subjective exp. & ideas | 落場時間、前世今生、天空、時間觀、滴水、相聚、呼吸 |

## Classification rules

1. Preserve the participant’s original tag in `rawTag`.
2. Normalize only Unicode representation and boundary whitespace.
3. An exact official keyword is automatically approved with confidence `1.0`.
4. A noncanonical keyword receives one best-fit category and, only when defensible, one closest official keyword.
5. Every inferred mapping remains `review` until a curator approves it.
6. Never overwrite, translate, merge, or silently discard participant vocabulary.
7. A video may have any number of tags and may span multiple BEAM(S) categories.
8. Folder names and filenames are not semantic authority after import; JSON is the source of truth.

Mappings are stored in `data/beams-tag-mappings.json`. The taxonomy’s machine-readable counterpart is `data/beams-taxonomy.json`.
