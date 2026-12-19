"""Fetch locked weights and model code. Only promote verified downloads."""
import argparse
import hashlib
import json
import shutil
import tempfile
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def prepare(root):
    lock = json.loads(Path(__file__).with_name('weights.lock.json').read_text())
    for name, (url, expected) in lock.items():
        path = root / name
        if path.is_file() and digest(path) == expected:
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        print('Fetching', name, flush=True)
        with tempfile.TemporaryDirectory(dir=path.parent) as temp:
            candidate = Path(temp) / 'download'
            with urlopen(url, timeout=120) as response, candidate.open('wb') as file:
                shutil.copyfileobj(response, file)
            if digest(candidate) != expected:
                raise ValueError(f'SHA-256 mismatch for {name}. Check upstream revision.')
            candidate.replace(path)
    with ZipFile(root / 'ram.zip') as archive:
        archive.extractall(root)
    print('Verified', len(lock), 'files')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    prepare(parser.parse_args().directory)
