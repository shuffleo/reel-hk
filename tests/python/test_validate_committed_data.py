import unittest

from scripts.validate_committed_data import (
    validate_conversion_manifest,
    validate_participant_records,
)


class CommittedDataValidationTests(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
