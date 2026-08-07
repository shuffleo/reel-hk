import unittest

from scripts.apply_beams_review import apply_review_decisions, parse_reviewed_results


REVIEWED_RESULTS = """
# Reviewed Results

Confirm OK

- `街坊` → B

轉 BEAMS category

- `質感` → S

轉 tag (remap to a new tag)

- `天后廟` → B / 轉做信仰
"""


class ApplyBeamsReviewTests(unittest.TestCase):
    def test_parser_reads_all_review_sections(self):
        decisions = parse_reviewed_results(REVIEWED_RESULTS)

        self.assertEqual(decisions["街坊"], {"category": "B", "label": None, "kind": "confirm"})
        self.assertEqual(decisions["質感"], {"category": "S", "label": None, "kind": "category"})
        self.assertEqual(decisions["天后廟"], {"category": "B", "label": "信仰", "kind": "tag"})

    def test_apply_preserves_original_tag_and_approves_decision(self):
        records = [
            {
                "id": "pev0001",
                "tags": ["街坊", "質感", "天后廟"],
                "tagMappings": [
                    {
                        "rawTag": "街坊",
                        "normalizedTag": "街坊",
                        "beamsCategory": "B",
                        "beamsLabel": "同鄉",
                        "confidence": 0.75,
                        "reviewStatus": "review",
                    },
                    {
                        "rawTag": "質感",
                        "normalizedTag": "質感",
                        "beamsCategory": "A",
                        "beamsLabel": "手工藝",
                        "confidence": 0.55,
                        "reviewStatus": "review",
                    },
                    {
                        "rawTag": "天后廟",
                        "normalizedTag": "天后廟",
                        "beamsCategory": "B",
                        "beamsLabel": "祠堂",
                        "confidence": 0.9,
                        "reviewStatus": "review",
                    },
                ],
            }
        ]

        updated = apply_review_decisions(
            records,
            {
                "街坊": {"category": "B", "label": None, "kind": "confirm"},
                "質感": {"category": "S", "label": None, "kind": "category"},
                "天后廟": {"category": "B", "label": "信仰", "kind": "tag"},
            },
        )

        mappings = updated[0]["tagMappings"]
        self.assertEqual([mapping["beamsCategory"] for mapping in mappings], ["B", "S", "B"])
        self.assertEqual([mapping["beamsLabel"] for mapping in mappings], [None, None, "信仰"])
        self.assertTrue(all(mapping["reviewStatus"] == "approved" for mapping in mappings))
        self.assertTrue(all(mapping["confidence"] == 1.0 for mapping in mappings))
        self.assertEqual([mapping["rawTag"] for mapping in mappings], ["街坊", "質感", "天后廟"])


if __name__ == "__main__":
    unittest.main()
