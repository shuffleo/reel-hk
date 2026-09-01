import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from scripts.media_pipeline import (
    BEAMS_BY_LABEL,
    CONVERSION_SETTINGS,
    FIRST_FRAME_SETTINGS,
    _request,
    _smoke_ssl_context,
    build_ai_migration,
    build_participant_migration,
    classify_tag,
    conversion_manifest_entry,
    extract_first_frame,
    first_frame_command,
    first_frame_manifest_entry,
    first_frame_output_path,
    parse_participant_filename,
    publish_first_frame,
    public_smoke_paths,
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

    def test_smoke_requests_use_the_configured_tls_context(self):
        response = MagicMock(status=200)
        response.headers = MagicMock()
        context_manager = MagicMock()
        context_manager.__enter__.return_value = response
        tls_context = object()
        with (
            patch("scripts.media_pipeline._smoke_ssl_context", return_value=tls_context),
            patch(
                "scripts.media_pipeline.urllib.request.urlopen",
                return_value=context_manager,
            ) as urlopen,
        ):
            _request("https://example.test/asset")

        self.assertIs(urlopen.call_args.kwargs["context"], tls_context)


class ConversionManifestTests(unittest.TestCase):
    def test_conversion_manifest_records_reproducible_inputs_and_probe(self):
        record = {
            "id": "gai0001",
            "localSource": "media/genai/recraft-kling/source/gai0001.mp4",
            "localWebm": "media/genai/recraft-kling/webm/gai0001abcd1234.webm",
            "original": {"sha256": "a" * 64},
        }
        probe = {"format": {"duration": "1.25"}, "streams": []}

        result = conversion_manifest_entry(record, "existing", "a" * 64, probe)

        self.assertEqual(result["sourceHash"], "a" * 64)
        self.assertEqual(result["sourcePath"], record["localSource"])
        self.assertEqual(result["outputPath"], record["localWebm"])
        self.assertEqual(result["duration"], 1.25)
        self.assertEqual(result["settings"], CONVERSION_SETTINGS)
        self.assertEqual(result["probe"], probe)


class FirstFrameTests(unittest.TestCase):
    record = {
        "id": "pev0001",
        "participantSlug": "eva",
        "localSource": "media/participant-videos/eva/source/pev0001.mp4",
        "original": {"sha256": "a" * 64},
    }

    def test_first_frame_path_uses_participant_slug_and_immutable_id(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = first_frame_output_path(Path(tmp), self.record)

        self.assertEqual(
            output.as_posix(),
            f"{tmp}/media/participant-videos/eva/first-frame/pev0001.jpg",
        )

    def test_first_frame_command_selects_first_video_frame_and_thumbnail_profile(self):
        command = first_frame_command(Path("source.mov"), Path("frame.jpg"))

        self.assertEqual(command[:2], ["ffmpeg", "-hide_banner"])
        self.assertIn("-map", command)
        self.assertEqual(command[command.index("-map") + 1], "0:v:0")
        self.assertEqual(command[command.index("-frames:v") + 1], "1")
        self.assertIn(FIRST_FRAME_SETTINGS["filter"], command)
        self.assertNotIn("pad=", FIRST_FRAME_SETTINGS["filter"])
        self.assertNotIn("pad=256:455", FIRST_FRAME_SETTINGS["filter"])
        self.assertIn(
            "force_original_aspect_ratio=decrease",
            FIRST_FRAME_SETTINGS["filter"],
        )
        self.assertEqual(command[-1], "frame.jpg")

    def test_extract_first_frame_fails_before_running_ffmpeg_for_missing_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "missing.mov"
            output = Path(tmp) / "frame.jpg"
            with patch("scripts.media_pipeline.subprocess.run") as run:
                with self.assertRaises(FileNotFoundError):
                    extract_first_frame(source, output)
            run.assert_not_called()

    def test_extract_first_frame_replaces_output_atomically_and_returns_image_info(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "source.mov"
            output = Path(tmp) / "frame.jpg"
            source.write_bytes(b"source")

            def fake_ffmpeg(command, **_kwargs):
                Path(command[-1]).write_bytes(b"jpeg")

            with (
                patch("scripts.media_pipeline.subprocess.run", side_effect=fake_ffmpeg),
                patch(
                    "scripts.media_pipeline.validate_first_frame_image",
                    return_value={
                        "width": 256,
                        "height": 455,
                        "format": "JPEG",
                        "meanLuma": 12.5,
                        "contrastRange": 180,
                        "isLikelyBlank": False,
                    },
                ),
            ):
                info = extract_first_frame(source, output)

            self.assertEqual(info["width"], 256)
            self.assertTrue(output.exists())
            self.assertEqual(output.read_bytes(), b"jpeg")
            self.assertFalse(list(Path(tmp).glob("*.partial.jpg")))

    def test_first_frame_manifest_preserves_source_and_public_paths(self):
        entry = first_frame_manifest_entry(
            self.record,
            status="generated",
            source_hash="a" * 64,
            output_path="media/participant-videos/eva/first-frame/pev0001.jpg",
            public_path="site/assets/images/thumbnails/participants/pev0001.jpg",
            image_info={"width": 256, "height": 455, "format": "JPEG"},
            image_hash="b" * 64,
        )

        self.assertEqual(entry["assetId"], "pev0001")
        self.assertEqual(entry["frameIndex"], 0)
        self.assertEqual(entry["timestampSeconds"], 0)
        self.assertEqual(entry["sourceHash"], "a" * 64)
        self.assertEqual(entry["imageHash"], "b" * 64)
        self.assertEqual(entry["publicThumbnailPath"], "site/assets/images/thumbnails/participants/pev0001.jpg")

    def test_publish_first_frame_copies_to_tracked_pages_path(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "frame.jpg"
            public = Path(tmp) / "site/assets/images/thumbnails/participants/pev0001.jpg"
            source.write_bytes(b"jpeg")

            publish_first_frame(source, public)

            self.assertEqual(public.read_bytes(), b"jpeg")


class PublicSmokePathTests(unittest.TestCase):
    def test_smoke_paths_follow_the_runtime_index_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data_dir = root / "site/assets/data"
            data_dir.mkdir(parents=True)
            (data_dir / "index-manifest.json").write_text(
                json.dumps(
                    {
                        "videoIndex": "video-index.v2.json",
                        "labelIndex": "label-index.v1.json",
                    }
                ),
                encoding="utf-8",
            )
            (data_dir / "video-index.v2.json").write_text(
                json.dumps(
                    [
                        {
                            "id": "pev0001",
                            "thumbnail": "assets/images/thumbnails/participants/pev0001.jpg",
                            "r2Key": "participants/eva/pev0001abcd1234.webm",
                        }
                    ]
                ),
                encoding="utf-8",
            )
            (data_dir / "label-index.v1.json").write_text("[]", encoding="utf-8")

            site_paths, r2_records = public_smoke_paths(root)

        self.assertIn("/assets/data/index-manifest.json", site_paths)
        self.assertIn("/assets/data/video-index.v2.json", site_paths)
        self.assertIn("/assets/data/label-index.v1.json", site_paths)
        self.assertIn("/assets/js/main.js", site_paths)
        self.assertIn("/assets/css/styles.css", site_paths)
        self.assertIn(
            "/assets/images/thumbnails/participants/pev0001.jpg",
            site_paths,
        )
        self.assertEqual([record["id"] for record in r2_records], ["pev0001"])


if __name__ == "__main__":
    unittest.main()
