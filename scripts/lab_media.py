"""File declarations and streaming uploads used by Dataset Lab."""
from hashlib import sha256
from pathlib import Path

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field, field_validator

MiB = 1024 * 1024
MAX_ITEM = 100 * MiB
MAX_DATASET = 300 * MiB
MAX_FILES = 40
IMAGES = {'.jpg': 'JPEG', '.jpeg': 'JPEG', '.png': 'PNG', '.webp': 'WEBP'}
VIDEOS = {'.mov': 'mov', '.mp4': 'mov', '.m4v': 'mov', '.webm': 'matroska', '.mkv': 'matroska'}


class Media(BaseModel):
    name: str = Field(min_length=1, max_length=250)
    size: int = Field(gt=0, le=MAX_ITEM)

    @field_validator('name')
    @classmethod
    def valid_ext(cls, name):
        if any(ord(char) < 32 for char in name) or '/' in name or '\\' in name:
            raise ValueError('Supply a filename without directory components')
        if Path(name).suffix.lower() not in IMAGES | VIDEOS:
            raise ValueError('Select JPEG, PNG, WebP, MP4, MOV, M4V, MKV or WebM files')
        return name


async def write_upload(request: Request, path: Path, declared: int) -> str:
    total = 0
    digest = sha256()
    with path.open('xb') as output:
        try:
            async for chunk in request.stream():
                total += len(chunk)
                if total > declared:
                    raise HTTPException(413, 'File is larger than declared')
                output.write(chunk)
                digest.update(chunk)
            if total != declared:
                raise HTTPException(400, 'File upload incomplete')
        except BaseException:
            output.close()
            path.unlink(missing_ok=True)
            raise
    return digest.hexdigest()
