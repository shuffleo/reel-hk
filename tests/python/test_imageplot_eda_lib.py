#!/usr/bin/env python3
"""Unit tests for ImagePlot EDA statistical helpers."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from imageplot_eda_lib import bh_fdr, cliffs_delta, standardization_weights  # noqa: E402
import pandas as pd  # noqa: E402


class BenjaminiHochbergTests(unittest.TestCase):
    def test_textbook_example(self) -> None:
        # Classic sorted p-values example with alpha=0.05, m=4
        p = [0.01, 0.04, 0.03, 0.5]
        adj, reject = bh_fdr(p, alpha=0.05)
        self.assertEqual(adj.shape, (4,))
        self.assertTrue(reject[0])
        self.assertFalse(reject[3])
        self.assertTrue(np.all(adj >= np.asarray(p) - 1e-12))
        self.assertTrue(np.all(adj <= 1.0))

    def test_empty_and_all_ones(self) -> None:
        adj, reject = bh_fdr([])
        self.assertEqual(adj.size, 0)
        self.assertEqual(reject.size, 0)
        adj, reject = bh_fdr([1.0, 1.0, 1.0])
        self.assertTrue(np.all(~reject))
        self.assertTrue(np.allclose(adj, 1.0))

    def test_monotone_adjusted(self) -> None:
        p = [0.2, 0.01, 0.03, 0.04, 0.8]
        adj, _ = bh_fdr(p)
        order = np.argsort(p)
        self.assertTrue(np.all(np.diff(adj[order]) >= -1e-12))


class EffectSizeTests(unittest.TestCase):
    def test_cliffs_delta_separation(self) -> None:
        x = np.array([10.0, 11.0, 12.0])
        y = np.array([1.0, 2.0, 3.0])
        self.assertAlmostEqual(cliffs_delta(x, y), 1.0)
        self.assertAlmostEqual(cliffs_delta(y, x), -1.0)

    def test_standardization_weights_renormalize(self) -> None:
        df = pd.DataFrame(
            {
                "V_Source": ["AI", "AI", "Human", "Human", "Human"],
                "B_CatCode": ["A", "B", "A", "A", "B"],
            }
        )
        weights = standardization_weights(df)
        self.assertAlmostEqual(weights[df["V_Source"] == "AI"].sum(), 2.0, places=6)
        self.assertAlmostEqual(weights[df["V_Source"] == "Human"].sum(), 3.0, places=6)


if __name__ == "__main__":
    unittest.main()
