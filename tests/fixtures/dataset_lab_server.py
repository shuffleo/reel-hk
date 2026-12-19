"""Local integration fixture with real uploads, media, and storage."""
import os
import subprocess
import sys
from pathlib import Path

import uvicorn
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from analysis_lab import create_app, model_hashes


def fake_inference(_settings):
    return lambda _frame: {
        "ram": {"tags": [], "zh": []},
        "grounding": [],
        "places": [{"scene": "street", "probability": .85}],
    }


if __name__ == "__main__":
    root = Path(sys.argv[1])
    models = root / "models"
    media = root / "media"
    if not media.exists():
        media.mkdir()
        for name in model_hashes({"places"}):
            path = models / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch()
        exif = Image.Exif()
        exif[315] = "Private author"
        image = Image.new("RGB", (96, 144), (120, 90, 70))
        image.save(media / "01-private-still.jpg", exif=exif)
        subprocess.run([
            "ffmpeg", "-nostdin", "-loglevel", "error",
            "-f", "lavfi", "-i", "testsrc2=size=96x144:rate=15",
            "-f", "lavfi", "-i", "sine=frequency=500:sample_rate=48000",
            "-t", "1", "-c:v", "libvpx-vp9", "-c:a", "libopus",
            "-metadata", "title=Private title", str(media / "02-private-clip.webm"),
        ], check=True)
    uvicorn.run(
        create_app(
            models=models, datasets=root / "library",
            owner_token=os.environ["REEL_OWNER_TOKEN"], infer_factory=fake_inference,
        ),
        host="127.0.0.1", port=int(sys.argv[2]),
    )
