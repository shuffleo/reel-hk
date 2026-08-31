#!/usr/bin/env python3
"""Tests for offline Pixel projection builder."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from build_pixel_projection import CURATED_AXES, build_pixel_artifacts  # noqa: E402


@unittest.skipUnless(
    (ROOT / "data/analysis/imageplot-features.v1.csv").is_file(),
    "imageplot features required",
)
class PixelProjectionTests(unittest.TestCase):
    def test_committed_pixel_artifacts_match_video_ids(self) -> None:
        projection = json.loads(
            (ROOT / "site/assets/data/projections/video-pixel-2d-v1.json").read_text(
                encoding="utf-8"
            )
        )
        projection_3d = json.loads(
            (ROOT / "site/assets/data/projections/video-pixel-3d-v1.json").read_text(
                encoding="utf-8"
            )
        )
        edges = json.loads(
            (ROOT / "site/assets/data/video-pixel-similarity-edges.v1.json").read_text(
                encoding="utf-8"
            )
        )
        video_ids = {
            record["id"]
            for record in json.loads(
                (ROOT / "site/assets/data/video-index.v2.json").read_text(encoding="utf-8")
            )
        }
        self.assertEqual(projection["vectorSpaceVersion"], "video-pixel-v1")
        self.assertEqual(projection["space"], "video-pixel")
        self.assertEqual(projection["reducer"]["features"], CURATED_AXES)
        self.assertEqual(
            {item["id"] for item in projection["coordinates"]},
            video_ids,
        )
        self.assertEqual(projection_3d["projectionVersion"], "video-pixel-3d-v1")
        self.assertEqual(projection_3d["method"], "t-SNE")
        self.assertEqual(projection_3d["reducer"]["method"], "t-SNE")
        self.assertEqual(projection_3d["reducer"]["components"], 3)
        self.assertEqual(projection_3d["reducer"]["features"], CURATED_AXES)
        self.assertEqual(
            {item["id"] for item in projection_3d["coordinates"]},
            video_ids,
        )
        self.assertTrue(
            all(len(item["coordinates"]) == 3 for item in projection_3d["coordinates"])
        )
        radii = [
            (item["coordinates"][0] ** 2 + item["coordinates"][1] ** 2 + item["coordinates"][2] ** 2)
            ** 0.5
            for item in projection_3d["coordinates"]
        ]
        mean_radius = sum(radii) / len(radii)
        self.assertGreater(mean_radius, 20)
        video_coords = [
            record["coordinates"]
            for record in json.loads(
                (ROOT / "site/assets/data/video-index.v2.json").read_text(encoding="utf-8")
            )
            if isinstance(record.get("coordinates"), list) and len(record["coordinates"]) == 3
        ]
        video_radii = [
            (coords[0] ** 2 + coords[1] ** 2 + coords[2] ** 2) ** 0.5
            for coords in video_coords
        ]
        video_mean = sum(video_radii) / len(video_radii)
        self.assertGreater(mean_radius, video_mean * 0.05)
        self.assertLess(mean_radius, video_mean * 20)
        self.assertEqual(edges["space"], "video-pixel")
        self.assertGreater(edges["edgeCount"], 0)
        for edge in edges["edges"]:
            self.assertIn(edge["sourceId"], video_ids)
            self.assertIn(edge["targetId"], video_ids)

    def test_builder_is_deterministic(self) -> None:
        committed_2d = (
            ROOT / "site/assets/data/projections/video-pixel-2d-v1.json"
        ).read_bytes()
        committed_3d = (
            ROOT / "site/assets/data/projections/video-pixel-3d-v1.json"
        ).read_bytes()
        committed_edges = (
            ROOT / "site/assets/data/video-pixel-similarity-edges.v1.json"
        ).read_bytes()
        with tempfile.TemporaryDirectory() as tmp1, tempfile.TemporaryDirectory() as tmp2:
            first = build_pixel_artifacts(ROOT, output_root=Path(tmp1))
            second = build_pixel_artifacts(ROOT, output_root=Path(tmp2))
            self.assertEqual(
                first["projection"].read_bytes(),
                second["projection"].read_bytes(),
            )
            self.assertEqual(
                first["projection3d"].read_bytes(),
                second["projection3d"].read_bytes(),
            )
            self.assertEqual(first["edges"].read_bytes(), second["edges"].read_bytes())
        self.assertEqual(
            committed_2d,
            (ROOT / "site/assets/data/projections/video-pixel-2d-v1.json").read_bytes(),
        )
        self.assertEqual(
            committed_3d,
            (ROOT / "site/assets/data/projections/video-pixel-3d-v1.json").read_bytes(),
        )
        self.assertEqual(
            committed_edges,
            (ROOT / "site/assets/data/video-pixel-similarity-edges.v1.json").read_bytes(),
        )


if __name__ == "__main__":
    unittest.main()
