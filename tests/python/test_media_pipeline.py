import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from scripts.media_pipeline import (
    BEAMS_BY_LABEL,
    _request,
    build_ai_migration,
    build_participant_migration,
    classify_tag,
    parse_participant_filename,
    validate_manifest,
)


class ParticipantParserTests(unittest.TestCase):
    def test_hy_parser(self):
        parsed = parse_participant_filename(
            "HY",
            "M 最油麻地嘅 地標 1 #基道小學 #百老匯電影中心.mp4",
        )
        self.assertEqual(parsed["sequence"], 1)
        self.assertEqual(parsed["categoryHint"], "M")
        self.assertEqual(parsed["tags"], ["地標", "基道小學", "百老匯電影中心"])

    def test_eva_parser_normalizes_hashtag_boundary_spacing(self):
        parsed = parse_participant_filename(
            "Eva Ng",
            "#鐵皮 #生鏽 #街道 #密集 # 堆疊 3.mp4",
        )
        self.assertEqual(parsed["sequence"], 3)
        self.assertEqual(parsed["tags"], ["鐵皮", "生鏽", "街道", "密集", "堆疊"])

    def test_joseph_parser_removes_repeated_prefix(self):
        parsed = parse_participant_filename(
            "Joseph Lin",
            "#最油麻地嘅道路 #最油麻地嘅交通 #最油麻地嘅黃昏.mov",
        )
        self.assertEqual(parsed["tags"], ["道路", "交通", "黃昏"])

    def test_leo_parser_keeps_multiple_official_labels(self):
        parsed = parse_participant_filename(
            "Leo",
            "雕塑 檔口 老字號 落場時間.mov",
        )
        self.assertEqual(parsed["tags"], ["雕塑", "檔口", "老字號", "落場時間"])
        self.assertTrue(all(tag in BEAMS_BY_LABEL for tag in parsed["tags"]))


class TaxonomyTests(unittest.TestCase):
    def test_exact_label_is_approved(self):
        mapping = classify_tag("公園")
        self.assertEqual(mapping["beamsCategory"], "E")
        self.assertEqual(mapping["beamsLabel"], "公園")
        self.assertEqual(mapping["reviewStatus"], "approved")

    def test_noncanonical_label_preserves_original_and_requests_review(self):
        mapping = classify_tag("果欄")
        self.assertEqual(mapping["rawTag"], "果欄")
        self.assertEqual(mapping["beamsCategory"], "E")
        self.assertEqual(mapping["beamsLabel"], "檔口")
        self.assertEqual(mapping["reviewStatus"], "review")


class MigrationTests(unittest.TestCase):
    def test_ai_migration_preserves_legacy_id_and_coordinates(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "public/video/A 藝術和創造/雕塑/AI/A雕塑.mp4"
            source.parent.mkdir(parents=True)
            source.write_bytes(b"fixture")
            records = [{
                "id": 7,
                "title": "A雕塑",
                "category": "A 藝術和創造",
                "label": "雕塑",
                "source": "AI",
                "path": "video/A 藝術和創造/雕塑/AI/A雕塑.mp4",
                "thumbnail": "thumbnails/a.jpg",
                "coordinates": [1.0, 2.0, 3.0],
            }]
            migration, assets = build_ai_migration(root, records)
            self.assertEqual(assets[0]["legacyId"], 7)
            self.assertEqual(assets[0]["coordinates"], [1.0, 2.0, 3.0])
            self.assertEqual(migration[0]["assetId"], "gai0001")

    def test_manifest_rejects_duplicate_ids(self):
        errors = validate_manifest([
            {"id": "gai0001", "sourceHash": "a" * 64},
            {"id": "gai0001", "sourceHash": "b" * 64},
        ])
        self.assertTrue(any("duplicate id" in error for error in errors))

    def test_participant_ids_are_deterministic(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source_dir = root / "Participant videos/Leo"
            source_dir.mkdir(parents=True)
            (source_dir / "信仰 同鄉.MOV").write_bytes(b"one")
            (source_dir / "壁畫 書法.mov").write_bytes(b"two")
            first = build_participant_migration(root)
            second = build_participant_migration(root)
            self.assertEqual(
                [item["assetId"] for item in first],
                [item["assetId"] for item in second],
            )


class SmokeRequestTests(unittest.TestCase):
    def test_smoke_requests_identify_their_user_agent(self):
        response = MagicMock(status=200)
        response.headers = MagicMock()
        context = MagicMock()
        context.__enter__.return_value = response
        with patch("scripts.media_pipeline.urllib.request.urlopen", return_value=context) as urlopen:
            _request("https://example.test/asset")

        request = urlopen.call_args.args[0]
        self.assertEqual(request.get_header("User-agent"), "reel-yau-ma-tei-smoke/1.0")


if __name__ == "__main__":
    unittest.main()
