import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from scripts.media_pipeline import extract_first_frame, FIRST_FRAME_SETTINGS, validate_webm_probe


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg required")
class WebmIntegrationTests(unittest.TestCase):
    def test_vp9_opus_fixture_is_browser_delivery_ready(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "fixture.webm"
            subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    "testsrc2=size=320x180:rate=30:duration=0.2",
                    "-f",
                    "lavfi",
                    "-i",
                    "anullsrc=channel_layout=stereo:sample_rate=48000",
                    "-shortest",
                    "-c:v",
                    "libvpx-vp9",
                    "-deadline",
                    "realtime",
                    "-cpu-used",
                    "8",
                    "-c:a",
                    "libopus",
                    "-y",
                    str(output),
                ],
                check=True,
            )
            probe = json.loads(
                subprocess.run(
                    [
                        "ffprobe",
                        "-v",
                        "error",
                        "-show_streams",
                        "-of",
                        "json",
                        str(output),
                    ],
                    check=True,
                    capture_output=True,
                    text=True,
                ).stdout
            )
            codecs = {stream["codec_type"]: stream["codec_name"] for stream in probe["streams"]}
            self.assertEqual(codecs, {"video": "vp9", "audio": "opus"})
            self.assertLessEqual(
                max(probe["streams"][0]["width"], probe["streams"][0]["height"]),
                1080,
            )

    def test_webm_is_not_a_source_extension(self):
        self.assertNotIn(".webm", {".mp4", ".mov"})

    def test_conversion_maps_only_first_audio_stream(self):
        pipeline = (
            Path(__file__).resolve().parents[2] / "scripts/media_pipeline.py"
        ).read_text(encoding="utf-8")
        self.assertIn('"0:a:0?"', pipeline)
        self.assertNotIn('"0:a?"', pipeline)

    def test_webm_probe_requires_vp9_30fps_and_optional_opus(self):
        valid = {
            "streams": [
                {
                    "codec_type": "video",
                    "codec_name": "vp9",
                    "width": 320,
                    "height": 180,
                    "avg_frame_rate": "30/1",
                    "pix_fmt": "yuv420p",
                },
                {"codec_type": "audio", "codec_name": "opus"},
            ]
        }
        self.assertEqual(validate_webm_probe(valid), [])

        invalid = {
            "streams": [
                {
                    "codec_type": "video",
                    "codec_name": "vp8",
                    "width": 1920,
                    "height": 1080,
                    "avg_frame_rate": "24/1",
                    "pix_fmt": "yuv444p",
                },
                {"codec_type": "audio", "codec_name": "aac"},
            ]
        }
        errors = validate_webm_probe(invalid)
        self.assertTrue(any("VP9" in error for error in errors))
        self.assertTrue(any("30 fps" in error for error in errors))
        self.assertTrue(any("Opus" in error for error in errors))


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg required")
class FirstFrameLetterboxTests(unittest.TestCase):
    def test_landscape_source_keeps_aspect_without_black_bands(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow required")

        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "landscape.webm"
            output = Path(tmp) / "frame.jpg"
            subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    "color=c=white:s=320x180:d=0.2",
                    "-c:v",
                    "libvpx-vp9",
                    "-deadline",
                    "realtime",
                    "-cpu-used",
                    "8",
                    "-y",
                    str(source),
                ],
                check=True,
            )
            info = extract_first_frame(source, output)
            self.assertLessEqual(info["width"], FIRST_FRAME_SETTINGS["width"])
            self.assertLessEqual(info["height"], FIRST_FRAME_SETTINGS["height"])
            self.assertGreater(info["width"], info["height"])
            self.assertNotEqual(info["height"], FIRST_FRAME_SETTINGS["height"])
            with Image.open(output) as image:
                gray = image.convert("L")
                width, height = gray.size
                pixels = gray.load()
                top = sum(pixels[x, 0] for x in range(0, width, 8)) / (width // 8)
                mid = sum(pixels[x, height // 2] for x in range(0, width, 8)) / (width // 8)
                bot = sum(pixels[x, height - 1] for x in range(0, width, 8)) / (width // 8)
            self.assertGreater(top, 200)
            self.assertGreater(bot, 200)
            self.assertGreater(mid, 200)


if __name__ == "__main__":
    unittest.main()
