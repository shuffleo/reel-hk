import sys, tempfile, unittest, json, shutil, subprocess
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'scripts'))
import machine_labels as ml

class Pipeline(unittest.TestCase):
    def test_paths(self):
        with self.assertRaises(ValueError):
            ml.resolve_clip(Path.cwd(), {'id':'foo','r2Key':'../../etc/passwd'})

    def test_detector(self):
        self.assertEqual(ml.phrases(['Red BUS','red bus','  ','door.']),['red bus','door'])
        self.assertEqual(ml.box([-1,1,5,6], (4,8)),[0,0.125,1,0.75])
        self.assertIsNone(ml.box([4,1,2,6],(4,8)))

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'),'needs ffmpeg')
    def test_real_frames_resume_and_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            path=root/'walk.webm'
            subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x120:rate=12:duration=2','-c:v','libvpx','-threads','1',str(path)],check=True)
            rows=[dict(id='walk',r2Key='walk.webm',source='Human',labels=['巴士'])]
            calls=[]
            def infer(image):
                calls.append(image.size)
                return dict(ram={'tags':['bus'],'zh':['巴士']},grounding=[dict(phrase='bus',box=[0,0,1,1],score=.9)],places=[dict(scene='street',probability=.7)])
            def run(revision):
                return ml.process(rows,root,root/'out',3,{'weights':revision},infer)
            data=run('v1')
            self.assertEqual(len(calls),3)
            self.assertEqual(calls[0],(160,120))
            self.assertEqual(data,run('v1'))
            self.assertEqual(len(calls),3)
            self.assertEqual(data['clips']['walk']['tags'][0],{'text':'bus','frames':3,'groundedFrames':3})
            self.assertEqual(data['clips']['walk']['scenes'][0]['text'],'street')
            self.assertEqual(rows[0]['labels'],['巴士'])
            run('v2')
            self.assertEqual(len(calls),6)
            self.assertTrue((root/'out'/'machine-labels.v1.json').exists())
            path.unlink()
            with self.assertRaises(FileNotFoundError): run('v2')

class PilotRegression(unittest.TestCase):
    def test_stored_evidence_matches_frozen_summary(self):
        pilot = ml.ROOT / 'docs/inference'
        report = json.loads((pilot / 'machine-labels.v1.json').read_text())
        self.assertEqual(set(report['clips']), {'gai0001', 'pev0001'})
        self.assertEqual(report['run']['models']['placesResNet50'],
                         json.loads((ml.ROOT / 'scripts/weights.lock.json').read_text())['places.pth'][1])
        for clip_id, summary in report['clips'].items():
            path, = (pilot / 'evidence').glob(clip_id + '-*.json')
            record = json.loads(path.read_text())
            self.assertEqual(record['videoSha256'], summary['videoSha256'])
            frames = record['frames']
            self.assertEqual(len({f['pixelSha256'] for f in frames}), summary['samples'])
            self.assertGreater(len(frames), 0)
            calculated = ml.summarize(frames)
            self.assertEqual(calculated['tags'], summary['tags'])
            self.assertEqual(calculated['scenes'], summary['scenes'])
            for frame in frames:
                self.assertEqual(len(frame['places']), 5)
                self.assertGreater(len(frame['ram']['tags']), 0)
                for detection in frame['grounding']:
                    self.assertEqual(ml.box(detection['box'], (1, 1)), detection['box'])
