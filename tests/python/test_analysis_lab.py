import io
import sys
import tempfile
import time
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from analysis_lab import create_app


class LabTest(unittest.TestCase):
    def test_upload_validate_run_export_and_discard(self):
        buf = io.BytesIO()
        Image.new('RGB', (30, 24), (120, 100, 70)).save(buf, format='PNG')
        image = buf.getvalue()

        def stub(args):
            self.assertEqual(args.selected, {'dino', 'places'})
            self.assertEqual(args.terms, ['tower'])
            return lambda frame: {
                'ram': {'tags': [], 'zh': []},
                'grounding': [{'phrase': 'tower', 'score': .62, 'box': [0, 0, 1, 1]}],
                'places': [{'scene': 'street', 'probability': .75}],
            }

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            # Settings, upload transport, media decoder and job state are real.
            # Unit tests substitute the inference adapter to avoid multi-GB downloads.
            from analysis_lab import model_hashes
            for checkpoint in model_hashes({'dino', 'places'}):
                path = root / checkpoint
                path.parent.mkdir(exist_ok=True)
                path.touch()
            with TestClient(create_app(models=root, infer_factory=stub)) as client:
                options = dict(files=[dict(name='my image.png', size=len(image))], models=['dino', 'places'])
                self.assertEqual(client.post('/api/lab/jobs', json=options).status_code, 422)
                options['terms'] = ['tower']
                endpoint = '/api/lab/jobs/' + client.post('/api/lab/jobs', json=options).json()['id']
                self.assertEqual(client.post(endpoint+'/run').status_code, 409)
                self.assertEqual(client.put(endpoint+'/files/0', content=image+b'X').status_code, 413)
                self.assertEqual(client.put(endpoint+'/files/0', content=image[:-1]).status_code, 400)
                self.assertEqual(client.put(endpoint+'/files/0', content=image).status_code, 204)
                self.assertEqual(client.post(endpoint+'/run').status_code, 202)
                for _ in range(100):
                    if client.get(endpoint).json()['state'] == 'complete':
                        break
                    time.sleep(.02)
                report = client.get(endpoint+'/report').json()
                self.assertEqual(report['files'][0]['detectedObjects'], ['tower'])
                self.assertEqual(report['files'][0]['scenes'][0]['text'], 'street')
                self.assertEqual(report['files'][0]['frames'][0]['width'], 30)
                self.assertEqual(report['files'][0]['name'], 'my image.png')
                self.assertEqual(client.delete(endpoint).status_code, 204)
                self.assertEqual(client.get(endpoint).status_code, 404)
