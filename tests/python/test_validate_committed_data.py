import hashlib
import tempfile
import unittest
from pathlib import Path

from scripts.validate_committed_data import (
    validate_conversion_manifest,
    validate_first_frame_manifest,
    validate_label_records,
    validate_participant_records,
    validate_public_tag_projection,
    validate_public_video_records,
    validate_public_label_index,
    validate_label_embedding_manifest,
    validate_projection_artifact,
    validate_runtime_selection,
    validate_similarity_edge_artifact,
    validate_index_manifest,
    validate_video_embedding_manifest,
    validate_video_index,
    validate_video_vector_manifest,
)


class CommittedDataValidationTests(unittest.TestCase):
    def test_public_projection_must_use_reviewed_remapped_tags(self):
        participants = [
            {
                "id": "phy0008",
                "tagMappings": [
                    {
                        "rawTag": "百老匯電影中心",
                        "beamsLabel": "娛樂",
                    }
                ],
            }
        ]
        public_records = [
            {
                "id": "phy0008",
                "label": "百老匯電影中心",
                "labels": ["百老匯電影中心"],
                "tags": ["百老匯電影中心"],
            }
        ]

        errors = validate_public_tag_projection(public_records, participants)

        self.assertTrue(any("approved tag remaps" in error for error in errors))

    def test_participant_mapping_must_use_a_taxonomy_category(self):
        records = [
            {
                "id": "pev0001",
                "tags": ["街坊"],
                "tagMappings": [
                    {
                        "rawTag": "街坊",
                        "normalizedTag": "街坊",
                        "beamsCategory": "UNKNOWN",
                        "beamsLabel": None,
                        "confidence": 0.3,
                        "reviewStatus": "review",
                    }
                ],
            }
        ]

        errors = validate_participant_records(
            records,
            {"B": {"labels": ["同鄉"]}},
        )

        self.assertTrue(any("invalid BEAM(S) category" in error for error in errors))

    def test_conversion_manifest_must_match_asset_paths_and_hashes(self):
        records = [
            {
                "id": "gai0001",
                "localSource": "media/genai/recraft-kling/source/gai0001.mp4",
                "localWebm": "media/genai/recraft-kling/webm/gai0001abcd1234.webm",
                "original": {"sha256": "a" * 64},
            }
        ]
        conversion = [
            {
                "id": "gai0001",
                "sourceHash": "b" * 64,
                "sourcePath": "wrong.mp4",
                "outputPath": records[0]["localWebm"],
                "settings": {},
                "duration": 1.0,
                "probe": {},
            }
        ]

        errors = validate_conversion_manifest(records, conversion)

        self.assertTrue(any("source hash mismatch" in error for error in errors))
        self.assertTrue(any("source path mismatch" in error for error in errors))

    def test_public_participant_record_does_not_require_ai_only_fields(self):
        records = [
            {
                "schemaVersion": 2,
                "vectorSpaceVersion": "video-v2",
                "id": "pev0001",
                "title": "Human pev0001",
                "category": "M 記憶",
                "categoryCode": "M",
                "categories": ["M", "S"],
                "categoryCodes": ["M", "S"],
                "label": "唐樓",
                "labels": ["唐樓", "密集"],
                "source": "Human",
                "durationSeconds": 12.5,
                "coordinates": [1.0, 2.0, 3.0],
                "thumbnail": "assets/images/thumbnails/participants/pev0001.jpg",
                "r2Key": "participants/eva/pev000137cd18bc.webm",
            }
        ]

        self.assertEqual(validate_public_video_records(records), [])

    def test_public_video_records_reject_unsafe_thumbnail_and_nonfinite_coordinates(self):
        errors = validate_public_video_records(
            [
                {
                    "id": "pev0001",
                    "title": "Human pev0001",
                    "category": "M 記憶",
                    "categoryCode": "M",
                    "label": "唐樓",
                    "source": "Human",
                    "durationSeconds": 12.5,
                    "coordinates": [1.0, float("nan"), 3.0],
                    "thumbnail": "../private/pev0001.jpg",
                    "r2Key": "participants/eva/pev000137cd18bc.webm",
                }
            ]
        )

        self.assertTrue(any("thumbnail" in error for error in errors))
        self.assertTrue(any("coordinates" in error for error in errors))

    def test_label_records_resolve_matching_video_ids(self):
        errors = validate_label_records(
            [
                {
                    "schemaVersion": 1,
                    "vectorSpaceVersion": "label-v1",
                    "id": "labelmtanglou",
                    "text": "唐樓",
                    "categoryCode": "M",
                    "coordinates": [1.0, 2.0, 3.0],
                    "matchingVideoIds": ["pev0001"],
                    "matchingVideoCount": 1,
                    "provenance": ["taxonomy", "human"],
                }
            ],
            {"pev0001"},
        )

        self.assertEqual(errors, [])

    def test_label_records_reject_unknown_matching_video_ids(self):
        errors = validate_label_records(
            [
                {
                    "schemaVersion": 1,
                    "vectorSpaceVersion": "label-v1",
                    "id": "labelmtanglou",
                    "text": "唐樓",
                    "categoryCode": "M",
                    "coordinates": [1.0, 2.0, 3.0],
                    "matchingVideoIds": ["missing1"],
                    "matchingVideoCount": 1,
                    "provenance": ["taxonomy"],
                }
            ],
            {"pev0001"},
        )

        self.assertTrue(any("unknown matching video" in error for error in errors))

    def test_first_frame_manifest_matches_participant_and_public_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            public_path = root / "site/assets/images/thumbnails/participants/pev0001.jpg"
            public_path.parent.mkdir(parents=True)
            public_bytes = b"jpeg"
            public_path.write_bytes(public_bytes)
            image_hash = hashlib.sha256(public_bytes).hexdigest()
            participants = [
                {
                    "id": "pev0001",
                    "participantSlug": "eva",
                    "localSource": "media/participant-videos/eva/source/pev0001.mp4",
                    "original": {"sha256": "a" * 64},
                }
            ]
            manifest = {
                "schemaVersion": 1,
                "framePolicy": "first-decodable-video-frame",
                "records": [
                    {
                        "assetId": "pev0001",
                        "participantSlug": "eva",
                        "status": "generated",
                        "sourceHash": "a" * 64,
                        "sourcePath": participants[0]["localSource"],
                        "outputPath": "media/participant-videos/eva/first-frame/pev0001.jpg",
                        "publicThumbnailPath": "site/assets/images/thumbnails/participants/pev0001.jpg",
                        "frameIndex": 0,
                        "timestampSeconds": 0,
                        "width": 256,
                        "height": 455,
                        "format": "JPEG",
                        "imageHash": image_hash,
                    }
                ],
            }

            errors = validate_first_frame_manifest(manifest, participants, root)

        self.assertEqual(errors, [])

    def test_first_frame_manifest_rejects_stale_image_hash_after_thumb_change(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            public_path = root / "site/assets/images/thumbnails/participants/pev0001.jpg"
            public_path.parent.mkdir(parents=True)
            public_path.write_bytes(b"jpeg-v1")
            participants = [
                {
                    "id": "pev0001",
                    "participantSlug": "eva",
                    "localSource": "media/participant-videos/eva/source/pev0001.mp4",
                    "original": {"sha256": "a" * 64},
                }
            ]
            manifest = {
                "schemaVersion": 1,
                "framePolicy": "first-decodable-video-frame",
                "records": [
                    {
                        "assetId": "pev0001",
                        "participantSlug": "eva",
                        "status": "generated",
                        "sourceHash": "a" * 64,
                        "sourcePath": participants[0]["localSource"],
                        "outputPath": "media/participant-videos/eva/first-frame/pev0001.jpg",
                        "publicThumbnailPath": "site/assets/images/thumbnails/participants/pev0001.jpg",
                        "frameIndex": 0,
                        "timestampSeconds": 0,
                        "width": 256,
                        "height": 341,
                        "format": "JPEG",
                        "imageHash": hashlib.sha256(b"jpeg-v1").hexdigest(),
                    }
                ],
            }
            self.assertEqual(validate_first_frame_manifest(manifest, participants, root), [])
            public_path.write_bytes(b"jpeg-v2")
            errors = validate_first_frame_manifest(manifest, participants, root)
        self.assertTrue(any("image hash mismatch" in error for error in errors))

    def test_first_frame_manifest_rejects_source_hash_and_public_path_mismatch(self):
        participants = [
            {
                "id": "pev0001",
                "participantSlug": "eva",
                "localSource": "media/participant-videos/eva/source/pev0001.mp4",
                "original": {"sha256": "a" * 64},
            }
        ]
        manifest = {
            "records": [
                {
                    "assetId": "pev0001",
                    "participantSlug": "eva",
                    "sourceHash": "b" * 64,
                    "sourcePath": "wrong.mp4",
                    "outputPath": "media/participant-videos/eva/first-frame/wrong.jpg",
                    "publicThumbnailPath": "../private/wrong.jpg",
                    "frameIndex": 1,
                    "timestampSeconds": 1,
                    "width": 10,
                    "height": 10,
                    "format": "PNG",
                    "imageHash": "not-a-hash",
                }
            ]
        }

        errors = validate_first_frame_manifest(manifest, participants, Path("/tmp"))

        self.assertTrue(any("source hash mismatch" in error for error in errors))
        self.assertTrue(any("unsafe output path" in error for error in errors))
        self.assertTrue(any("unsafe public thumbnail path" in error for error in errors))
        self.assertTrue(any("frameIndex" in error for error in errors))

    def test_video_index_matches_expected_ids_and_source_counts(self):
        records = [
            {
                "schemaVersion": 2,
                "vectorSpaceVersion": "video-v2",
                "id": "gai0001",
                "title": "AI",
                "category": "A 藝術和創造",
                "label": "雕塑",
                "source": "AI",
                "legacyId": 0,
                "generatorPipeline": "recraft-kling",
                "imageModel": "recraft",
                "videoModel": "kling",
                "pipelineSlug": "recraft-kling",
                "pipelineLabel": "Recraft → Kling",
                "durationSeconds": 10.0,
                "coordinates": [1, 2, 3],
                "thumbnail": "assets/images/thumbnails/gai0001.jpg",
                "r2Key": "ai/gai0001abcd1234.webm",
            },
            {
                "schemaVersion": 2,
                "vectorSpaceVersion": "video-v2",
                "id": "pev0001",
                "title": "Human pev0001",
                "category": "M 記憶",
                "label": "唐樓",
                "source": "Human",
                "durationSeconds": 12.5,
                "coordinates": [4, 5, 6],
                "thumbnail": "assets/images/thumbnails/participants/pev0001.jpg",
                "r2Key": "participants/eva/pev0001abcd1234.webm",
            },
        ]

        errors = validate_video_index(
            records,
            {"gai0001", "pev0001"},
            {"AI": 1, "Human": 1},
        )

        self.assertEqual(errors, [])

    def test_video_vector_manifest_requires_complete_coordinate_join(self):
        errors = validate_video_vector_manifest(
            {
                "schemaVersion": 2,
                "vectorSpaceVersion": "video-v2",
                "assetCount": 2,
                "sourceCounts": {"AI": 1, "Human": 1},
                "coordinates": [
                    {"id": "gai0001", "coordinates": [1, 2, 3]},
                ],
            },
            {"gai0001", "pev0001"},
            {"AI": 1, "Human": 1},
        )

        self.assertTrue(any("missing coordinate" in error for error in errors))

    def test_video_embedding_manifest_rejects_nonfinite_vectors(self):
        errors = validate_video_embedding_manifest(
            {
                "schemaVersion": 1,
                "vectorSpaceVersion": "video-v2",
                "assetCount": 1,
                "embeddingDimensions": 2,
                "records": [
                    {"id": "gai0001", "embedding": [float("nan"), 1.0]},
                ],
            },
            {"gai0001"},
        )

        self.assertTrue(any("finite" in error for error in errors))

    def test_public_label_index_validates_matching_video_references(self):
        errors = validate_public_label_index(
            [
                {
                    "schemaVersion": 1,
                    "vectorSpaceVersion": "label-v1",
                    "id": "lblone",
                    "text": "唐樓",
                    "categoryCode": "M",
                    "coordinates": [1, 2, 3],
                    "matchingVideoIds": ["gai0001"],
                    "matchingVideoCount": 1,
                    "provenance": ["taxonomy"],
                }
            ],
            {"gai0001"},
        )

        self.assertEqual(errors, [])

    def test_label_embedding_manifest_rejects_unknown_label(self):
        errors = validate_label_embedding_manifest(
            {
                "schemaVersion": 1,
                "vectorSpaceVersion": "label-v1",
                "assetCount": 1,
                "embeddingDimensions": 2,
                "records": [
                    {"id": "lblone", "text": "唐樓", "embedding": [0.5, 0.5]},
                ],
            },
            {"lbltwo"},
        )

        self.assertTrue(any("unknown label embedding" in error for error in errors))

    def test_projection_artifact_requires_two_coordinates_and_fresh_lineage(self):
        artifact = {
            "schemaVersion": 1,
            "projectionVersion": "projection-2d-v1",
            "vectorSpaceVersion": "label-v1",
            "sourceManifestSha256": "a" * 64,
            "assetCount": 2,
            "coordinates": [
                {"id": "lbla", "coordinates": [1.0, 2.0]},
                {"id": "lblb", "coordinates": [3.0, 4.0]},
            ],
        }
        self.assertEqual(
            validate_projection_artifact(
                artifact,
                {"lbla", "lblb"},
                "label-v1",
                "a" * 64,
            ),
            [],
        )
        artifact_3d = {
            **artifact,
            "projectionVersion": "video-pixel-3d-v1",
            "space": "video-pixel",
            "vectorSpaceVersion": "video-pixel-v1",
            "coordinates": [
                {"id": "lbla", "coordinates": [1.0, 2.0, 3.0]},
                {"id": "lblb", "coordinates": [3.0, 4.0, 5.0]},
            ],
        }
        self.assertEqual(
            validate_projection_artifact(
                artifact_3d,
                {"lbla", "lblb"},
                "video-pixel-v1",
                "a" * 64,
                expected_projection_version="video-pixel-3d-v1",
                expected_space="video-pixel",
                expected_coordinate_dimensions=3,
            ),
            [],
        )
        stale = {**artifact, "sourceManifestSha256": "b" * 64}
        self.assertTrue(
            any(
                "source manifest hash mismatch" in error
                for error in validate_projection_artifact(
                    stale,
                    {"lbla", "lblb"},
                    "label-v1",
                    "a" * 64,
                )
            )
        )

    def test_similarity_edges_reject_self_reverse_duplicate_and_unknown_pairs(self):
        artifact = {
            "schemaVersion": 1,
            "edgeVersion": "label-cosine-edges-v1",
            "vectorSpaceVersion": "label-v1",
            "metric": "cosine",
            "sourceManifestSha256": "a" * 64,
            "edgeCount": 1,
            "edges": [
                {"sourceId": "lblb", "targetId": "lbla", "similarity": 0.8},
                {"sourceId": "lbla", "targetId": "lblx", "similarity": 0.7},
            ],
        }
        errors = validate_similarity_edge_artifact(
            artifact,
            {"lbla", "lblb"},
            "a" * 64,
        )
        self.assertTrue(any("canonical" in error for error in errors))
        self.assertTrue(any("known label" in error for error in errors))
        self.assertTrue(any("edge count" in error for error in errors))

    def test_runtime_selection_rejects_stale_or_incomplete_artifacts(self):
        source_hashes = {"video": "a" * 64, "label": "b" * 64}
        artifact_hashes = {
            "assets/data/projections/video-2d-v1.json": "c" * 64,
            "assets/data/projections/label-2d-v1.json": "d" * 64,
            "assets/data/label-similarity-edges.v1.json": "e" * 64,
            "assets/data/video-similarity-edges.v1.json": "f" * 64,
        }
        selection = {
            "schemaVersion": 1,
            "selectionVersion": "runtime-selection-v1",
            "status": "approved",
            "sourceManifests": source_hashes,
            "artifacts": {
                "video2d": {
                    "path": "assets/data/projections/video-2d-v1.json",
                    "sha256": artifact_hashes[
                        "assets/data/projections/video-2d-v1.json"
                    ],
                    "sourceManifestSha256": source_hashes["video"],
                },
                "label2d": {
                    "path": "assets/data/projections/label-2d-v1.json",
                    "sha256": artifact_hashes[
                        "assets/data/projections/label-2d-v1.json"
                    ],
                    "sourceManifestSha256": source_hashes["label"],
                },
                "labelEdges": {
                    "path": "assets/data/label-similarity-edges.v1.json",
                    "sha256": artifact_hashes[
                        "assets/data/label-similarity-edges.v1.json"
                    ],
                    "sourceManifestSha256": source_hashes["label"],
                },
                "videoEdges": {
                    "path": "assets/data/video-similarity-edges.v1.json",
                    "sha256": artifact_hashes[
                        "assets/data/video-similarity-edges.v1.json"
                    ],
                    "sourceManifestSha256": source_hashes["video"],
                },
            },
        }
        self.assertEqual(
            validate_runtime_selection(selection, source_hashes, artifact_hashes),
            [],
        )
        stale = {
            **selection,
            "artifacts": {
                **selection["artifacts"],
                "label2d": {
                    **selection["artifacts"]["label2d"],
                    "sha256": "f" * 64,
                },
            },
        }
        self.assertTrue(
            any(
                "label2d" in error
                for error in validate_runtime_selection(
                    stale,
                    source_hashes,
                    artifact_hashes,
                )
            )
        )

    def test_runtime_index_manifest_matches_public_artifact_hashes(self):
        import hashlib

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            video = root / "site/assets/data/video-index.v2.json"
            labels = root / "site/assets/data/label-index.v1.json"
            video.parent.mkdir(parents=True)
            video.write_text("video", encoding="utf-8")
            labels.write_text("labels", encoding="utf-8")

            def digest(path):
                return hashlib.sha256(path.read_bytes()).hexdigest()

            manifest = {
                "schemaVersion": 1,
                "videoIndex": "video-index.v2.json",
                "labelIndex": "label-index.v1.json",
                "videoVectorSpaceVersion": "video-v2",
                "labelVectorSpaceVersion": "label-v1",
                "selectedTextModel": "bge-m3",
                "artifacts": {
                    "video": {
                        "path": "assets/data/video-index.v2.json",
                        "sha256": digest(video),
                    },
                    "label": {
                        "path": "assets/data/label-index.v1.json",
                        "sha256": digest(labels),
                    },
                },
            }

            errors = validate_index_manifest(manifest, root)

        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
