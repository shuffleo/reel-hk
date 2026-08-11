"""Regression checks for the Participant -> Human vocabulary migration."""

from __future__ import annotations

import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class SourceVocabularyMigrationTests(unittest.TestCase):
    def test_public_video_source_enum_and_lineage(self) -> None:
        videos = json.loads(
            (ROOT / "site/assets/data/video-index.v2.json").read_text(encoding="utf-8")
        )
        ai = [record for record in videos if record["source"] == "AI"]
        human = [record for record in videos if record["source"] == "Human"]
        self.assertEqual(len(videos), 200)
        self.assertEqual(len(ai), 140)
        self.assertEqual(len(human), 60)
        self.assertFalse(any(record["source"] == "Participant" for record in videos))
        for record in human:
            self.assertIn("participantSlug", record)
            self.assertTrue(record["r2Key"].startswith("participants/"))
            self.assertTrue(
                record["thumbnail"].startswith(
                    "assets/images/thumbnails/participants/"
                )
            )

    def test_label_provenance_enum(self) -> None:
        labels = json.loads(
            (ROOT / "site/assets/data/label-index.v1.json").read_text(encoding="utf-8")
        )
        allowed = {"taxonomy", "human"}
        for record in labels:
            provenance = record["provenance"]
            self.assertTrue(provenance)
            self.assertTrue(set(provenance) <= allowed)
            self.assertNotIn("participant", provenance)

    def test_vector_manifest_source_counts(self) -> None:
        manifest = json.loads(
            (ROOT / "data/manifests/video-vector-space-v2.json").read_text(
                encoding="utf-8"
            )
        )
        self.assertEqual(
            manifest["sourceCounts"],
            {"AI": 140, "Human": 60},
        )


if __name__ == "__main__":
    unittest.main()
