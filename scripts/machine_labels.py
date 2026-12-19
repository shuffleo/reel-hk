"""Offline keyframe evidence for Réel. Never writes to the curated indexes."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import os
import re
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
VERSION = 1


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def resolve_clip(root, row):
    key = Path(row['r2Key'])
    if key.is_absolute() or '..' in key.parts or key.suffix.lower() != '.webm':
        raise ValueError(f'Invalid media key {key}')
    path = (root / key).resolve()
    if not path.is_relative_to(root.resolve()):
        raise ValueError('Media path outside root')
    return path


def phrases(values):
    return list(dict.fromkeys(p for v in values if (p := v.lower().strip(' .\t\n'))))


def box(coords, size):
    if not all(math.isfinite(n) for n in coords):
        return None
    x, y, right, bottom = [round(max(0., min(1., v / size[i % 2])), 6)
                            for i, v in enumerate(coords)]
    if right > x and bottom > y:
        return [x, y, right, bottom]


def keyframes(path, count, *, demuxer=None, max_duration=86400, max_edge=None):
    """One representative per time bin. Reject fades and near-duplicates."""
    input_options = ['-protocol_whitelist', 'file,pipe', '-f', demuxer] if demuxer else []
    info = subprocess.check_output(['ffprobe', '-v', 'error', *input_options, '-show_entries',
                                    'format=duration', '-of', 'json', str(path)], timeout=60)
    duration = float(json.loads(info)['format']['duration'])
    if not 0 < duration <= max_duration:
        raise ValueError(f'Invalid duration for {path}')
    seen = []
    for k in range(count):
        for offset in (.5, .15, .8):
            seconds = (k + offset) * duration / count
            filters = ['-vf', f'scale=w={max_edge}:h={max_edge}:force_original_aspect_ratio=decrease'] if max_edge else []
            raw = subprocess.check_output(['ffmpeg', '-nostdin', '-loglevel', 'error',
                *input_options, '-ss', str(seconds), '-threads', '1', '-i', str(path),
                '-map', '0:v:0', '-frames:v', '1', *filters, '-threads', '1',
                '-f', 'image2pipe', '-vcodec', 'png', '-'], timeout=90)
            if not raw:
                continue
            image = Image.open(io.BytesIO(raw)).convert('RGB')
            small = image.resize((32, 32))
            mean = ImageStat.Stat(small.convert('L')).mean[0]
            if mean < 4 or mean > 251 or any(
                sum(ImageStat.Stat(ImageChops.difference(small, old)).mean) / 3 < 2
                for old in seen
            ):
                continue
            seen.append(small)
            yield {'seekSeconds': round(seconds, 6), 'width': image.width, 'height': image.height,
                   'pixelSha256': hashlib.sha256(image.tobytes()).hexdigest()}, image
            break


def summarize(frames):
    tags, grounded, scenes = Counter(), Counter(), Counter()
    for frame in frames:
        terms = set(phrases(frame['ram']['tags']))
        tags.update(terms)
        grounded.update(terms.intersection(phrases(d['phrase'] for d in frame['grounding'])))
        for entry in frame['places']:
            scenes[entry['scene']] += entry['probability']
    return dict(
        tags=[dict(text=t, frames=tags[t], groundedFrames=grounded[t])
              for t in sorted(tags, key=lambda t: (-grounded[t], -tags[t], t))],
        scenes=[dict(text=s, meanTop5Contribution=round(v / len(frames), 6))
                for s, v in scenes.most_common(5)])


def atomic(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, sort_keys=True),
                       encoding='utf8')
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def process(rows, root, out, count, run, infer):
    if not rows or not 1 <= count <= 64:
        raise ValueError('Need clips and 1–64 samples per clip')
    config = dict(schema=VERSION, samples=count, codeSha256=sha(Path(__file__)), models=run)
    collection = {'run': config, 'clips': {}}
    paths = {}
    for row in rows:
        key = row['id']
        if not re.fullmatch(r'[A-Za-z0-9_-]+', key) or key in paths:
            raise ValueError(f'Bad or duplicate id {key}')
        path = resolve_clip(root, row)
        if not path.is_file():
            raise FileNotFoundError(path)
        paths[key] = path
    for key, path in paths.items():
        digest = sha(path)
        stamp = hashlib.sha256(json.dumps([config, digest], sort_keys=True).encode()).hexdigest()
        cache = out / 'evidence' / f'{key}-{stamp}.json'
        if cache.exists():
            record = json.loads(cache.read_text())
            if record['fingerprint'] != stamp or not record['frames']:
                raise ValueError(f'Corrupt evidence {cache}')
        else:
            frames = [{**meta, **infer(im)} for meta, im in keyframes(path, count)]
            if not frames:
                raise ValueError(f'No usable frames for {key}')
            record = dict(fingerprint=stamp, videoSha256=digest, frames=frames)
            atomic(cache, record)
        collection['clips'][key] = dict(videoSha256=digest, samples=len(record['frames']),
                                        **summarize(record['frames']))
    atomic(out / 'machine-labels.v1.json', collection)
    return collection


class Models:
    """Load once per job, lazily so a cache hit needs no accelerator memory."""

    def __init__(self, args):
        self.args = args
        self.ready = False

    def load(self):
        import torch
        from torchvision import models, transforms

        args = self.args
        self.torch = torch
        self.device = args.device
        self.selected = set(getattr(args, 'selected', ('ram', 'dino', 'places')))
        if 'ram' in self.selected:
            # The pinned upstream RAM imports helpers from their former location.
            from transformers import modeling_utils, pytorch_utils
            for name in ('apply_chunking_to_forward', 'find_pruneable_heads_and_indices',
                         'prune_linear_layer'):
                if not hasattr(modeling_utils, name):
                    setattr(modeling_utils, name, getattr(pytorch_utils, name))
            from ram import get_transform, inference_ram
            from ram.models import ram_plus
            from ram.models.utils import CONFIG_PATH, interpolate_relative_pos_embed, read_json

            self.transform = get_transform(image_size=384)
            self.inference_ram = inference_ram
            self.ram = ram_plus(image_size=384, vit='swin_l', text_encoder_type=str(args.bert))
            # Apply the pinned upstream Swin-L key conversions to file-backed weights.
            # This avoids allocating a second RAM++ checkpoint when using the local CPU service.
            state = torch.load(args.ram, map_location='cpu', mmap=True, weights_only=True)['model']
            window = read_json(f'{CONFIG_PATH}/configs/swin/config_swinL_384.json')['window_size']
            for key in tuple(state):
                if 'relative_position_bias_table' in key:
                    state[key] = interpolate_relative_pos_embed(
                        state[key], (2 * window - 1) ** 2, param_name=key)
                elif 'relative_position_index' in key or 'attn_mask' in key:
                    del state[key]
                elif 'vision_multi' in key:
                    state[key.replace('vision_multi', 'tagging_head')] = state.pop(key)
            self.ram.load_state_dict(state, strict=False, assign=True)
            self.ram.eval().to(args.device)

        if 'dino' in self.selected:
            from transformers import GroundingDinoForObjectDetection, GroundingDinoProcessor

            self.processor = GroundingDinoProcessor.from_pretrained(args.dino, local_files_only=True)
            self.dino = GroundingDinoForObjectDetection.from_pretrained(
                args.dino, local_files_only=True, use_safetensors=True).eval().to(args.device)

        if 'places' in self.selected:
            self.places = models.resnet50(weights=None, num_classes=365)
            checkpoint = torch.load(args.places, map_location='cpu', weights_only=True)
            weights = checkpoint.get('state_dict', checkpoint)
            self.places.load_state_dict({k.removeprefix('module.'): v for k, v in weights.items()})
            self.places.eval().to(args.device)
            self.scene_transform = transforms.Compose([
                transforms.Resize((256, 256)), transforms.CenterCrop(224), transforms.ToTensor(),
                transforms.Normalize([.485, .456, .406], [.229, .224, .225]),
            ])
            cats = [line.split() for line in args.categories.read_text().splitlines() if line.strip()]
            if [int(i) for _, i in cats] != list(range(365)):
                raise ValueError('Expected ordered Places365 categories')
            self.categories = [name[3:] for name, _ in cats]
        self.ready = True

    def detect(self, image, tags):
        # Short prompts keep phrases well below Grounding DINO's text token limit.
        for i in range(0, len(tags), 12):
            prompt = '. '.join(tags[i:i+12]) + '.'
            inputs = self.processor(images=image, text=prompt, return_tensors='pt').to(self.device)
            if inputs.input_ids.shape[-1] > 256:
                raise ValueError('Detector prompt exceeds token limit')
            result = self.processor.post_process_grounded_object_detection(
                self.dino(**inputs), inputs.input_ids, threshold=self.args.threshold,
                text_threshold=self.args.text_threshold, target_sizes=[(image.height, image.width)])[0]
            for phrase, score, coords in zip(result['text_labels'], result['scores'].tolist(),
                                             result['boxes'].tolist(), strict=True):
                bounds = box(coords, image.size)
                if bounds and phrase.strip():
                    yield dict(phrase=phrase, score=round(score, 6), box=bounds)

    def __call__(self, image):
        if not self.ready:
            self.load()
        with self.torch.inference_mode():
            tags, bilingual = [], []
            if 'ram' in self.selected:
                en, zh = self.inference_ram(self.transform(image).unsqueeze(0).to(self.device), self.ram)
                tags = [t.strip() for t in en.split('|') if t.strip()]
                bilingual = [t.strip() for t in zh.split('|') if t.strip()]

            prompts = phrases([*getattr(self.args, 'terms', ()), *tags])
            detections = list(self.detect(image, prompts)) if 'dino' in self.selected else []
            scenes = []
            if 'places' in self.selected:
                logits = self.places(self.scene_transform(image).unsqueeze(0).to(self.device))
                values, indices = logits.softmax(dim=1)[0].topk(5)
                scenes = [dict(scene=self.categories[i], probability=round(p, 7))
                          for i, p in zip(indices.tolist(), values.tolist())]
            return dict(ram=dict(tags=tags, zh=bilingual), grounding=detections, places=scenes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--index', type=Path, default=ROOT/'site/assets/data/video-index.v2.json')
    for name in ['media', 'out', 'ram', 'bert', 'dino', 'places', 'categories']:
        parser.add_argument('--'+name, type=Path, required=True)
    parser.add_argument('--id', action='append')
    parser.add_argument('--samples', type=int, default=6)
    parser.add_argument('--threshold', type=float, default=.35)
    parser.add_argument('--text-threshold', type=float, default=.25)
    parser.add_argument('--device', default='cpu', choices=['cpu', 'cuda', 'mps'])
    args = parser.parse_args()
    if not all(0 <= n <= 1 for n in (args.threshold, args.text_threshold)):
        parser.error('Thresholds must lie between zero and one')
    rows = json.loads(args.index.read_text())
    if args.id:
        rows = [row for row in rows if row['id'] in args.id]
        if set(args.id) != {r['id'] for r in rows}:
            parser.error('Unknown clip ID')
    from importlib.metadata import version
    run = dict(ramPlus=sha(args.ram), placesResNet50=sha(args.places),
               categories=sha(args.categories), device=args.device,
               versions={p:version(p) for p in ('torch','torchvision','transformers','Pillow','timm','fairscale')},
               ramCommit='7cb804a8609e9f4b1a50b7f31436d2df40bb9481',
               threshold=args.threshold, textThreshold=args.text_threshold)
    for name in ('bert', 'dino'):
        directory = getattr(args, name)
        if not directory.is_dir():
            parser.error(f'No local {name} directory')
        run[name] = {p.name:sha(p) for p in directory.iterdir() if p.is_file()}
    result = process(rows, args.media, args.out, args.samples, run, Models(args))
    print(f"Wrote {len(result['clips'])} clips to {args.out}")


if __name__ == '__main__':
    main()
