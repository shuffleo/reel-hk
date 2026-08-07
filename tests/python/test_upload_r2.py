import unittest

from scripts.upload_r2 import build_upload_jobs


class R2UploadTests(unittest.TestCase):
    def test_only_webm_paths_are_accepted(self):
        jobs = build_upload_jobs([
            {
                "id": "gai0001",
                "localWebm": "media/genai/recraft-kling/webm/gai0001abcd1234.webm",
                "r2Key": "ai/gai0001abcd1234.webm",
            }
        ])
        self.assertEqual(jobs[0][1], "ai/gai0001abcd1234.webm")

    def test_mp4_upload_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "refusing non-WebM"):
            build_upload_jobs([
                {
                    "id": "gai0001",
                    "localWebm": "media/gai0001.mp4",
                    "r2Key": "ai/gai0001.mp4",
                }
            ])


if __name__ == "__main__":
    unittest.main()
