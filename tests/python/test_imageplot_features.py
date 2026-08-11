#!/usr/bin/env python3
"""Fixture and lineage tests for the ImagePlot still-frame extractor."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from imageplot_features import (  # noqa: E402
    FEATURE_COUNT,
    IP_NAMES,
    extract_all_features,
    extract_ip_features,
    resize_imageplot,
    round4,
    run_extraction,
    thumbnail_inputs_from_video_index,
    validate_public_sidecar,
)


def _solid(color: tuple[int, int, int], size: tuple[int, int]) -> np.ndarray:
    width, height = size
    arr = np.zeros((height, width, 3), dtype=np.uint8)
    arr[:, :] = color
    return arr


def _write_png(path: Path, rgb: np.ndarray) -> None:
    Image.fromarray(rgb, mode="RGB").save(path)


class ImagePlotFeatureTests(unittest.TestCase):
    def test_feature_count_and_names(self) -> None:
        self.assertEqual(len(IP_NAMES), FEATURE_COUNT)
        self.assertEqual(IP_NAMES[4], "IP_HueMean")
        self.assertEqual(IP_NAMES[-3:], ["IP_RMean", "IP_GMean", "IP_BMean"])

    def test_solid_red_exact_values(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "red.png"
            _write_png(path, _solid((255, 0, 0), (64, 64)))
            features = extract_ip_features(path, round_values=False)
        self.assertEqual(len(features), FEATURE_COUNT)
        self.assertEqual(features["IP_BrtMed"], 0.5)
        self.assertEqual(features["IP_SatMed"], 1.0)
        self.assertEqual(features["IP_HueMean"], 0.0)
        self.assertEqual(features["IP_BrtStd"], 0.0)
        self.assertEqual(features["IP_SatStd"], 0.0)
        self.assertEqual(features["IP_HueStd"], 0.0)
        self.assertEqual(features["IP_BrtEnt"], 0.0)
        self.assertEqual(features["IP_HueEnt"], 0.0)
        self.assertEqual(features["IP_EdgeDen"], 0.0)
        self.assertEqual(features["IP_PctHor"], 0.0)
        self.assertEqual(features["IP_PctVer"], 0.0)
        self.assertEqual(features["IP_PctDia"], 0.0)
        self.assertEqual(features["IP_DomAng"], 0.0)
        self.assertEqual(features["IP_GryH08"], 1.0)
        self.assertEqual(features["IP_SatH15"], 1.0)
        self.assertEqual(features["IP_AspRat"], 1.0)
        self.assertEqual(features["IP_RMean"], 1.0)
        self.assertEqual(features["IP_GMean"], 0.0)
        self.assertEqual(features["IP_BMean"], 0.0)
        self.assertEqual(features["IP_GTL_Brt"], 0.5)
        self.assertEqual(features["IP_GTL_Sat"], 1.0)
        self.assertEqual(features["IP_GTL_Hue"], 0.0)

    def test_solid_white_and_black(self) -> None:
        white = extract_all_features(_solid((255, 255, 255), (100, 50)))
        self.assertEqual(white["brightness_median"], 1.0)
        self.assertEqual(white["saturation_median"], 0.0)
        self.assertEqual(white["gray_hist_15"], 1.0)
        self.assertEqual(white["sat_hist_00"], 1.0)
        self.assertEqual(white["aspect_ratio"], 2.0)
        self.assertEqual(white["red_mean"], 1.0)
        black = extract_all_features(_solid((0, 0, 0), (32, 32)))
        self.assertEqual(black["brightness_median"], 0.0)
        self.assertEqual(black["gray_hist_00"], 1.0)
        self.assertEqual(black["sat_hist_00"], 1.0)
        self.assertEqual(black["red_mean"], 0.0)

    def test_vertical_split_has_edges(self) -> None:
        rgb = np.zeros((64, 128, 3), dtype=np.uint8)
        rgb[:, 64:] = 255
        features = extract_all_features(rgb)
        self.assertAlmostEqual(features["brightness_median"], 0.5)
        self.assertGreater(features["brightness_stdev"], 0.0)
        self.assertGreater(features["edge_density"], 0.0)
        # ImagePlot classifies by gradient direction: a vertical intensity
        # boundary has mostly horizontal gradients → pct_horizontal.
        self.assertGreater(features["pct_horizontal"], 0.5)
        self.assertEqual(features["aspect_ratio"], 2.0)
        self.assertAlmostEqual(features["gray_hist_00"] + features["gray_hist_15"], 1.0)

    def test_resize_policy_no_upscale_and_longest_side(self) -> None:
        small = resize_imageplot(_solid((10, 20, 30), (64, 64)))
        self.assertEqual(small.shape[:2], (64, 64))
        tall = resize_imageplot(_solid((10, 20, 30), (720, 1280)))
        self.assertEqual(tall.shape[:2], (256, 144))
        features = extract_all_features(tall)
        self.assertEqual(features["aspect_ratio"], 0.5625)

    def test_round4_and_determinism(self) -> None:
        self.assertEqual(round4(0.123456), 0.1235)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "split.png"
            rgb = np.zeros((64, 128, 3), dtype=np.uint8)
            rgb[:, 64:] = (200, 40, 80)
            _write_png(path, rgb)
            first = extract_ip_features(path)
            second = extract_ip_features(path)
        self.assertEqual(first, second)
        self.assertEqual(len(first), FEATURE_COUNT)
        self.assertTrue(all(math_isfinite(v) for v in first.values()))

    def test_missing_thumbnail_hard_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            records = [
                {
                    "id": "gai9999",
                    "source": "AI",
                    "thumbnail": "assets/images/thumbnails/gai9999.jpg",
                }
            ]
            with self.assertRaises(FileNotFoundError):
                thumbnail_inputs_from_video_index(root, records)

    def test_public_sidecar_rejects_extra_fields(self) -> None:
        sidecar = {
            "schemaVersion": 1,
            "extractorVersion": "imageplot-behavioral-parity-2.2.v1",
            "featureCount": FEATURE_COUNT,
            "featureNames": IP_NAMES,
            "records": [
                {
                    "id": "gai0001",
                    "coordinates": [1, 2, 3],
                    **{name: 0.0 for name in IP_NAMES},
                }
            ],
        }
        errors = validate_public_sidecar(sidecar, {"gai0001"})
        self.assertTrue(any("forbidden keys" in error for error in errors))


def math_isfinite(value: float) -> bool:
    return bool(np.isfinite(value))


@unittest.skipUnless(
    (ROOT / "site/assets/data/video-index.v2.json").is_file(),
    "committed video index required",
)
class ImagePlotCommittedArtifactTests(unittest.TestCase):
    def test_extraction_matches_video_ids_when_artifacts_present(self) -> None:
        public_path = ROOT / "site/assets/data/imageplot-features.v1.json"
        if not public_path.is_file():
            self.skipTest("public sidecar not generated yet")
        video_ids = {
            record["id"]
            for record in json.loads(
                (ROOT / "site/assets/data/video-index.v2.json").read_text(encoding="utf-8")
            )
        }
        sidecar = json.loads(public_path.read_text(encoding="utf-8"))
        errors = validate_public_sidecar(sidecar, video_ids)
        self.assertEqual(errors, [])
        self.assertEqual(sidecar["assetCount"], 200)
        self.assertEqual(sidecar["sourceCounts"], {"AI": 140, "Human": 60})


if __name__ == "__main__":
    unittest.main()
