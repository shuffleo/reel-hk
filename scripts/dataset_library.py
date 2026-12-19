"""Single-owner dataset storage and immutable, read-only publications."""
from __future__ import annotations

import asyncio
import json
import shutil
import sqlite3
import subprocess
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import UUID, uuid4
from typing import Literal

from fastapi import HTTPException, Request
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from pydantic import BaseModel, Field, model_validator

from lab_media import IMAGES, VIDEOS, MAX_DATASET, MAX_FILES, MAX_ITEM, Media, write_upload
from machine_labels import keyframes


class SavedFile(Media):
    source: Literal['Human', 'AI'] = 'Human'
    group: Literal['B', 'E', 'A', 'M', 'S'] = 'E'
    terms: str = Field(default='', max_length=500)


class SaveDataset(BaseModel):
    title: str = Field(min_length=1, max_length=100, pattern=r'\S')
    files: list[SavedFile] = Field(min_length=1, max_length=MAX_FILES)

    @model_validator(mode='after')
    def check_size(self):
        if sum(file.size for file in self.files) > MAX_DATASET:
            raise ValueError('Dataset exceeds 300 MiB')
        return self


class PublicItem(BaseModel):
    slot: int = Field(ge=0, lt=MAX_FILES)
    title: str = Field(min_length=1, max_length=100, pattern=r'\S')
    terms: str = Field(default='', max_length=500)


class PublishDataset(BaseModel):
    title: str = Field(min_length=1, max_length=100, pattern=r'\S')
    items: list[PublicItem] = Field(min_length=1, max_length=MAX_FILES)


def make_public_media(source: Path, suffix: str, target: Path, number: int):
    """Create a metadata-free JPEG and, for moving images, a silent WebM."""
    thumbnail = target / f'{number}.jpg'
    if suffix in IMAGES:
        with Image.open(source, formats=[IMAGES[suffix]]) as image:
            if image.width * image.height > 30_000_000:
                raise ValueError('Image exceeds 30 megapixels')
            frame = ImageOps.exif_transpose(image).convert('RGB')
        # Copy only pixels. Pillow can otherwise retain EXIF from the source.
        clean = Image.new('RGB', frame.size)
        clean.paste(frame)
        clean.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
        clean.save(thumbnail, quality=88)
        return False

    frames = keyframes(source, 1, demuxer=VIDEOS[suffix], max_duration=600, max_edge=1280)
    try:
        _, frame = next(frames)
    except StopIteration:
        raise ValueError('No usable frame') from None
    finally:
        frames.close()
    frame.convert('RGB').save(thumbnail, quality=88)
    clip = target / f'{number}.webm'
    subprocess.run([
        'ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error',
        '-protocol_whitelist', 'file,pipe', '-f', VIDEOS[suffix], '-i', str(source),
        '-t', '600', '-map', '0:v:0', '-map_metadata', '-1', '-map_chapters', '-1',
        '-metadata:s:v:0', 'title=', '-an', '-sn', '-dn',
        '-vf', 'scale=1280:1280:force_original_aspect_ratio=decrease:force_divisible_by=2',
        '-c:v', 'libvpx-vp9', '-b:v', '650k', '-maxrate', '850k', '-bufsize', '1700k',
        '-deadline', 'good', '-cpu-used', '5', '-threads', '2', str(clip),
    ], check=True, timeout=600, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    if clip.stat().st_size > MAX_ITEM:
        raise ValueError('Published video exceeds the media limit')
    return True


class DatasetLibrary:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.originals = self.root / 'originals'
        self.public = self.root / 'published'
        self.originals.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.public.mkdir(exist_ok=True, mode=0o700)
        self.uploads = set()
        self.publishing = set()
        with self.db() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS datasets (
                    id TEXT PRIMARY KEY, title TEXT NOT NULL, files TEXT NOT NULL,
                    created TEXT NOT NULL, ready INTEGER NOT NULL DEFAULT 0,
                    report TEXT
                );
                CREATE TABLE IF NOT EXISTS publications (
                    id TEXT PRIMARY KEY, dataset_id TEXT NOT NULL, manifest TEXT NOT NULL
                );
            ''')

    @contextmanager
    def db(self):
        connection = sqlite3.connect(self.root / 'library.sqlite3')
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def dataset(self, dataset_id, *, ready=True):
        with self.db() as db:
            row = db.execute('SELECT * FROM datasets WHERE id=?', (str(dataset_id),)).fetchone()
        if row is None or (ready and not row['ready']):
            raise HTTPException(404, 'Dataset not found')
        return row

    def manifest(self, row):
        return {
            'id': row['id'], 'title': row['title'], 'created': row['created'],
            'files': json.loads(row['files']),
            'report': json.loads(row['report']) if row['report'] else None,
        }

    def paths(self, row):
        return [self.originals / row['id'] / str(i) for i, _ in enumerate(json.loads(row['files']))]

    def save_report(self, dataset_id, report):
        with self.db() as db:
            db.execute('UPDATE datasets SET report=? WHERE id=?', (json.dumps(report), str(dataset_id)))

    def publication(self, pub_id):
        with self.db() as db:
            row = db.execute('SELECT manifest FROM publications WHERE id=?', (str(pub_id),)).fetchone()
        if row is None:
            raise HTTPException(404, 'Publication not found')
        return json.loads(row['manifest'])

    def prepare_publication(self, row, settings, pub_id):
        files = json.loads(row['files'])
        with TemporaryDirectory(dir=self.root, prefix='publishing-') as pending:
            assets = Path(pending) / 'assets'
            assets.mkdir()
            items = []
            for index, item in enumerate(settings.items):
                original = self.originals / row['id'] / str(item.slot)
                video = make_public_media(original, Path(files[item.slot]['name']).suffix.lower(), assets, index)
                items.append({
                    'id': f'record-{index + 1}', 'title': item.title.strip(), 'video': video,
                    'source': files[item.slot]['source'], 'group': files[item.slot]['group'],
                    'terms': item.terms.strip(),
                })
            manifest = {'id': pub_id, 'title': settings.title.strip(), 'items': items}
            destination = self.public / pub_id
            assets.rename(destination)
            try:
                with self.db() as db:
                    db.execute('INSERT INTO publications VALUES (?,?,?)',
                               (pub_id, row['id'], json.dumps(manifest)))
            except Exception:
                shutil.rmtree(destination)
                raise
            return manifest

    def register(self, app, authorize, in_use):
        owner = '/api/lab/datasets'
        public = '/api/lab/publications'

        @app.post(owner, status_code=201)
        def create(settings: SaveDataset, request: Request):
            authorize(request)
            dataset_id = str(uuid4())
            (self.originals / dataset_id).mkdir(mode=0o700)
            try:
                with self.db() as db:
                    db.execute('INSERT INTO datasets(id,title,files,created) VALUES (?,?,?,?)',
                               (dataset_id, settings.title.strip(), json.dumps(settings.model_dump()['files']),
                                datetime.now(timezone.utc).isoformat()))
            except Exception:
                (self.originals / dataset_id).rmdir()
                raise
            return {'id': dataset_id}

        @app.get(owner)
        def list_saved(request: Request):
            authorize(request)
            with self.db() as db:
                return [dict(row) for row in db.execute(
                    'SELECT id,title,created,ready FROM datasets ORDER BY created DESC')]

        @app.put(owner+'/{dataset_id}/files/{slot}', status_code=204)
        async def upload(dataset_id: UUID, slot: int, request: Request):
            authorize(request)
            row = self.dataset(dataset_id, ready=False)
            files = json.loads(row['files'])
            if not 0 <= slot < len(files):
                raise HTTPException(404, 'File slot not found')
            target = self.originals / row['id'] / str(slot)
            key = (row['id'], slot)
            if row['ready'] or target.exists() or key in self.uploads:
                raise HTTPException(409, 'File slot is unavailable')
            self.uploads.add(key)
            pending = target.with_name(f'.{slot}-{uuid4()}')
            try:
                await write_upload(request, pending, files[slot]['size'])
                pending.replace(target)
            finally:
                pending.unlink(missing_ok=True)
                self.uploads.discard(key)

        @app.post(owner+'/{dataset_id}/commit')
        async def commit(dataset_id: UUID, request: Request):
            authorize(request)
            row = self.dataset(dataset_id, ready=False)
            if any(id_ == row['id'] for id_, _ in self.uploads) or not all(
                path.is_file() and path.stat().st_size == item['size']
                for path, item in zip(self.paths(row), json.loads(row['files']), strict=True)
            ):
                raise HTTPException(409, 'Finish uploading before saving')
            with self.db() as db:
                db.execute('UPDATE datasets SET ready=1 WHERE id=?', (row['id'],))
            return self.manifest(row)

        @app.get(owner+'/{dataset_id}')
        def get(dataset_id: UUID, request: Request):
            authorize(request)
            return self.manifest(self.dataset(dataset_id))

        @app.get(owner+'/{dataset_id}/files/{slot}')
        def get_file(dataset_id: UUID, slot: int, request: Request):
            authorize(request)
            row = self.dataset(dataset_id)
            paths = self.paths(row)
            if not 0 <= slot < len(paths) or not paths[slot].is_file():
                raise HTTPException(404, 'File not found')
            return FileResponse(paths[slot], media_type='application/octet-stream',
                                headers={'Cache-Control': 'no-store'})

        @app.delete(owner+'/{dataset_id}', status_code=204)
        async def delete(dataset_id: UUID, request: Request):
            authorize(request)
            row = self.dataset(dataset_id, ready=False)
            if row['id'] in self.publishing or in_use(dataset_id) or any(id_ == row['id'] for id_, _ in self.uploads):
                raise HTTPException(409, 'Dataset is in use')
            with self.db() as db:
                db.execute('DELETE FROM datasets WHERE id=?', (row['id'],))
            shutil.rmtree(self.originals / row['id'], ignore_errors=True)

        @app.post(owner+'/{dataset_id}/publications', status_code=201)
        async def publish(dataset_id: UUID, settings: PublishDataset, request: Request):
            authorize(request)
            row = self.dataset(dataset_id)
            slots = {item.slot for item in settings.items}
            if len(slots) != len(settings.items) or max(slots) >= len(json.loads(row['files'])):
                raise HTTPException(422, 'Choose different items from this dataset')
            if self.publishing:
                raise HTTPException(409, 'A publication is already being prepared')
            self.publishing.add(row['id'])
            task = asyncio.create_task(asyncio.to_thread(
                self.prepare_publication, row, settings, str(uuid4())))
            def finished(_):
                self.publishing.discard(row['id'])
                if not task.cancelled():
                    task.exception()
            task.add_done_callback(finished)
            try:
                return await asyncio.shield(task)
            except (ValueError, OSError, subprocess.SubprocessError):
                raise HTTPException(422, 'A selected file could not be prepared for publication') from None

        @app.get('/api/lab/owner/publications')
        def list_publications(request: Request):
            authorize(request)
            with self.db() as db:
                return [json.loads(row['manifest']) for row in db.execute(
                    'SELECT manifest FROM publications ORDER BY rowid DESC')]

        @app.delete('/api/lab/owner/publications/{pub_id}', status_code=204)
        def unpublish(pub_id: UUID, request: Request):
            authorize(request)
            self.publication(pub_id)
            with self.db() as db:
                db.execute('DELETE FROM publications WHERE id=?', (str(pub_id),))
            shutil.rmtree(self.public / str(pub_id), ignore_errors=True)

        @app.get(public+'/{pub_id}')
        def get_publication(pub_id: UUID):
            return self.publication(pub_id)

        @app.get(public+'/{pub_id}/media/{slot}/{kind}')
        def public_media(pub_id: UUID, slot: int, kind: Literal['thumbnail', 'video']):
            manifest = self.publication(pub_id)
            if not 0 <= slot < len(manifest['items']) or (kind == 'video' and not manifest['items'][slot]['video']):
                raise HTTPException(404, 'Media not found')
            ext = 'webm' if kind == 'video' else 'jpg'
            media_type = 'video/webm' if kind == 'video' else 'image/jpeg'
            return FileResponse(self.public / str(pub_id) / f'{slot}.{ext}', media_type=media_type,
                                headers={'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'})
