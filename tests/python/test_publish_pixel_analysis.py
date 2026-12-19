import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class PublishPixelAnalysisTests(unittest.TestCase):
    def test_committed_artifact_has_twelve_cards_and_id_joins(self):
        path = ROOT / "site/assets/data/pixel-analysis.v1.json"
        self.assertTrue(path.is_file(), "pixel-analysis.v1.json must be published")
        artifact = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(artifact["schemaVersion"], 1)
        self.assertEqual(artifact["analysisVersion"], "pixel-analysis-v1")
        self.assertEqual(artifact["nAI"], 140)
        self.assertEqual(artifact["nHuman"], 60)
        self.assertEqual(artifact["nVideo"], 200)
        self.assertEqual(artifact["plot"]["package"], "@observablehq/plot")
        self.assertEqual(artifact["plot"]["version"], "0.6.17")
        cards = artifact["cards"]
        self.assertEqual(len(cards), 12)
        self.assertEqual([card["order"] for card in cards], list(range(1, 13)))
        self.assertEqual(
            [card["id"] for card in cards],
            [
                "closed-deck",
                "saturated-output",
                "histogram-tails",
                "vertical-structure",
                "beams-not-a-look",
                "clip-space",
                "same-word",
                "pixel-vs-clip",
                "extra-vocabulary",
                "two-clocks",
                "homogeneity",
                "three-spaces",
            ],
        )
        for card in cards:
            self.assertTrue(card["title"])
            self.assertTrue(card["finding"])
            self.assertTrue(card["meaning"])
            self.assertTrue(card["titleZh"])
            self.assertTrue(card["findingZh"])
            self.assertTrue(card["meaningZh"])
        unused = cards[0]["unusedOfficialKeywords"]
        self.assertEqual(len(unused), 8)
        self.assertIn("祠堂", unused)
        points = artifact["points"]
        self.assertEqual(len(points), 200)
        video_ids = {
            record["id"]
            for record in json.loads(
                (ROOT / "site/assets/data/video-index.v2.json").read_text(encoding="utf-8")
            )
        }
        point_ids = {row["id"] for row in points}
        self.assertEqual(point_ids, video_ids)
        self.assertEqual(sum(1 for row in points if row["source"] == "AI"), 140)
        self.assertTrue(all("IP_SatMed" in row and "IP_PctVer" in row for row in points))
        self.assertEqual(cards[0]["sourceCounts"], {"AI": 140, "Human": 60})
        self.assertEqual(cards[4]["kruskalRejects"], "0/17")

    def test_index_manifest_hashes_pixel_analysis(self):
        import hashlib

        manifest = json.loads(
            (ROOT / "site/assets/data/index-manifest.json").read_text(encoding="utf-8")
        )
        spec = manifest["artifacts"]["pixelAnalysis"]
        self.assertEqual(spec["path"], "assets/data/pixel-analysis.v1.json")
        payload = (ROOT / "site/assets/data/pixel-analysis.v1.json").read_bytes()
        self.assertEqual(spec["sha256"], hashlib.sha256(payload).hexdigest())


if __name__ == "__main__":
    unittest.main()
