#!/usr/bin/env python3
"""Publish Pixel Analysis narrative JSON from committed ImagePlot/CLIP/BGE tables.

Does not recompute PCA, CLIP, or ImagePlot features. Captions follow
data/analysis/imageplot-findings.md §§1–12.
"""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
ANALYSIS = Path("data/analysis")
VIDEO_INDEX_PATH = Path("site/assets/data/video-index.v2.json")
IMAGEPLOT_PATH = Path("site/assets/data/imageplot-features.v1.json")
PATTERNS_PATH = ANALYSIS / "embedding-patterns.v1.json"
PUBLIC_PATH = Path("site/assets/data/pixel-analysis.v1.json")
MANIFEST_PATH = Path("site/assets/data/index-manifest.json")
ANALYSIS_VERSION = "pixel-analysis-v1"
PLOT_PACKAGE = "@observablehq/plot"
PLOT_VERSION = "0.6.17"
SCHEMA_VERSION = 1

FINDINGS: list[dict[str, str]] = [
    {
        "id": "closed-deck",
        "title": "The closed deck and the walk",
        "titleZh": "封閉詞庫同街坊行走",
        "finding": (
            "The generator filled a closed 35-word deck evenly; walkers reused "
            "some of those words, invented 51 others, and left eight official "
            "words unused."
        ),
        "findingZh": (
            "生成器平均用晒 35 個指定詞；街坊重用咗一部分，另外自創 51 個，"
            "仲有八個官方詞冇人用。"
        ),
        "meaning": (
            "The unused words show where the BEAMS + 「最油麻地的___」 rule-set "
            "and the street diverged. Provenance is how we can still tell which "
            "crowd made which row."
        ),
        "meaningZh": (
            "冇人用嘅詞顯示 BEAMS 加「最油麻地的___」規則同現實街道有距離。"
            "來源資料仍然分得清邊班人整邊行。"
        ),
    },
    {
        "id": "saturated-output",
        "title": "Saturated output, grey street",
        "titleZh": "飽和輸出，灰色街道",
        "finding": (
            "On the same vocabulary, Recraft→Kling stills are more saturated; "
            "Human stills carry more near-grey pixels. The gap is not an artefact "
            "of who picked B vs E vs M."
        ),
        "findingZh": (
            "同一個詞庫底下，Recraft→Kling 定格更飽和；街坊定格有更多近灰色像素。"
            "呢個差距唔係因為邊個揀咗 B、E 定 M。"
        ),
        "meaning": (
            "The Recraft still is a rich, high-chroma image. Type authenticity "
            "asks whether a still “looks 油麻地”; categorical fluency without "
            "inheriting the street is the tourist-cafe problem."
        ),
        "meaningZh": (
            "Recraft 定格係高彩度嘅富圖像。類型真實性問張相似唔似油麻地；"
            "只得分類流暢、冇繼承街道，就係遊客Cafe問題。"
        ),
    },
    {
        "id": "histogram-tails",
        "title": "Histogram tails",
        "titleZh": "亮度直方圖兩邊",
        "finding": (
            "AI stills put more mass at both ends of the brightness histogram; "
            "Human stills sit in midtones. That is a distribution, not “AI is "
            "brighter.”"
        ),
        "findingZh": (
            "AI 定格喺亮度直方圖兩端放更多像素；街坊定格坐喺中間調。"
            "呢個係分佈，唔係「AI 比較光」。"
        ),
        "meaning": (
            "The tails are Recraft–Kling material: crushed blacks and spare "
            "whites. Walker midtones and overlay outliers stay in the plot."
        ),
        "meaningZh": (
            "兩端係 Recraft–Kling 材料：死黑同少量死白。"
            "街坊中間調同疊字離群值留喺圖入面。"
        ),
    },
    {
        "id": "vertical-structure",
        "title": "Vertical structure",
        "titleZh": "垂直結構",
        "finding": (
            "Human stills contain a larger share of vertical edges; AI stills, "
            "horizontal. Both collections are vertical-format clips, so this is "
            "structure inside the frame."
        ),
        "findingZh": (
            "街坊定格有更多垂直邊緣；AI 定格傾向水平。"
            "兩批都係直幅片，所以呢個係畫面入面嘅結構。"
        ),
        "meaning": (
            "Vertical edges are one cheap index of street posture: signage, "
            "facades, people standing. AI stills answering the prompt without "
            "standing there lean horizontal."
        ),
        "meaningZh": (
            "垂直邊緣係便宜嘅街道姿勢指標：招牌、立面、企喺度嘅人。"
            "AI 定格回應提示但冇企喺現場，就傾向水平。"
        ),
    },
    {
        "id": "beams-not-a-look",
        "title": "BEAMS is a thinking tool, not a look",
        "titleZh": "BEAMS 係思考工具，唔係一種樣",
        "finding": (
            "Primary BEAMS category does not organize still-frame Pixel features. "
            "CLIP barely separates those categories either."
        ),
        "findingZh": (
            "主 BEAMS 類別組織唔到定格 Pixel 特徵。CLIP 都幾乎分唔開呢啲類別。"
        ),
        "meaning": (
            "Yu’s BEAM spectrum is a way to think a city. It is not a visual "
            "style space. A useful taxonomy that does not paint is the flaw to keep."
        ),
        "meaningZh": (
            "余氏 BEAM 光譜係諗城市嘅方法，唔係視覺風格空間。"
            "有用嘅分類但畫唔出樣，係要留低嘅缺陷。"
        ),
    },
    {
        "id": "clip-space",
        "title": "CLIP’s latent space is CLIP’s",
        "titleZh": "CLIP 嘅潛空間係 CLIP 自己嘅",
        "finding": (
            "CLIP clusters same official keyword more than it clusters BEAMS "
            "boxes, and it almost never puts a walker still in an AI clip’s ten "
            "nearest neighbors."
        ),
        "findingZh": (
            "CLIP 聚集同一個官方關鍵詞，多過聚集 BEAMS 盒；"
            "街坊定格幾乎唔會出現喺 AI 片段嘅十個最近鄰。"
        ),
        "meaning": (
            "The explorer’s CLIP cloud is a view of ViT-L/14, not an unconscious "
            "of 油麻地. This encoder hears the repeated Recraft–Kling look of a "
            "word more than it hears B/E/A/M/S."
        ),
        "meaningZh": (
            "瀏覽器入面嘅 CLIP 雲係 ViT-L/14 嘅視圖，唔係油麻地嘅潛意識。"
            "呢個編碼器聽到重複嘅 Recraft–Kling 詞彙樣，多過聽到 B/E/A/M/S。"
        ),
    },
    {
        "id": "same-word",
        "title": "Same word, two worlds",
        "titleZh": "同一個詞，兩個世界",
        "finding": (
            "Sharing a keyword does not make an AI still and a walker still near "
            "in CLIP. Under the locked n≥5 gate, that remains descriptive."
        ),
        "findingZh": (
            "共用一個關鍵詞，唔代表 AI 定格同街坊定格喺 CLIP 入面接近。"
            "喺鎖定嘅 n≥5 門檻下，呢個仍然只係描述。"
        ),
        "meaning": (
            "The label is shared; the labelled instance is not. 路牌 is a useful "
            "low-cosine example: generated type and photographed instance do not "
            "meet in CLIP."
        ),
        "meaningZh": (
            "標籤共用，實例唔共用。「路牌」係有用嘅低餘弦例子："
            "生成字同拍到嘅實物喺 CLIP 入面遇唔到。"
        ),
    },
    {
        "id": "pixel-vs-clip",
        "title": "Pixel neighbors are not CLIP neighbors",
        "titleZh": "Pixel 鄰居唔係 CLIP 鄰居",
        "finding": (
            "A clip’s Pixel neighbors and CLIP neighbors mostly disagree. "
            "Overlap is above chance and still low."
        ),
        "findingZh": (
            "一條片嘅 Pixel 鄰居同 CLIP 鄰居多數唔一致。重疊高過隨機，但仍然低。"
        ),
        "meaning": (
            "“Looks like” in chroma and edges is not “means like” in CLIP. That "
            "is the point of keeping two spaces."
        ),
        "meaningZh": (
            "色度同邊緣上「睇落似」唔等於 CLIP 入面「意思似」。所以要留兩個空間。"
        ),
    },
    {
        "id": "extra-vocabulary",
        "title": "Extra vocabulary",
        "titleZh": "額外詞彙",
        "finding": (
            "Walkers added a second lexicon. BGE often maps it onto the nearest "
            "official word, including across BEAMS boxes, and even official "
            "keywords are only weakly boxed."
        ),
        "findingZh": (
            "街坊加咗第二套詞庫。BGE 經常將佢映射去最近嘅官方詞，包括跨 BEAMS 盒；"
            "官方關鍵詞本身都只係弱分盒。"
        ),
        "meaning": (
            "We can count words the closed deck did not budget for. "
            "信互助網絡 → 信仰 is BGE hearing 信, a property of the text model."
        ),
        "meaningZh": (
            "我哋數得到封閉詞庫冇預算嘅字。"
            "「信互助網絡 → 信仰」係 BGE 聽到「信」，係文本模型嘅特性。"
        ),
    },
    {
        "id": "two-clocks",
        "title": "Two clocks",
        "titleZh": "兩個時鐘",
        "finding": "Kling clips are timed to a ~10 s machine clock. Walker clips are not.",
        "findingZh": "Kling 片段跟住大約 10 秒嘅機器時鐘。街坊片段唔係。",
        "meaning": (
            "Two crowds of traces: 140 generated clips with one duration, 60 "
            "walked clips with a spread. Machine time is a Recraft–Kling property."
        ),
        "meaningZh": (
            "兩班痕跡：140 條同一時長嘅生成片，60 條時長散開嘅街坊片。"
            "機器時間係 Recraft–Kling 嘅特性。"
        ),
    },
    {
        "id": "homogeneity",
        "title": "Homogeneity, not collapse",
        "titleZh": "同質，唔係崩塌",
        "finding": (
            "AI stills are more like other AI stills than Human stills are like "
            "other Human stills. That is homogeneity in this sample."
        ),
        "findingZh": (
            "AI 定格更似其他 AI 定格，多過街坊定格似其他街坊定格。"
            "呢個係呢個樣本入面嘅同質。"
        ),
        "meaning": (
            "This corpus is one generation pass, not model collapse. Collapse "
            "risk is the name for feeding that tight default look back as "
            "“Yau Ma Tei.”"
        ),
        "meaningZh": (
            "呢個語料係一次生成，唔係模型崩塌。"
            "風險係將嗰種緊密預設樣再餵返入去當「油麻地」。"
        ),
    },
    {
        "id": "three-spaces",
        "title": "Three spaces, none of them the street",
        "titleZh": "三個空間，冇一個係街道",
        "finding": (
            "The three spaces disagree about what is near what. None of them is "
            "Yau Ma Tei. Documentation makes that inspectable."
        ),
        "findingZh": (
            "三個空間對「邊啲近邊啲」意見唔同。冇一個係油麻地。文件令呢樣檢查得到。"
        ),
        "meaning": (
            "Keep the mismatch visible: rich vs poor stills, keyword vs look, "
            "official vs extra words, 10 s vs 50 s."
        ),
        "meaningZh": (
            "留低錯配：濃同淡定格、關鍵詞同樣、官方同額外詞、10 秒同 50 秒。"
        ),
    },
]


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def round_num(value: Any, digits: int = 4) -> float | None:
    if value is None or value == "":
        return None
    number = float(value)
    return round(number, digits)


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def row_named(rows: list[dict[str, str]], key: str, value: str) -> dict[str, str]:
    for row in rows:
        if row.get(key) == value:
            return row
    raise KeyError(f"{key}={value!r} missing in table")


def test_row(rows: list[dict[str, str]], feature: str) -> dict[str, Any]:
    row = row_named(rows, "feature", feature)
    return {
        "feature": feature,
        "medianAI": round_num(row["median_a"], 4),
        "medianHuman": round_num(row["median_b"], 4),
        "cliffsDelta": round_num(row["cliffs_delta"], 3),
        "pBh": float(row["p_bh"]),
        "rejectBh": row["reject_bh"].lower() == "true",
    }


def build_artifact(root: Path) -> dict[str, Any]:
    patterns = json.loads((root / PATTERNS_PATH).read_text(encoding="utf-8"))
    videos = json.loads((root / VIDEO_INDEX_PATH).read_text(encoding="utf-8"))
    imageplot = json.loads((root / IMAGEPLOT_PATH).read_text(encoding="utf-8"))
    features_by_id = {
        record["id"]: record for record in imageplot["records"] if isinstance(record, dict)
    }
    raw_tests = read_csv(root / ANALYSIS / "ai-human-raw-tests.v1.csv")
    keyword_ai_human = read_csv(root / ANALYSIS / "clip-keyword-ai-human.v1.csv")
    extra_neighbors = read_csv(root / ANALYSIS / "label-extra-neighbors.v1.csv")
    knn_overlap = read_csv(root / ANALYSIS / "clip-pixel-knn-overlap.v1.csv")
    knn_purity = read_csv(root / ANALYSIS / "clip-knn-source-purity.v1.csv")

    unused = sorted(
        row["L_Text"]
        for row in keyword_ai_human
        if int(float(row["n_human"] or 0)) == 0
    )
    keyword_pairs = [
        {
            "label": row["L_Text"],
            "nAI": int(float(row["n_ai"] or 0)),
            "nHuman": int(float(row["n_human"] or 0)),
            "nPairs": int(float(row["n_pairs"] or 0)),
            "meanCosine": round_num(row["mean_cosine"], 3)
            if row["mean_cosine"]
            else None,
        }
        for row in keyword_ai_human
    ]
    cross_box = [
        {
            "label": row["L_Text"],
            "category": row["L_CatCode"],
            "nearestOfficial": row["nearest_official"],
            "nearestCategory": row["nearest_official_cat"],
            "cosine": round_num(row["cosine"], 3),
        }
        for row in extra_neighbors
        if row.get("same_category", "").lower() == "false"
    ]
    tight_same = [
        {
            "label": row["L_Text"],
            "nearestOfficial": row["nearest_official"],
            "cosine": round_num(row["cosine"], 3),
        }
        for row in extra_neighbors
        if row.get("same_category", "").lower() == "true"
        and float(row["cosine"]) >= 0.78
    ]

    point_features = (
        "IP_SatMed",
        "IP_SatH00",
        "IP_GryH01",
        "IP_GryH15",
        "IP_BrtEnt",
        "IP_PctVer",
        "IP_PctHor",
    )
    points = []
    for video in videos:
        video_id = video["id"]
        record = features_by_id.get(video_id)
        if not record:
            raise KeyError(f"missing ImagePlot record for {video_id}")
        row = {
            "id": video_id,
            "source": video["source"],
            "durationSeconds": round_num(video.get("durationSeconds"), 3),
        }
        for name in point_features:
            row[name] = round_num(record.get(name), 4)
        points.append(row)

    n_ai = sum(1 for video in videos if video["source"] == "AI")
    n_human = sum(1 for video in videos if video["source"] == "Human")
    if n_ai != 140 or n_human != 60:
        raise ValueError(f"expected 140 AI / 60 Human, got {n_ai}/{n_human}")

    purity10 = {
        row["source"]: round_num(row["mean_purity"], 3)
        for row in knn_purity
        if row["k"] == "10"
    }
    overlap = {
        row["k"]: {
            "k": int(row["k"]),
            "meanOverlap": round_num(row["mean_overlap"], 3),
            "chance": round_num(row["chance"], 3),
        }
        for row in knn_overlap
    }
    clip = patterns["clip"]
    label = patterns["label"]
    duration = patterns["duration"]

    cards = []
    for index, finding in enumerate(FINDINGS, start=1):
        card: dict[str, Any] = {
            "id": finding["id"],
            "order": index,
            "title": finding["title"],
            "titleZh": finding["titleZh"],
            "finding": finding["finding"],
            "findingZh": finding["findingZh"],
            "meaning": finding["meaning"],
            "meaningZh": finding["meaningZh"],
        }
        if finding["id"] == "closed-deck":
            card["chart"] = "source-counts"
            card["sourceCounts"] = {"AI": n_ai, "Human": n_human}
            card["nOfficialLabels"] = patterns["nOfficialLabels"]
            card["nExtraLabels"] = patterns["nExtraLabels"]
            card["unusedOfficialKeywords"] = unused
        elif finding["id"] == "saturated-output":
            card["chart"] = "source-dots"
            card["tests"] = [
                test_row(raw_tests, "IP_SatMed"),
                test_row(raw_tests, "IP_SatH00"),
            ]
            card["y"] = "IP_SatMed"
        elif finding["id"] == "histogram-tails":
            card["chart"] = "source-dots"
            card["tests"] = [
                test_row(raw_tests, "IP_GryH01"),
                test_row(raw_tests, "IP_GryH15"),
                test_row(raw_tests, "IP_BrtEnt"),
            ]
            card["y"] = "IP_GryH01"
        elif finding["id"] == "vertical-structure":
            card["chart"] = "edge-scatter"
            card["tests"] = [
                test_row(raw_tests, "IP_PctVer"),
                test_row(raw_tests, "IP_PctHor"),
            ]
        elif finding["id"] == "beams-not-a-look":
            card["chart"] = "margin-bars"
            card["kruskalRejects"] = "0/17"
            card["bars"] = [
                {
                    "label": "CLIP BEAMS",
                    "margin": round_num(clip["beams"]["allMargin"], 4),
                },
                {
                    "label": "CLIP keyword",
                    "margin": round_num(clip["keyword"]["allMargin"], 4),
                },
            ]
        elif finding["id"] == "clip-space":
            card["chart"] = "purity-bars"
            card["keywordMargin"] = round_num(clip["keyword"]["allMargin"], 3)
            card["beamsMargin"] = round_num(clip["beams"]["allMargin"], 3)
            card["knnPurityAt10"] = purity10
        elif finding["id"] == "same-word":
            card["chart"] = "keyword-cosine"
            card["keywords"] = keyword_pairs
            card["formalKeywordAIHuman"] = clip["formalKeywordAIHuman"]
        elif finding["id"] == "pixel-vs-clip":
            card["chart"] = "overlap-bars"
            card["knnOverlap"] = overlap
        elif finding["id"] == "extra-vocabulary":
            card["chart"] = "extra-neighbors"
            card["nExtra"] = label["nExtra"]
            card["nExtraCrossCategoryNearest"] = label["nExtraCrossCategoryNearest"]
            card["beamsAllMargin"] = round_num(label["beamsAllMargin"], 3)
            card["crossBoxSample"] = cross_box[:12]
            card["tightSameBox"] = tight_same
        elif finding["id"] == "two-clocks":
            card["chart"] = "duration-dots"
            card["duration"] = {
                "median": {
                    "AI": round_num(duration["median"]["AI"], 3),
                    "Human": round_num(duration["median"]["Human"], 3),
                },
                "std": {
                    "AI": round_num(duration["std"]["AI"], 4),
                    "Human": round_num(duration["std"]["Human"], 2),
                },
                "min": {
                    "AI": round_num(duration["min"]["AI"], 3),
                    "Human": round_num(duration["min"]["Human"], 3),
                },
                "max": {
                    "AI": round_num(duration["max"]["AI"], 3),
                    "Human": round_num(duration["max"]["Human"], 3),
                },
            }
        elif finding["id"] == "homogeneity":
            card["chart"] = "source-cosine"
            homo = clip["homogeneity"]
            card["sourceMean"] = {
                key: round_num(value, 3) for key, value in clip["sourceMean"].items()
            }
            card["homogeneity"] = {
                "cliffsDelta": round_num(homo["cliffs_delta"], 3),
                "pValue": float(homo["p_value"]),
                "meanAIToAI": round_num(homo["mean_ai_to_ai"], 3),
                "meanHumanToHuman": round_num(homo["mean_human_to_human"], 3),
            }
            card["knnPurityAt10"] = purity10
        elif finding["id"] == "three-spaces":
            card["chart"] = "three-space-summary"
            card["summary"] = {
                "pixelKruskal": "0/17",
                "clipBeamsMargin": round_num(clip["beams"]["allMargin"], 3),
                "clipKeywordMargin": round_num(clip["keyword"]["allMargin"], 3),
                "clipKnnPurityAt10": purity10["all"],
                "pixelClipOverlapAt10": overlap["10"]["meanOverlap"],
                "bgeBeamsMargin": round_num(label["beamsAllMargin"], 3),
                "nExtraLabels": label["nExtra"],
            }
        cards.append(card)

    return {
        "schemaVersion": SCHEMA_VERSION,
        "analysisVersion": ANALYSIS_VERSION,
        "plot": {"package": PLOT_PACKAGE, "version": PLOT_VERSION},
        "nVideo": len(videos),
        "nAI": n_ai,
        "nHuman": n_human,
        "sourceManifests": {
            "embeddingPatterns": PATTERNS_PATH.as_posix(),
            "imageplotFeatures": IMAGEPLOT_PATH.as_posix(),
        },
        "cards": cards,
        "points": points,
    }


def update_index_manifest(root: Path, sidecar_bytes: bytes) -> None:
    manifest_path = root / MANIFEST_PATH
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    artifacts = manifest.setdefault("artifacts", {})
    artifacts["pixelAnalysis"] = {
        "path": "assets/data/pixel-analysis.v1.json",
        "sha256": sha256_bytes(sidecar_bytes),
    }
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def run(root: Path = ROOT) -> Path:
    artifact = build_artifact(root)
    payload = json.dumps(artifact, ensure_ascii=False, indent=2) + "\n"
    sidecar_bytes = payload.encode("utf-8")
    out = root / PUBLIC_PATH
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(sidecar_bytes)
    update_index_manifest(root, sidecar_bytes)
    return out


if __name__ == "__main__":
    path = run()
    print(f"Wrote {path}")
