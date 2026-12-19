"""Same-origin browser workspace for running the archive models on a new dataset."""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import secrets
import subprocess
import sys
import tempfile
import time
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace
from typing import Literal
from uuid import UUID, uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps
from pydantic import BaseModel, Field, field_validator, model_validator

from machine_labels import ROOT, Models, keyframes, sha, summarize

from dataset_library import DatasetLibrary
from lab_media import IMAGES, VIDEOS, MAX_DATASET, MAX_FILES, MAX_ITEM, Media, write_upload

MAX_JOBS = 8
TTL = 3600
RAM_SOURCE = 'recognize-anything-7cb804a8609e9f4b1a50b7f31436d2df40bb9481'
FILES = {'ram': ('ram.zip', 'ram.pth', 'bert/'), 'dino': ('dino/',), 'places': ('places.pth', 'categories.txt')}
LOCK = json.loads(Path(__file__).with_name('weights.lock.json').read_text())
log = logging.getLogger(__name__)


class Dataset(BaseModel):
    files: list[Media] = Field(default_factory=list, max_length=MAX_FILES)
    sample: bool = False
    dataset_id: UUID | None = None
    models: set[Literal['ram', 'dino', 'places']] = Field(min_length=1)
    frames: int = Field(default=4, ge=1, le=12)
    terms: list[str] = Field(default_factory=list, max_length=20)
    threshold: float = Field(default=.35, ge=.05, le=.95)
    text_threshold: float = Field(default=.25, ge=.05, le=.95)

    @field_validator('terms')
    @classmethod
    def validate_terms(cls, terms):
        cleaned = [term.strip().lower() for term in terms if term.strip()]
        if any(len(term) > 45 or not term.isascii() or not all(
            c.isalpha() or c.isdigit() or c in " -'" for c in term
        ) for term in cleaned):
            raise ValueError('Use short English words or phrases for object detection')
        return list(dict.fromkeys(cleaned))

    @model_validator(mode='after')
    def validate_selection(self):
        if sum((self.sample, bool(self.files), self.dataset_id is not None)) != 1:
            raise ValueError('Choose the sample, upload files or use a saved dataset')
        if sum(file.size for file in self.files) > MAX_DATASET:
            raise ValueError('Dataset exceeds 300 MiB')
        if 'dino' in self.models and 'ram' not in self.models and not self.terms:
            raise ValueError('Provide detection terms or enable RAM++')
        return self


def model_hashes(selection):
    return {name: pair[1] for name, pair in LOCK.items()
            if any(name.startswith(prefix) for model in selection for prefix in FILES[model])}


def missing_models(directory, selection):
    return [name for name in model_hashes(selection) if not (directory / name).is_file()]


def samples():
    return [
        ROOT / 'site/assets/experiments/clips/gai0001.webm',
        ROOT / 'site/assets/images/thumbnails/participants/pev0001.jpg',
    ]


def frames_for(path, suffix, count):
    if suffix in IMAGES:
        with Image.open(path, formats=[IMAGES[suffix]]) as source:
            if source.width * source.height > 30_000_000:
                raise ValueError('Image exceeds 30 megapixels')
            image = ImageOps.exif_transpose(source).convert('RGB')
            image.thumbnail((1280, 1280))
        yield dict(seekSeconds=None, width=image.width, height=image.height,
                   pixelSha256=hashlib.sha256(image.tobytes()).hexdigest()), image
    else:
        yield from keyframes(path, count, demuxer=VIDEOS[suffix], max_duration=600, max_edge=1280)


def analyse_dataset(settings, paths, directory, device, progress, infer_factory=Models):
    if 'ram' in settings.models:
        sys.path.insert(0, str(directory / RAM_SOURCE))
    try:
        infer = infer_factory(SimpleNamespace(
            selected=settings.models, terms=settings.terms, device=device, ram=directory/'ram.pth',
            bert=directory/'bert', dino=directory/'dino', places=directory/'places.pth',
            categories=directory/'categories.txt', threshold=settings.threshold,
            text_threshold=settings.text_threshold,
        ))
        if hasattr(infer, 'load'):
            infer.load()
        results = []
        for file, path in zip(settings.files, paths, strict=True):
            try:
                frames = [{**meta, **infer(image)} for meta, image in
                          frames_for(path, Path(file.name).suffix.lower(), settings.frames)]
                if not frames:
                    raise ValueError('No usable frames')
                detections = sorted({hit['phrase'] for frame in frames for hit in frame['grounding']})
                results.append(dict(name=file.name, sha256=sha(path), frames=frames,
                                    detectedObjects=detections, **summarize(frames)))
            except (ValueError, OSError, Image.DecompressionBombError, subprocess.SubprocessError) as error:
                log.info('Media analysis rejected %s: %s', path.name, error)
                results.append(dict(name=file.name, error='This file could not be decoded or exceeds the media limits.'))
            progress(len(results))
        return dict(schemaVersion=1, modelFiles=model_hashes(settings.models), device=device,
                    settings=settings.model_dump(mode='json', exclude={'files', 'dataset_id'}), files=results)
    finally:
        if 'ram' in settings.models:
            sys.path.remove(str(directory / RAM_SOURCE))


def create_app(*, models=None, dist=None, infer_factory=Models, datasets=None, owner_token=None):
    models = Path(models or os.environ.get('REEL_MODELS', ROOT/'.models')).expanduser().resolve()
    device = os.environ.get('REEL_DEVICE', 'cpu')
    if device not in {'cpu', 'cuda', 'mps'}:
        raise ValueError('REEL_DEVICE must be cpu, cuda or mps')
    datasets = datasets if datasets is not None else os.environ.get('REEL_DATASETS')
    owner_token = owner_token if owner_token is not None else os.environ.get('REEL_OWNER_TOKEN')
    if datasets and (not owner_token or len(owner_token) < 24):
        raise ValueError('REEL_DATASETS requires a unique REEL_OWNER_TOKEN of at least 24 characters')
    library = DatasetLibrary(datasets) if datasets else None
    jobs = {}
    worker = asyncio.Lock()
    routines = set()

    @asynccontextmanager
    async def lifespan(_):
        async def clean():
            while True:
                await asyncio.sleep(60)
                for job_id, job in list(jobs.items()):
                    if (job.state not in {'queued', 'running'} and not job.uploading
                            and time.monotonic() - job.updated > TTL):
                        job.storage.cleanup()
                        del jobs[job_id]
        task = asyncio.create_task(clean())
        try:
            yield
        finally:
            task.cancel()
            await asyncio.gather(task, *routines, return_exceptions=True)
            for job in jobs.values():
                job.storage.cleanup()

    app = FastAPI(title='Réel Dataset Lab', lifespan=lifespan)

    def authorize(request):
        if owner_token:
            expected = ('Bearer ' + owner_token).encode()
            presented = request.headers.get('authorization', '').encode()
            if not secrets.compare_digest(presented, expected):
                raise HTTPException(401, 'Enter the server owner token', headers={'WWW-Authenticate': 'Bearer'})

    def job_at(job_id, request):
        authorize(request)
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(404, 'Run not found or expired')
        return job

    @app.get('/api/lab')
    async def capabilities():
        return {'available': sorted(model for model in FILES
                                    if not missing_models(models, {model})),
                'sample': all(path.is_file() for path in samples()),
                'library': library is not None, 'authRequired': bool(owner_token),
                'limits': {'files': MAX_FILES, 'fileBytes': MAX_ITEM, 'datasetBytes': MAX_DATASET}}

    @app.post('/api/lab/jobs', status_code=201)
    async def create(settings: Dataset, request: Request):
        authorize(request)
        if len(jobs) >= MAX_JOBS:
            raise HTTPException(429, 'Workspace is full. Try again after a run expires.')
        missing = missing_models(models, settings.models)
        if missing:
            raise HTTPException(503, 'Selected models need setup. Run scripts/prepare_models.py first.')
        if settings.sample:
            inputs = samples()
            if not all(path.is_file() for path in inputs):
                raise HTTPException(503, 'Sample files are unavailable')
            settings.files = [Media(name=path.name, size=path.stat().st_size) for path in inputs]
        elif settings.dataset_id is not None:
            if library is None:
                raise HTTPException(404, 'Saved datasets are unavailable')
            saved = library.dataset(settings.dataset_id)
            settings.files = [Media.model_validate(entry) for entry in json.loads(saved['files'])]
            inputs = library.paths(saved)
        else:
            inputs = [None] * len(settings.files)
        job_id = uuid4()
        jobs[job_id] = SimpleNamespace(state='uploading', settings=settings, paths=inputs,
                                       storage=tempfile.TemporaryDirectory(prefix='reel-lab-'),
                                       updated=time.monotonic(), completed=0, uploading=set(), result=None)
        return {'id': job_id}

    @app.put('/api/lab/jobs/{job_id}/files/{index}', status_code=204)
    async def upload(job_id: UUID, index: int, request: Request):
        job = job_at(job_id, request)
        if not 0 <= index < len(job.paths):
            raise HTTPException(404, 'File slot not found')
        if job.state != 'uploading' or index in job.uploading or job.paths[index]:
            raise HTTPException(409, 'File slot is unavailable')
        path = Path(job.storage.name) / str(index)
        job.uploading.add(index)
        try:
            await write_upload(request, path, job.settings.files[index].size)
            job.paths[index] = path
        finally:
            job.uploading.discard(index)
            job.updated = time.monotonic()

    async def execute(job):
        async with worker:
            job.state = 'running'
            try:
                job.result = await asyncio.to_thread(
                    analyse_dataset, job.settings, job.paths, models, device,
                    lambda count: setattr(job, 'completed', count), infer_factory,
                )
                if job.settings.dataset_id is not None:
                    library.save_report(job.settings.dataset_id, job.result)
                job.state = 'complete'
            except Exception:
                log.exception('Analysis failed')
                job.state = 'failed'
            finally:
                job.updated = time.monotonic()
                job.storage.cleanup()

    @app.post('/api/lab/jobs/{job_id}/run', status_code=202)
    async def start(job_id: UUID, request: Request):
        job = job_at(job_id, request)
        if job.state != 'uploading' or any(path is None for path in job.paths):
            raise HTTPException(409, 'Wait for all uploads before starting a run')
        job.state = 'queued'
        task = asyncio.create_task(execute(job))
        routines.add(task)
        task.add_done_callback(routines.discard)
        return {'state': job.state}

    @app.delete('/api/lab/jobs/{job_id}', status_code=204)
    async def discard(job_id: UUID, request: Request):
        job = job_at(job_id, request)
        if job.state in {'queued', 'running'} or job.uploading:
            raise HTTPException(409, 'Analysis is still in progress')
        job.storage.cleanup()
        del jobs[job_id]

    @app.get('/api/lab/jobs/{job_id}')
    async def status(job_id: UUID, request: Request):
        job = job_at(job_id, request)
        return {'state': job.state, 'completed': job.completed, 'total': len(job.paths)}

    @app.get('/api/lab/jobs/{job_id}/report')
    async def report(job_id: UUID, request: Request):
        job = job_at(job_id, request)
        if job.state != 'complete':
            raise HTTPException(409, 'No completed report')
        return job.result

    if library:
        library.register(app, authorize, lambda dataset_id: any(
            job.settings.dataset_id == dataset_id and job.state in {'uploading', 'queued', 'running'}
            for job in jobs.values()
        ))

    web = Path(dist or ROOT/'dist')
    if web.is_dir():
        app.mount('/', StaticFiles(directory=web, html=True), name='site')
    return app


os.environ.setdefault('HF_HUB_OFFLINE', '1')
app = create_app()
