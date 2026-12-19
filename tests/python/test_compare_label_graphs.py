from pathlib import Path
import tempfile
import unittest

from scripts.compare_label_graphs import audit_association, overlap_edges, top_edges


class AssociationAuditTests(unittest.TestCase):
    def test_reviewed_cross_language_forms_keep_direction_and_real_denominators(self):
        labels = [
            {"id": "alley", "text": "後巷", "forms": {"en": ["Alley"]}, "matchingVideoIds": ["a", "b"]},
            {"id": "shop", "text": "老店", "forms": {"en": ["shop"]}, "matchingVideoIds": ["b"]},
            {"id": "amb1", "text": "生招牌", "forms": {"en": ["Sign"]}},
            {"id": "amb2", "text": "路牌", "forms": {"en": ["sign"]}},
            {"id": "fr", "text": "ruelle", "language": "fr"},
        ]
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "release.tsv"
            path.write_text("cue\tresponse\tn\nAlley\tshop\t3\nalley\tBack door\t7\n"
                            "shop\talley\t1\nshop\tdoor\t1\nsign\tshop\t20\n"
                            "ruelle\tshop\t10\n", encoding="utf-8")
            graph, coverage = audit_association(
                labels, "en", "zh-hant", path, ["cue", "response", "n"], "fixture", "R1",
            )
        self.assertEqual(graph["language"], "en")
        self.assertEqual([row["weight"] for row in graph["edges"]], [.3, .5])
        self.assertEqual(coverage["matchingCues"], ["alley", "shop"])
        self.assertEqual(coverage["ambiguousForms"], {"sign": ["amb1", "amb2"]})
        self.assertEqual(top_edges(graph["edges"], directed=True)["alley"], [{"id": "shop", "score": .3}])
        self.assertEqual(list(overlap_edges(labels)), [{"sourceId": "alley", "targetId": "shop", "similarity": .5}])
