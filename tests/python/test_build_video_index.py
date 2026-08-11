import math
import unittest
from pathlib import Path

from scripts.build_video_index import (
    build_embedding_inputs,
    build_embedding_manifest,
    build_public_video_records,
    effective_public_tag,
    validate_embedding_rows,
)


TAXONOMY = {
    "M": {"nameZh": "記憶", "nameEn": "Memories"},
    "S": {"nameZh": "主觀體驗概念", "nameEn": "Subjective exp. & ideas"},
}


class VideoIndexBuilderTests(unittest.TestCase):
    ai = {
        "schemaVersion": 1,
        "id": "gai0002",
        "legacyId": 1,
        "title": "M唐樓",
        "category": "M 記憶",
        "categoryCode": "M",
        "label": "唐樓",
        "tags": ["唐樓"],
        "source": "AI",
        "generatorPipeline": "recraft-kling",
        "imageModel": "recraft",
        "videoModel": "kling",
        "thumbnail": "assets/images/thumbnails/gai0002.jpg",
        "r2Key": "ai/gai0002abcd1234.webm",
        "coordinates": [1, 2, 3],
        "localSource": "private.mp4",
        "localWebm": "private.webm",
        "original": {"sha256": "a" * 64},
    }
    participant = {
        "schemaVersion": 1,
        "id": "pev0001",
        "participant": "Eva Ng",
        "participantSlug": "eva",
        "sequence": 1,
        "tags": ["唐樓", "密集"],
        "tagMappings": [
            {
                "rawTag": "唐樓",
                "normalizedTag": "唐樓",
                "beamsCategory": "M",
                "beamsLabel": "唐樓",
                "confidence": 1.0,
                "reviewStatus": "approved",
            },
            {
                "rawTag": "密集",
                "normalizedTag": "密集",
                "beamsCategory": "S",
                "beamsLabel": None,
                "confidence": 1.0,
                "reviewStatus": "approved",
            },
        ],
        "localSource": "media/participant-videos/eva/source/pev0001.mp4",
        "localWebm": "media/participant-videos/eva/webm/pev0001abcd1234.webm",
        "r2Key": "participants/eva/pev0001abcd1234.webm",
        "original": {"sha256": "b" * 64},
    }


    conversion = [
        {
            "id": "gai0002",
            "sourceHash": "a" * 64,
            "duration": 10.0,
        },
        {
            "id": "pev0001",
            "sourceHash": "b" * 64,
            "duration": 12.5,
        },
    ]


    def test_embedding_inputs_sort_by_immutable_id_and_use_public_images(self):
        inputs = build_embedding_inputs(
            Path("/repo"),
            [self.ai],
            [self.participant],
        )

        self.assertEqual([item["id"] for item in inputs], ["gai0002", "pev0001"])
        self.assertEqual(
            inputs[0]["imagePath"],
            "/repo/site/assets/images/thumbnails/gai0002.jpg",
        )
        self.assertEqual(
            inputs[1]["imagePath"],
            "/repo/site/assets/images/thumbnails/participants/pev0001.jpg",
        )

    def test_public_participant_record_publishes_non_remapped_tags_without_private_paths(self):
        records = build_public_video_records(
            [self.ai],
            [self.participant],
            {"gai0002": [10, 20, 30], "pev0001": [40, 50, 60]},
            TAXONOMY,
            conversion_records=self.conversion,
        )
        participant = next(record for record in records if record["id"] == "pev0001")

        self.assertEqual(participant["source"], "Human")
        self.assertEqual(participant["title"], "Human pev0001")
        self.assertEqual(participant["labels"], ["唐樓", "密集"])
        self.assertEqual(participant["categoryCodes"], ["M", "S"])
        self.assertEqual(participant["categories"], ["M 記憶", "S 主觀體驗概念"])
        self.assertEqual(participant["coordinates"], [40, 50, 60])
        self.assertEqual(participant["durationSeconds"], 12.5)
        self.assertNotIn("imageModel", participant)
        self.assertNotIn("pipelineSlug", participant)
        ai = next(record for record in records if record["id"] == "gai0002")
        self.assertEqual(ai["pipelineSlug"], "recraft-kling")
        self.assertEqual(ai["pipelineLabel"], "Recraft → Kling")
        self.assertEqual(ai["durationSeconds"], 10.0)
        self.assertNotIn("localSource", participant)
        self.assertNotIn("localWebm", participant)
        self.assertNotIn("original", participant)
        self.assertNotIn("participant", participant)

    def test_public_participant_record_uses_curator_remapped_tags(self):
        remapped = {
            **self.participant,
            "tagMappings": [
                {
                    **self.participant["tagMappings"][0],
                    "rawTag": "百老匯電影中心",
                    "normalizedTag": "百老匯電影中心",
                    "beamsLabel": "娛樂",
                    "beamsCategory": "A",
                },
                self.participant["tagMappings"][1],
            ],
        }

        records = build_public_video_records(
            [self.ai],
            [remapped],
            {"gai0002": [10, 20, 30], "pev0001": [40, 50, 60]},
            {**TAXONOMY, "A": {"nameZh": "藝術和創造", "nameEn": "Arts"}},
            conversion_records=self.conversion,
        )
        participant = next(record for record in records if record["id"] == "pev0001")

        self.assertEqual(participant["labels"], ["娛樂", "密集"])
        self.assertEqual(participant["tags"], ["娛樂", "密集"])
        self.assertEqual(effective_public_tag(remapped["tagMappings"][0]), "娛樂")

    def test_public_index_fails_if_a_coordinate_join_is_missing(self):
        with self.assertRaises(ValueError, msg="missing coordinate"):
            build_public_video_records(
                [self.ai],
                [self.participant],
                {"gai0002": [10, 20, 30]},
                TAXONOMY,
                conversion_records=self.conversion,
            )

    def test_embedding_rows_require_exact_ids_finite_values_and_nonzero_vectors(self):
        valid = [
            {"id": "gai0002", "embedding": [0.5, 0.5]},
            {"id": "pev0001", "embedding": [0.25, 0.75]},
        ]
        self.assertEqual(
            validate_embedding_rows(valid, {"gai0002", "pev0001"}, 2),
            [],
        )
        errors = validate_embedding_rows(
            [
                {"id": "gai0002", "embedding": [0.0, 0.0]},
                {"id": "gai0002", "embedding": [math.nan, 1.0]},
            ],
            {"gai0002", "pev0001"},
            2,
        )
        self.assertTrue(any("duplicate" in error for error in errors))
        self.assertTrue(any("zero" in error for error in errors))
        self.assertTrue(any("finite" in error for error in errors))
        self.assertTrue(any("missing" in error for error in errors))

    def test_embedding_manifest_keeps_vectors_and_run_metadata(self):
        manifest = build_embedding_manifest(
            [
                {"id": "gai0002", "source": "AI"},
                {"id": "pev0001", "source": "Human"},
            ],
            [
                {"id": "gai0002", "embedding": [0.5, 0.5]},
                {"id": "pev0001", "embedding": [0.25, 0.75]},
            ],
            {
                "model": "ViT-L/14",
                "modelRevision": "test-revision",
                "embeddingDimensions": 2,
            },
            {"method": "t-SNE", "components": 3, "randomState": 42},
        )

        self.assertEqual(manifest["assetCount"], 2)
        self.assertEqual(manifest["embeddingDimensions"], 2)
        self.assertEqual(manifest["model"]["modelRevision"], "test-revision")
        self.assertEqual(manifest["records"][1]["embedding"], [0.25, 0.75])


if __name__ == "__main__":
    unittest.main()
