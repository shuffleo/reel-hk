import unittest
from pathlib import Path


class PagesConfigurationTests(unittest.TestCase):
    def test_pages_build_uses_the_compiled_static_output_directory(self):
        root = Path(__file__).resolve().parents[2]
        config = (root / "wrangler.toml").read_text(encoding="utf-8")

        self.assertIn('pages_build_output_dir = "./dist"', config)


if __name__ == "__main__":
    unittest.main()
