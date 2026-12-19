"""Build three release ZIPs after npm run build and npm run portable."""
import argparse
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
EXCLUDED = {
    '.git', '.ml', '.models', '.venv', '.wrangler', 'node_modules', 'media',
    'machine-output', 'reel-library', 'dist', 'dist-sites', 'portable', '__pycache__', '.pytest_cache',
}

STATIC_GUIDE = """Réel 油麻地 — static web build

1. Extract the ZIP.
2. In the extracted folder containing index.html, run:
      python3 -m http.server 8000
3. Open http://localhost:8000/ in Chrome.

On Windows with the Python launcher, use: py -m http.server 8000

Use the offline preview ZIP to open Réel by double-clicking an HTML file.
The archive's full videos stream from Cloudflare R2. Use a configured web
origin for clip playback. Dataset Lab can open local files in Chrome. To run models and produce a report,
use the Python service documented in the production source package. Saving,
reopening, and publishing datasets also require that service.

Private hosted archive: https://reel-yau-ma-tei.goodnotes.chatgpt.site/
"""

OFFLINE_GUIDE = """Réel 油麻地 — offline preview

1. Extract the ZIP.
2. Double-click Reel_Offline_Preview.html (or open it in Chrome).

The landing, map, About, interactive layouts and 200 thumbnails are included.
The sculpture record (gai0001) has an embedded video. Other records show their
still image here. Dataset Lab can open local files in Chrome. Model analysis and the saved dataset library require the
production server, and the workshop recap players need internet access.

Private hosted archive: https://reel-yau-ma-tei.goodnotes.chatgpt.site/
"""


def add_tree(archive, folder, exclude=None):
    for file in sorted(folder.rglob('*')):
        rel = file.relative_to(folder)
        if exclude and any(part in exclude for part in rel.parts):
            continue
        if file.is_symlink() or not file.is_file():
            continue
        if file.name.startswith('.env') and file.name != '.env.example':
            continue
        archive.write(file, rel.as_posix())


def package(destination, release):
    dist = ROOT / 'dist'
    portable = ROOT / 'portable' / 'Reel_Lenso.html'
    if not (dist / 'index.html').is_file() or not portable.is_file():
        raise FileNotFoundError('Run npm run build and npm run portable first.')
    products = {
        f'Reel_Production_{release}.zip': ('README.md', 'docs/preview-formats.md', 'scripts/reel_lab.py', 'scripts/dataset_library.py', 'docs/ui-copy.md'),
        f'Reel_Static_Preview_{release}.zip': ('index.html', 'assets/data/video-index.v2.json', 'README.txt'),
        f'Reel_Offline_Preview_{release}.zip': ('Reel_Offline_Preview.html', 'README.txt'),
    }
    destination.mkdir(parents=True, exist_ok=True)
    for filename, required in products.items():
        path = destination / filename
        with ZipFile(path, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
            if filename.startswith('Reel_Production_'):
                add_tree(archive, ROOT, EXCLUDED)
            elif filename.startswith('Reel_Static_'):
                add_tree(archive, dist)
                archive.writestr('README.txt', STATIC_GUIDE)
            else:
                archive.write(portable, 'Reel_Offline_Preview.html')
                archive.writestr('README.txt', OFFLINE_GUIDE)
        with ZipFile(path) as archive:
            failed = archive.testzip()
            if failed or not set(required).issubset(archive.namelist()):
                raise ValueError(f'ZIP verification failed: {path.name}, {failed}')
        print(f'{path.name} ({path.stat().st_size:,} bytes)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('release')
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    if not re.fullmatch(r'r[1-9][0-9]*', args.release):
        parser.error('release must be the letter r followed by digits')
    resolved = args.destination.resolve()
    if resolved == ROOT or ROOT in resolved.parents:
        parser.error('destination must be outside the source tree')
    package(resolved, args.release)
