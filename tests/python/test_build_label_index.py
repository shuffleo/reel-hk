import hashlib
import tempfile
import unittest
from pathlib import Path

from scripts.build_label_index import (
    PUBLIC_LABEL_PATH,
    RUNTIME_MANIFEST_PATH,
    TRANSLATIONS_PATH,
    build_label_records,
    build_label_embedding_manifest,
    build_label_similarity_edges,
    build_runtime_index_manifest,
    publish_label_translations,
    read_json,
    validate_text_embedding_rows,
    with_label_translations,
    write_json,
)


TAXONOMY = {
    "M": {"nameZh": "記憶", "nameEn": "Memories", "labels": ["唐樓", "地標"]},
    "A": {"nameZh": "藝術和創造", "nameEn": "Arts and Creation", "labels": ["雕塑"]},
}

PARTICIPANTS = [
    {
        "id": "pev0001",
        "tagMappings": [
            {
                "rawTag": "唐樓",
                "beamsCategory": "M",
                "beamsLabel": "唐樓",
                "reviewStatus": "approved",
            },
            {
                "rawTag": "密集",
                "beamsCategory": "M",
                "beamsLabel": None,
                "reviewStatus": "approved",
            },
        ],
    }
]

VIDEO_RECORDS = [
    {
        "id": "gai0001",
        "source": "AI",
        "label": "唐樓",
        "labels": ["唐樓"],
        "categoryCode": "M",
    },
    {
        "id": "pev0001",
        "source": "Human",
        "labels": ["唐樓", "密集"],
        "categoryCodes": ["M"],
    },
]


class LabelIndexBuilderTests(unittest.TestCase):
    def test_translations_require_full_coverage(self):
        labels = [{"id": "test", "text": "雕塑"}]
        for translations in ({}, {"雕塑": " "}, {"雕塑": "雕塑"}, {"雕塑": "Sculpture", "多": "Extra"}):
            with self.subTest(translations=translations), self.assertRaises(ValueError):
                with_label_translations(labels, translations)
        self.assertEqual(
            with_label_translations(labels, {"雕塑": "Sculpture"}),
            [{"id": "test", "text": "雕塑", "textEn": "Sculpture"}],
        )

    def test_publish_translations_only_preserves_other_runtime_metadata(self):
        import_hash = "existing-source-hash"
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            label = {"id": "test", "text": "雕塑", "coordinates": [0, 1, 2]}
            manifest = {
                "artifacts": {
                    "label": {"path": "assets/data/label-index.v1.json", "sha256": "old"},
                    "labelEdges": {"sourceManifestSha256": import_hash},
                },
                "sourceManifests": {"label": import_hash},
            }
            write_json(root / TRANSLATIONS_PATH, {"雕塑": "Sculpture"})
            write_json(root / PUBLIC_LABEL_PATH, [label])
            write_json(root / RUNTIME_MANIFEST_PATH, manifest)
            publish_label_translations(root)
            self.assertEqual(read_json(root / PUBLIC_LABEL_PATH), [{**label, "textEn": "Sculpture"}])
            actual = read_json(root / RUNTIME_MANIFEST_PATH)
            sha = actual["artifacts"]["label"].pop("sha256")
            self.assertEqual(sha, hashlib.sha256((root / PUBLIC_LABEL_PATH).read_bytes()).hexdigest())
            del manifest["artifacts"]["label"]["sha256"]
            self.assertEqual(actual, manifest)

    def test_label_records_merge_canonical_and_raw_duplicates(self):
        labels = build_label_records(TAXONOMY, PARTICIPANTS, VIDEO_RECORDS)
        by_text = {record["text"]: record for record in labels}

        self.assertEqual(by_text["唐樓"]["provenance"], ["taxonomy", "human"])
        self.assertEqual(
            by_text["唐樓"]["matchingVideoIds"],
            ["gai0001", "pev0001"],
        )
        self.assertEqual(by_text["密集"]["categoryCode"], "M")
        self.assertEqual(by_text["密集"]["provenance"], ["human"])

    def test_label_records_are_deterministic_and_keep_exact_text(self):
        first = build_label_records(TAXONOMY, PARTICIPANTS, VIDEO_RECORDS)
        second = build_label_records(TAXONOMY, PARTICIPANTS, VIDEO_RECORDS)

        self.assertEqual(first, second)
        self.assertEqual(
            [record["text"] for record in first],
            ["唐樓", "地標", "密集", "雕塑"],
        )
        self.assertTrue(all(record["id"].startswith("lbl") for record in first))

    def test_label_records_reject_conflicting_raw_tag_categories(self):
        conflicting = [
            {
                "id": "pev0002",
                "tagMappings": [
                    {
                        "rawTag": "密集",
                        "beamsCategory": "M",
                        "beamsLabel": None,
                        "reviewStatus": "approved",
                    },
                    {
                        "rawTag": "密集",
                        "beamsCategory": "A",
                        "beamsLabel": None,
                        "reviewStatus": "approved",
                    },
                ],
            }
        ]

        with self.assertRaises(ValueError, msg="conflicting category"):
            build_label_records(TAXONOMY, conflicting, [])

    def test_label_records_publish_reviewed_remap_instead_of_raw_tag(self):
        taxonomy = {
            **TAXONOMY,
            "A": {
                **TAXONOMY["A"],
                "labels": ["雕塑", "娛樂"],
            },
        }
        participants = [
            {
                "id": "phy0008",
                "tagMappings": [
                    {
                        "rawTag": "百老匯電影中心",
                        "beamsCategory": "A",
                        "beamsLabel": "娛樂",
                        "reviewStatus": "approved",
                    },
                ],
            },
        ]
        videos = [
            {
                "id": "phy0008",
                "source": "Human",
                "labels": ["娛樂"],
                "categoryCodes": ["A"],
            },
        ]

        labels = build_label_records(taxonomy, participants, videos)
        by_text = {record["text"]: record for record in labels}

        self.assertNotIn("百老匯電影中心", by_text)
        self.assertEqual(by_text["娛樂"]["matchingVideoIds"], ["phy0008"])
        self.assertEqual(by_text["娛樂"]["categoryCode"], "A")

    def test_text_embedding_rows_require_exact_labels_and_finite_vectors(self):
        valid = [
            {"text": "唐樓", "embedding": [0.5, 0.5]},
            {"text": "密集", "embedding": [0.25, 0.75]},
        ]
        self.assertEqual(
            validate_text_embedding_rows(valid, {"唐樓", "密集"}, 2),
            [],
        )
        errors = validate_text_embedding_rows(
            [
                {"text": "唐樓", "embedding": [float("nan"), 1.0]},
                {"text": "唐樓", "embedding": [0.0, 0.0]},
            ],
            {"唐樓", "密集"},
            2,
        )
        self.assertTrue(any("duplicate" in error for error in errors))
        self.assertTrue(any("finite" in error for error in errors))
        self.assertTrue(any("zero" in error for error in errors))
        self.assertTrue(any("missing" in error for error in errors))

    def test_label_embedding_manifest_preserves_selected_model_and_vectors(self):
        manifest = build_label_embedding_manifest(
            [
                {"id": "lblone", "text": "唐樓"},
                {"id": "lbltwo", "text": "密集"},
            ],
            [
                {"id": "lblone", "text": "唐樓", "embedding": [0.5, 0.5]},
                {"id": "lbltwo", "text": "密集", "embedding": [0.25, 0.75]},
            ],
            {
                "modelId": "BAAI/bge-m3",
                "embeddingDimensions": 2,
                "license": "mit",
            },
            {"sameCategoryMargin": 0.2},
        )

        self.assertEqual(manifest["assetCount"], 2)
        self.assertEqual(manifest["model"]["modelId"], "BAAI/bge-m3")
        self.assertEqual(manifest["records"][1]["text"], "密集")

    def test_label_similarity_edges_are_complete_canonical_and_deterministic(self):
        manifest = {
            "vectorSpaceVersion": "label-v1",
            "records": [
                {"id": "lblb", "text": "B", "embedding": [0.0, 1.0]},
                {"id": "lbla", "text": "A", "embedding": [1.0, 0.0]},
                {"id": "lblc", "text": "C", "embedding": [1.0, 1.0]},
            ],
        }

        artifact = build_label_similarity_edges(manifest, "a" * 64)

        self.assertEqual(artifact["edgeVersion"], "label-cosine-edges-v1")
        self.assertEqual(artifact["edgeCount"], 3)
        self.assertEqual(
            [(edge["sourceId"], edge["targetId"]) for edge in artifact["edges"]],
            [("lbla", "lblb"), ("lbla", "lblc"), ("lblb", "lblc")],
        )
        self.assertAlmostEqual(artifact["edges"][0]["similarity"], 0.0)
        self.assertAlmostEqual(artifact["edges"][1]["similarity"], 2**-0.5)

    def test_runtime_index_manifest_pins_public_artifact_hashes(self):
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            video = root / "site/assets/data/video-index.v2.json"
            labels = root / "site/assets/data/label-index.v1.json"
            video.parent.mkdir(parents=True)
            video.write_text("video", encoding="utf-8")
            labels.write_text("labels", encoding="utf-8")
            manifest = build_runtime_index_manifest(
                root,
                {"selectedModel": "bge-m3"},
            )

        self.assertEqual(manifest["videoIndex"], "video-index.v2.json")
        self.assertEqual(manifest["labelIndex"], "label-index.v1.json")
        self.assertEqual(manifest["selectedTextModel"], "bge-m3")
        self.assertEqual(len(manifest["artifacts"]["video"]["sha256"]), 64)


if __name__ == "__main__":
    unittest.main()
