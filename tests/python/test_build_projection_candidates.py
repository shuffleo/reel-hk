import json
import tempfile
import unittest
from pathlib import Path

from scripts.build_projection_candidates import (
    build_projection_artifact,
    default_candidate_settings,
)


class ProjectionCandidateTests(unittest.TestCase):
    def test_pca_projection_has_a_complete_two_dimension_join(self):
        rows = [
            {"id": "a0001", "embedding": [1.0, 0.0, 0.0]},
            {"id": "a0002", "embedding": [0.0, 1.0, 0.0]},
            {"id": "a0003", "embedding": [0.0, 0.0, 1.0]},
            {"id": "a0004", "embedding": [1.0, 1.0, 0.0]},
        ]
        manifest = {
            "schemaVersion": 1,
            "vectorSpaceVersion": "test-v1",
            "embeddingDimensions": 3,
            "records": rows,
        }

        with tempfile.TemporaryDirectory() as tmp:
            source_path = Path(tmp) / "embeddings.json"
            source_path.write_text(json.dumps(manifest), encoding="utf-8")
            artifact = build_projection_artifact(
                space="video",
                source_manifest_path=source_path,
                source_manifest=manifest,
                method="PCA",
            )

        self.assertEqual(artifact["projectionVersion"], "projection-2d-v1")
        self.assertEqual(artifact["vectorSpaceVersion"], "test-v1")
        self.assertEqual(artifact["assetCount"], 4)
        self.assertEqual(
            [item["id"] for item in artifact["coordinates"]],
            ["a0001", "a0002", "a0003", "a0004"],
        )
        self.assertTrue(
            all(len(item["coordinates"]) == 2 for item in artifact["coordinates"])
        )
        self.assertEqual(len(artifact["sourceManifestSha256"]), 64)

    def test_projection_rejects_duplicate_ids_and_unknown_methods(self):
        duplicate_manifest = {
            "vectorSpaceVersion": "test-v1",
            "embeddingDimensions": 2,
            "records": [
                {"id": "a0001", "embedding": [1.0, 0.0]},
                {"id": "a0001", "embedding": [0.0, 1.0]},
                {"id": "a0002", "embedding": [1.0, 1.0]},
            ],
        }
        with tempfile.TemporaryDirectory() as tmp:
            source_path = Path(tmp) / "embeddings.json"
            source_path.write_text(json.dumps(duplicate_manifest), encoding="utf-8")
            with self.assertRaises(ValueError, msg="duplicate IDs"):
                build_projection_artifact(
                    space="label",
                    source_manifest_path=source_path,
                    source_manifest=duplicate_manifest,
                    method="PCA",
                )

        with self.assertRaises(ValueError, msg="unsupported method"):
            build_projection_artifact(
                space="label",
                source_manifest_path=Path("embeddings.json"),
                source_manifest={
                    "records": [
                        {"id": "a0001", "embedding": [1.0, 0.0]},
                        {"id": "a0002", "embedding": [0.0, 1.0]},
                        {"id": "a0003", "embedding": [1.0, 1.0]},
                    ]
                },
                method="unknown",
            )

    def test_default_tuning_is_separate_for_video_and_label(self):
        self.assertEqual(default_candidate_settings("video", "t-SNE")["perplexity"], 30)
        self.assertEqual(default_candidate_settings("label", "t-SNE")["perplexity"], 15)
        self.assertEqual(default_candidate_settings("label", "UMAP")["nNeighbors"], 15)


if __name__ == "__main__":
    unittest.main()
