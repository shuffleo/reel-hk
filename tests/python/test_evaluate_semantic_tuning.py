import unittest

from scripts.evaluate_semantic_tuning import (
    category_similarity_margin,
    reducer_tuning_report,
)


class SemanticTuningTests(unittest.TestCase):
    def test_category_similarity_margin_is_explicitly_diagnostic(self):
        rows = [
            {"id": "a0001", "embedding": [1.0, 0.0]},
            {"id": "a0002", "embedding": [0.9, 0.1]},
            {"id": "a0003", "embedding": [0.0, 1.0]},
        ]
        records = [
            {"id": "a0001", "categoryCode": "A"},
            {"id": "a0002", "categoryCode": "A"},
            {"id": "a0003", "categoryCode": "B"},
        ]

        report = category_similarity_margin(rows, records)

        self.assertEqual(report["withinCategoryPairs"], 1)
        self.assertEqual(report["acrossCategoryPairs"], 2)
        self.assertGreater(report["withinMinusAcrossMargin"], 0)
        self.assertIn("not proof", report["interpretation"])

    def test_reducer_report_records_each_seed_and_stability(self):
        rows = [
            {"id": f"a{index:04d}", "embedding": [float(index), float(index % 3), 1.0]}
            for index in range(8)
        ]

        report = reducer_tuning_report(rows, "label")

        self.assertEqual(set(report), {"t-SNE", "UMAP", "PCA"})
        self.assertEqual(len(report["t-SNE"]["runs"]), 3)
        self.assertIn("meanCrossSeedKnnStabilityAt10", report["UMAP"])


if __name__ == "__main__":
    unittest.main()
