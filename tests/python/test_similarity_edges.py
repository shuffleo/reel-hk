import unittest

from scripts.similarity_edges import build_similarity_edge_artifact


class SimilarityEdgeTests(unittest.TestCase):
    def test_builds_space_specific_canonical_cosine_edges(self):
        artifact = build_similarity_edge_artifact(
            space="video",
            vector_space_version="video-v2",
            source_manifest_sha256="a" * 64,
            records=[
                {"id": "vid-a", "embedding": [1.0, 0.0]},
                {"id": "vid-b", "embedding": [1.0, 0.0]},
                {"id": "vid-c", "embedding": [0.0, 1.0]},
            ],
        )

        self.assertEqual(artifact["space"], "video")
        self.assertEqual(artifact["vectorSpaceVersion"], "video-v2")
        self.assertEqual(artifact["edgeCount"], 3)
        self.assertEqual(
            artifact["edges"][0],
            {
                "sourceId": "vid-a",
                "targetId": "vid-b",
                "similarity": 1.0,
            },
        )
        self.assertTrue(
            all(
                edge["sourceId"] < edge["targetId"]
                for edge in artifact["edges"]
            )
        )

