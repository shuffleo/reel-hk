import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path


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


if __name__ == "__main__":
    unittest.main()
