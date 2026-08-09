import tempfile
import unittest
from pathlib import Path

from scripts.benchmark_video_encoders import (
    SOURCE_PATH,
    build_video_encoder_benchmark,
    write_json,
)


class VideoEncoderBenchmarkTests(unittest.TestCase):
    def test_benchmark_keeps_candidates_review_only_and_pins_input_lineage(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / SOURCE_PATH
            source.parent.mkdir(parents=True)
            write_json(
                source,
                {
                    "vectorSpaceVersion": "video-v2",
                    "assetCount": 2,
                    "model": {"name": "ViT-L/14"},
                    "records": [
                        {"id": "a0001", "framePolicy": "one"},
                        {"id": "a0002", "framePolicy": "one"},
                    ],
                },
            )

            report = build_video_encoder_benchmark(root)

        self.assertEqual(report["sourceVectorSpaceVersion"], "video-v2")
        self.assertEqual(len(report["sourceManifestSha256"]), 64)
        self.assertEqual(report["baseline"]["status"], "active-baseline")
        self.assertIsNone(report["selection"])
        self.assertEqual(report["selectionStatus"], "pending-user-review")
        self.assertTrue(
            all(
                not candidate["selectionEligible"]
                for candidate in report["encoderCandidates"]
            )
        )
        self.assertEqual(
            report["frameAggregationCandidates"][0]["status"],
            "baseline",
        )


if __name__ == "__main__":
    unittest.main()
