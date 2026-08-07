# BEAM(S) review queue

Every participant tag now has a curator-reviewed BEAM(S) category in
`data/beams-tag-mappings.json`. The current archive contains 183 approved tag
mappings:

- 74 approved exact-label mappings
- 109 approved curator decisions
- 0 mappings remaining in `review`

The first list below is the original automated suggestion snapshot.
`category only` means that a defensible official label was not selected.
Do not replace the original participant vocabulary when curating a mapping;
update the mapping object while retaining `rawTag` and `normalizedTag`.

## Original automated suggestions

- `交通` → E / category only; confidence 0.80; 1 occurrence
- `住屋` → M / 唐樓; confidence 0.75; 1 occurrence
- `信互助網絡` → B / 同鄉; confidence 0.85; 1 occurrence
- `信鄰里關係` → B / 同鄉; confidence 0.85; 1 occurrence
- `價值` → B / category only; confidence 0.80; 1 occurrence
- `利和秤號` → M / 老字號; confidence 0.90; 1 occurrence
- `古蹟` → M / 地標; confidence 0.90; 1 occurrence
- `單車` → E / category only; confidence 0.70; 2 occurrences
- `基道小學` → B / 校園; confidence 0.95; 1 occurrence
- `堆疊` → A / category only; confidence 0.50; 3 occurrences
- `大自然` → E / 公園; confidence 0.85; 1 occurrence
- `天后廟` → B / 祠堂; confidence 0.90; 3 occurrences
- `字體` → A / 書法; confidence 0.85; 3 occurrences
- `家庭` → B / 同鄉; confidence 0.65; 1 occurrence
- `寄託` → S / category only; confidence 0.70; 2 occurrences
- `密集` → E / category only; confidence 0.55; 7 occurrences
- `導賞團` → S / 相聚; confidence 0.65; 1 occurrence
- `小巴` → E / category only; confidence 0.65; 1 occurrence
- `居住` → E / category only; confidence 0.70; 1 occurrence
- `工具` → E / category only; confidence 0.65; 1 occurrence
- `工藝` → A / 手工藝; confidence 0.95; 1 occurrence
- `廚具` → E / category only; confidence 0.70; 2 occurrences
- `建築` → M / 唐樓; confidence 0.75; 4 occurrences
- `情感` → S / category only; confidence 0.75; 2 occurrences
- `招牌` → M / 生招牌; confidence 0.90; 5 occurrences
- `日常` → E / category only; confidence 0.80; 1 occurrence
- `時間流動` → S / 時間觀; confidence 0.95; 1 occurrence
- `果欄` → E / 檔口; confidence 0.85; 5 occurrences
- `樹木` → E / 公園; confidence 0.80; 1 occurrence
- `樹林` → E / 公園; confidence 0.80; 1 occurrence
- `樹根` → E / 公園; confidence 0.75; 1 occurrence
- `毛孩` → E / 吉祥物; confidence 0.75; 2 occurrences
- `生存` → B / category only; confidence 0.55; 1 occurrence
- `生果批發` → E / 檔口; confidence 0.85; 1 occurrence
- `生活` → E / category only; confidence 0.80; 2 occurrences
- `生鏽` → M / 褪色; confidence 0.80; 3 occurrences
- `白底紅字` → A / 書法; confidence 0.70; 1 occurrence
- `百老匯電影中心` → A / 娛樂; confidence 0.90; 2 occurrences
- `社區` → B / 同鄉; confidence 0.75; 1 occurrence
- `秤` → E / category only; confidence 0.55; 1 occurrence
- `空間` → S / category only; confidence 0.50; 4 occurrences
- `竹棚` → A / 手工藝; confidence 0.80; 1 occurrence
- `粗獷建築` → M / 唐樓; confidence 0.70; 1 occurrence
- `維修` → A / 手工藝; confidence 0.60; 1 occurrence
- `老店` → M / 老字號; confidence 0.95; 3 occurrences
- `老樹` → E / 公園; confidence 0.75; 2 occurrences
- `色彩` → A / 壁畫; confidence 0.60; 2 occurrences
- `葫蘆` → A / 手工藝; confidence 0.65; 1 occurrence
- `街坊` → B / 同鄉; confidence 0.75; 5 occurrences
- `街道` → E / category only; confidence 0.65; 3 occurrences
- `街邊` → E / category only; confidence 0.70; 1 occurrence
- `貓` → E / 吉祥物; confidence 0.70; 2 occurrences
- `貨車` → E / category only; confidence 0.65; 1 occurrence
- `質感` → A / 手工藝; confidence 0.55; 1 occurrence
- `道路` → E / category only; confidence 0.70; 1 occurrence
- `鐵皮` → M / 褪色; confidence 0.60; 4 occurrences
- `鐵閘` → E / 檔口; confidence 0.70; 1 occurrence
- `陳枝記` → M / 老字號; confidence 0.90; 1 occurrence
- `馬賽克` → A / 壁畫; confidence 0.80; 1 occurrence
- `黃昏` → S / 天空; confidence 0.80; 1 occurrence


# Reviewed Results

These curator decisions have been applied to both
`data/participant-media.json` and `data/beams-tag-mappings.json` by
`scripts/apply_beams_review.py`.

Confirm OK

- `信互助網絡` → B
- `信鄰里關係` → B
- `價值` → B
- `家庭` → B
- `社區` → B
- `街坊` → B
-
- `交通` → E
- `小巴` → E
- `單車` → E
- `居住` → E
- `大自然` → E
- `廚具` → E
- `日常` → E
- `老樹` → E
- `樹木` → E
- `樹林` → E
- `樹根` → E
- `毛孩` → E
- `秤` → E
- `街道` → E
- `街邊` → E
- `道路` → E
- `貓` → E
- `貨車` → E
-
- `字體` → A
- `白底紅字` → A
- `竹棚` → A
- `色彩` → A
- `葫蘆` → A
- `馬賽克` → A
-
- `住屋` → M
- `古蹟` → M
- `建築` → M
- `招牌` → M
- `生鏽` → M
- `老店` → M
- `鐵皮` → M
-
- `寄託` → S
- `情感` → S
- `空間` → S
- `黃昏` → S

轉 BEAMS category

- `堆疊` → S
- `密集` → S
- `導賞團` → A
- `工具` → A
- `生存` → S
- `生活` → S
- `粗獷建築` → A
- `維修` → E
- `質感` → S
- `鐵閘` → M

轉 tag (remap to a new tag)

- `利和秤號` → M / 轉做老字號
- `基道小學` → B / 轉做校園
- `天后廟` → B / 轉做信仰
- `工藝` → A / 轉做手工藝
- `時間流動` → S / 轉做時間觀
- `果欄` → E / 轉做檔口
- `生果批發` → E / 檔口
- `百老匯電影中心` → A / 轉做娛樂
- `陳枝記` → M / 轉做老字號
