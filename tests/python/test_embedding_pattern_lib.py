#!/usr/bin/env python3
"""Unit tests for CLIP/Pixel/BGE pattern helpers and stats export path."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from embedding_pattern_lib import (  # noqa: E402
    PIXEL_CURATED_AXES,
    cosine_matrix,
    knn_indices,
    knn_overlap,
    knn_source_purity,
    pair_summary,
    source_pair_keep,
)
from imageplot_eda_lib import write_findings  # noqa: E402


class CosineAndKnnTests(unittest.TestCase):
    def test_identical_vectors_cosine_one(self) -> None:
        matrix = np.array([[1.0, 0.0], [2.0, 0.0], [0.0, 3.0]])
        sim = cosine_matrix(matrix)
        self.assertAlmostEqual(sim[0, 1], 1.0)
        self.assertAlmostEqual(sim[0, 2], 0.0)
        self.assertAlmostEqual(sim[0, 0], 1.0)

    def test_knn_and_overlap_identity(self) -> None:
        sim = cosine_matrix(
            np.array(
                [
                    [1.0, 0.0],
                    [0.9, 0.1],
                    [0.0, 1.0],
                    [0.1, 0.9],
                ]
            )
        )
        neighbors = knn_indices(sim, 1)
        self.assertEqual(neighbors[0, 0], 1)
        self.assertEqual(neighbors[2, 0], 3)
        self.assertAlmostEqual(knn_overlap(neighbors, neighbors), 1.0)

    def test_source_purity_and_pair_counts(self) -> None:
        sim = np.array(
            [
                [1.0, 0.9, 0.1, 0.05],
                [0.9, 1.0, 0.12, 0.08],
                [0.1, 0.12, 1.0, 0.95],
                [0.05, 0.08, 0.95, 1.0],
            ]
        )
        sources = np.array(["AI", "AI", "Human", "Human"])
        neighbors = knn_indices(sim, 1)
        purity = knn_source_purity(neighbors, sources)
        self.assertTrue(np.allclose(purity, 1.0))
        ai_pairs = pair_summary(sim, source_pair_keep(sources, "AI", "AI"))
        self.assertEqual(ai_pairs["n_pairs"], 1)
        self.assertAlmostEqual(ai_pairs["mean"], 0.9)

    def test_pixel_axes_match_projection_contract(self) -> None:
        from build_pixel_projection import CURATED_AXES

        self.assertEqual(PIXEL_CURATED_AXES, CURATED_AXES)


class StatsExportPathTests(unittest.TestCase):
    def test_write_findings_uses_stats_filename(self) -> None:
        video = pd.DataFrame(
            {
                "V_Source": ["AI", "Human"],
                "B_CatCode": ["A", "A"],
                "B_IsMultiLabel": [False, False],
                "B_OfficialLabelCount": [1, 1],
                "B_ExtraLabelCount": [0, 0],
                "V_DurationSec": [10.0, 12.0],
                "V_PipelineSlug": ["recraft-kling", None],
            }
        )
        video_label = pd.DataFrame({"L_Text": ["雕塑", "雕塑"], "V_Source": ["AI", "Human"]})
        raw = pd.DataFrame(
            {
                "feature": ["IP_SatMed"],
                "formal": [True],
                "n_a": [1],
                "n_b": [1],
                "median_a": [0.2],
                "median_b": [0.1],
                "cliffs_delta": [0.5],
                "p_bh": [0.01],
                "reject_bh": [True],
                "mean_a": [0.2],
                "mean_b": [0.1],
            }
        )
        beams = pd.DataFrame({"feature": ["IP_SatMed"], "reject_bh": [False]})
        decision = {
            "decision": "recommend",
            "strong_raw_features": ["IP_SatMed"],
            "legible_features": ["IP_SatMed"],
            "checklist": {"stable_axes": True},
            "rationale": "test",
        }
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = write_findings(
                root=root,
                video=video,
                video_label=video_label,
                meta={"manifest": {}, "randomSeed": 42},
                raw_table=raw,
                std_table=raw,
                beams_table=beams,
                decision=decision,
                figure_paths=[],
            )
            self.assertEqual(path.name, "imageplot-stats.md")
            self.assertTrue(path.is_file())
            text = path.read_text(encoding="utf-8")
            self.assertIn("imageplot-findings.md", text)
            self.assertNotEqual(path, root / "data/analysis/imageplot-findings.md")


if __name__ == "__main__":
    unittest.main()
