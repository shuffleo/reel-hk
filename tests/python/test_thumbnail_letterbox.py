#!/usr/bin/env python3
"""Human first-frame stills carry ffmpeg letterbox bands in the JPEG itself."""

from __future__ import annotations

import unittest
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
THUMBS = ROOT / "site/assets/images/thumbnails"
HUMAN = THUMBS / "participants"


def _black_run(image: Image.Image, from_top: bool, thresh: int = 12) -> int:
    gray = image.convert("L")
    width, height = gray.size
    pixels = gray.load()
    rows = range(height) if from_top else range(height - 1, -1, -1)
    run = 0
    step = max(1, width // 32)
    for y in rows:
        mean = sum(pixels[x, y] for x in range(0, width, step)) / (width // step)
        if mean < thresh:
            run += 1
        else:
            break
    return run


class CommittedThumbnailLetterboxTests(unittest.TestCase):
    def test_human_landscape_stills_include_top_and_bottom_black_bands(self):
        path = HUMAN / "phy0001.jpg"
        self.assertTrue(path.is_file(), path)
        with Image.open(path) as image:
            self.assertEqual(image.size, (256, 455))
            top = _black_run(image, from_top=True)
            bottom = _black_run(image, from_top=False)
        self.assertGreaterEqual(top, 40, f"expected letterbox on {path.name}, top={top}")
        self.assertGreaterEqual(bottom, 40, f"expected letterbox on {path.name}, bottom={bottom}")

    def test_ai_stills_are_native_portrait_without_pad_canvas(self):
        path = THUMBS / "gai0001.jpg"
        self.assertTrue(path.is_file(), path)
        with Image.open(path) as image:
            self.assertEqual(image.size[0], 720)
            self.assertGreaterEqual(image.size[1], 1276)
            top = _black_run(image, from_top=True)
            bottom = _black_run(image, from_top=False)
        self.assertLess(top, 8)
        self.assertLess(bottom, 8)
