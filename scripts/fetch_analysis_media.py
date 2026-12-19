"""Prepare local WebMs for an offline machine-label run from public archive keys."""
from __future__ import annotations

import argparse
import json
import shutil
import tempfile
from pathlib import Path
from urllib.parse import quote, urlsplit
from urllib.request import urlopen

from machine_labels import ROOT, resolve_clip


def prepare_media(rows, media, expected_sizes, base=None, open_stream=urlopen):
    errors = []
    for row in rows:
        clip_id = row['id']
        path = resolve_clip(media, row)
        expected = expected_sizes.get(clip_id)

        def matches(file):
            if not file.is_file():
                return False
            size = file.stat().st_size
            return size == expected if expected is not None else size > 0

        if matches(path):
            continue
        if path.exists() or base is None:
            errors.append(f'{clip_id}: missing file or unexpected size at {path}')
            continue

        path.parent.mkdir(parents=True, exist_ok=True)
        url = base.rstrip('/') + '/' + quote(row['r2Key'], safe='/')
        try:
            with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
                candidate = Path(tmp) / 'clip.webm'
                with open_stream(url, timeout=45) as response, candidate.open('wb') as file:
                    shutil.copyfileobj(response, file)
                if not matches(candidate):
                    raise ValueError('download size differs from the conversion manifest')
                candidate.rename(path)
        except (OSError, ValueError) as error:
            errors.append(f'{clip_id}: {error}')
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--index', type=Path, default=ROOT / 'site/assets/data/video-index.v2.json')
    parser.add_argument('--manifest', type=Path, default=ROOT / 'data/manifests/conversion.json')
    parser.add_argument('--media', type=Path, required=True)
    parser.add_argument('--base', help='HTTPS media origin. Omit to check local files only.')
    parser.add_argument('--id', action='append', help='Repeat to select a cohort. Default is all IDs.')
    args = parser.parse_args()
    if args.base:
        base = urlsplit(args.base)
        if base.scheme != 'https' or not base.hostname or base.query or base.fragment:
            parser.error('--base must be an HTTPS origin or prefix without query or fragment')
    rows = json.loads(args.index.read_text(encoding='utf8'))
    if args.id:
        rows = [row for row in rows if row['id'] in args.id]
        if set(args.id) != {row['id'] for row in rows}:
            parser.error('Unknown clip ID')
    versions = json.loads(args.manifest.read_text(encoding='utf8'))
    sizes = {row['id']: row['bytes'] for row in versions if isinstance(row.get('bytes'), int)}
    errors = prepare_media(rows, args.media, sizes, args.base)
    if errors:
        parser.exit(1, '\n'.join(errors) + '\n')
    print(f'{len(rows)} archive clips ready in {args.media}')


if __name__ == '__main__':
    main()
