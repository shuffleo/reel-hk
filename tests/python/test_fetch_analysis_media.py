import io
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from fetch_analysis_media import prepare_media


class AnalysisMediaTests(unittest.TestCase):
    def test_preserves_valid_files_and_does_not_install_partial_downloads(self):
        row = {'id': 'sample', 'r2Key': 'participants/eva/sample.webm'}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            clip = root / row['r2Key']
            fetch = lambda *args, **kwargs: io.BytesIO(b'abc')
            base = 'https://archive.example'
            self.assertTrue(prepare_media([row], root, {'sample': 4}, base, fetch))
            self.assertFalse(clip.exists())
            self.assertEqual(prepare_media([row], root, {'sample': 3}, base, fetch), [])
            self.assertEqual(clip.read_bytes(), b'abc')
            self.assertEqual(prepare_media([row], root, {'sample': 3}), [])
            self.assertTrue(prepare_media([row], root, {'sample': 4}, base, fetch))
            self.assertEqual(clip.read_bytes(), b'abc')
