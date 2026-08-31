#!/usr/bin/env python3
"""Tests for precomputed thumbnail blur-up placeholders."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from build_thumbnail_placeholders import (  # noqa: E402
    PLACEHOLDER_SIZE,
    build_placeholder_sidecar,
    encode_placeholder_jpeg,
    validate_placeholder_sidecar,
)


def _write_jpeg(path: Path, color: tuple[int, int, int], size: tuple[int, int] = (32, 32)) -> None:
    Image.new("RGB", size, color).save(path, format="JPEG", quality=90)


class ThumbnailPlaceholderTests(unittest.TestCase):
    def test_fixture_thumb_encodes_8x8_jpeg(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "swatch.jpg"
            _write_jpeg(path, (12, 80, 200))
            payload = encode_placeholder_jpeg(path)
            self.assertTrue(payload)
            errors = validate_placeholder_sidecar(
                {
                    "schemaVersion": 1,
                    "placeholderVersion": "thumbnail-placeholders-v1",
                    "size": PLACEHOLDER_SIZE,
                    "assetCount": 1,
                    "records": [
                        {
                            "id": "gai0001",
                            "jpegBase64": payload,
                            "IP_RMean": 0.1,
                            "IP_GMean": 0.2,
                            "IP_BMean": 0.3,
                        }
                    ],
                },
                {"gai0001"},
            )
            self.assertEqual(errors, [])

    def test_missing_thumb_fails_hard(self) -> None:
        missing = Path("/tmp/does-not-exist-placeholder.jpg")
        with self.assertRaises(FileNotFoundError):
            encode_placeholder_jpeg(missing)

    def test_sidecar_joins_imageplot_means_and_video_ids(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            thumb_rel = "assets/images/thumbnails/gai0001.jpg"
            thumb_path = root / "site" / thumb_rel
            thumb_path.parent.mkdir(parents=True)
            _write_jpeg(thumb_path, (255, 0, 0))
            video_records = [
                {
                    "id": "gai0001",
                    "thumbnail": thumb_rel,
                    "source": "AI",
                }
            ]
            imageplot = {
                "records": [
                    {
                        "id": "gai0001",
                        "IP_RMean": 0.91,
                        "IP_GMean": 0.02,
                        "IP_BMean": 0.03,
                    }
                ]
            }
            sidecar = build_placeholder_sidecar(
                video_records=video_records,
                imageplot=imageplot,
                root=root,
            )
            self.assertEqual(sidecar["assetCount"], 1)
            self.assertEqual(sidecar["records"][0]["id"], "gai0001")
            self.assertEqual(sidecar["records"][0]["IP_RMean"], 0.91)
            errors = validate_placeholder_sidecar(
                sidecar,
                {"gai0001"},
                imageplot,
            )
            self.assertEqual(errors, [])

    def test_missing_imageplot_mean_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            thumb_rel = "assets/images/thumbnails/gai0001.jpg"
            thumb_path = root / "site" / thumb_rel
            thumb_path.parent.mkdir(parents=True)
            _write_jpeg(thumb_path, (0, 0, 0))
            with self.assertRaises(ValueError):
                build_placeholder_sidecar(
                    video_records=[
                        {
                            "id": "gai0001",
                            "thumbnail": thumb_rel,
                            "source": "AI",
                        }
                    ],
                    imageplot={"records": [{"id": "gai0001", "IP_RMean": 0.1}]},
                    root=root,
                )


if __name__ == "__main__":
    unittest.main()
