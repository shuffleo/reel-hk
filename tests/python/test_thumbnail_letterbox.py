#!/usr/bin/env python3
"""Human first-frame stills keep native aspect: no ffmpeg letterbox bands."""

from __future__ import annotations

import unittest
from pathlib import Path

from PIL import Image

from scripts.media_pipeline import crop_letterbox_bands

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


def _side_run(image: Image.Image, from_left: bool, thresh: int = 12) -> int:
    gray = image.convert("L")
    width, height = gray.size
    pixels = gray.load()
    cols = range(width) if from_left else range(width - 1, -1, -1)
    run = 0
    step = max(1, height // 32)
    n = max(1, height // step)
    for x in cols:
        mean = sum(pixels[x, y] for y in range(0, height, step)) / n
        if mean < thresh:
            run += 1
        else:
            break
    return run


class CommittedThumbnailLetterboxTests(unittest.TestCase):
    def test_all_human_stills_have_no_uniform_black_bands(self):
        paths = sorted(HUMAN.glob("*.jpg"))
        self.assertGreaterEqual(len(paths), 60, HUMAN)
        for path in paths:
            with self.subTest(path.name):
                with Image.open(path) as image:
                    self.assertLessEqual(image.size[0], 256)
                    self.assertLessEqual(image.size[1], 455)
                    self.assertGreater(image.size[0], 1)
                    self.assertGreater(image.size[1], 1)
                    top = _black_run(image, from_top=True)
                    bottom = _black_run(image, from_top=False)
                    left = _side_run(image, from_left=True)
                    right = _side_run(image, from_left=False)
                self.assertLess(top, 8, f"unexpected letterbox on {path.name}, top={top}")
                self.assertLess(bottom, 8, f"unexpected letterbox on {path.name}, bottom={bottom}")
                self.assertLess(left, 8, f"unexpected pillarbox on {path.name}, left={left}")
                self.assertLess(right, 8, f"unexpected pillarbox on {path.name}, right={right}")

    def test_phy0001_still_matches_native_3_by_4_webm(self):
        path = HUMAN / "phy0001.jpg"
        self.assertTrue(path.is_file(), path)
        with Image.open(path) as image:
            width, height = image.size
        self.assertNotEqual((width, height), (256, 455))
        aspect = width / height
        self.assertAlmostEqual(aspect, 3 / 4, delta=0.02)

    def test_crop_letterbox_bands_removes_only_top_and_bottom_black_runs(self):
        image = Image.new("RGB", (32, 40), (255, 255, 255))
        pixels = image.load()
        for y in range(6):
            for x in range(32):
                pixels[x, y] = (0, 0, 0)
        for y in range(34, 40):
            for x in range(32):
                pixels[x, y] = (0, 0, 0)
        cropped, changed = crop_letterbox_bands(image)
        self.assertTrue(changed)
        self.assertEqual(cropped.size, (32, 28))
        top = _black_run(cropped, from_top=True)
        bottom = _black_run(cropped, from_top=False)
        self.assertLess(top, 1)
        self.assertLess(bottom, 1)

    def test_crop_letterbox_bands_removes_side_pillarbox(self):
        image = Image.new("RGB", (32, 40), (255, 255, 255))
        pixels = image.load()
        for y in range(40):
            for x in range(4):
                pixels[x, y] = (0, 0, 0)
            for x in range(28, 32):
                pixels[x, y] = (0, 0, 0)
        cropped, changed = crop_letterbox_bands(image)
        self.assertTrue(changed)
        self.assertEqual(cropped.size, (24, 40))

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
