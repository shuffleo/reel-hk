import unittest

from scripts.upload_r2 import build_upload_jobs, select_upload_ids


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

    def test_upload_jobs_can_be_limited_to_changed_asset_ids(self):
        jobs = build_upload_jobs(
            [
                {
                    "id": "gai0001",
                    "localWebm": "media/gai0001.webm",
                    "r2Key": "ai/gai0001abcd1234.webm",
                },
                {
                    "id": "gai0002",
                    "localWebm": "media/gai0002.webm",
                    "r2Key": "ai/gai0002abcd1234.webm",
                },
            ],
            selected_ids={"gai0002"},
        )

        self.assertEqual([key for _, key in jobs], ["ai/gai0002abcd1234.webm"])

    def test_changed_only_selects_no_ids_when_everything_is_existing(self):
        selected = select_upload_ids(
            [{"id": "gai0001", "status": "existing"}],
            changed_only=True,
        )

        self.assertEqual(selected, set())


if __name__ == "__main__":
    unittest.main()
