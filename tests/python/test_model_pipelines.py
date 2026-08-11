"""Tests for the shared model pipeline registry."""

from __future__ import annotations

import unittest

from scripts.model_pipelines import (
    format_duration_ms,
    load_model_pipelines,
    pipeline_fields_for_record,
)


class ModelPipelineTests(unittest.TestCase):
    def test_registry_loads_current_recraft_kling_pipeline(self) -> None:
        registry = load_model_pipelines()
        self.assertIn("recraft", registry["models"])
        self.assertIn("kling", registry["models"])
        self.assertEqual(
            registry["pipelines"]["recraft-kling"]["label"],
            "Recraft → Kling",
        )

    def test_pipeline_fields_derive_slug_and_label(self) -> None:
        fields = pipeline_fields_for_record(
            {
                "id": "gai0001",
                "imageModel": "recraft",
                "videoModel": "kling",
                "generatorPipeline": "recraft-kling",
            }
        )
        self.assertEqual(fields["pipelineSlug"], "recraft-kling")
        self.assertEqual(fields["pipelineLabel"], "Recraft → Kling")

    def test_duration_formats_as_minutes_and_seconds(self) -> None:
        self.assertEqual(format_duration_ms(10.063), "0:10")
        self.assertEqual(format_duration_ms(65.9), "1:05")


if __name__ == "__main__":
    unittest.main()
