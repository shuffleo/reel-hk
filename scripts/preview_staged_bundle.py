#!/usr/bin/env python3
"""Serve a non-promoted runtime selection for local browser review."""

from __future__ import annotations

import argparse
import signal
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    from scripts.publish_runtime_bundle import (
        _prepare_staged_data,
        build_selection,
    )
except ModuleNotFoundError:
    from publish_runtime_bundle import _prepare_staged_data, build_selection


ROOT = Path(__file__).resolve().parent.parent


def _handle_sigterm(_signum, _frame):
    raise KeyboardInterrupt


def preview_staged_bundle(root: Path, video_method: str, label_method: str, port: int) -> None:
    signal.signal(signal.SIGTERM, _handle_sigterm)
    selection, selected_paths = build_selection(root, video_method, label_method)
    staged_data = _prepare_staged_data(root, selection, selected_paths)
    staged_site = staged_data.parent.parent
    preview_root = Path(
        tempfile.mkdtemp(
            prefix="semantic-preview-",
            dir=root / "data/manifests/staging",
        )
    )
    preview_site = preview_root / "site"
    try:
        shutil.copytree(
            root / "site",
            preview_site,
            ignore=shutil.ignore_patterns(".runtime-site-*"),
        )
        preview_data = preview_site / "assets/data"
        shutil.rmtree(preview_data)
        shutil.copytree(staged_data, preview_data)
        print(f"Serving staged {video_method}/{label_method} selection at http://127.0.0.1:{port}")
        subprocess.run(
            [
                sys.executable,
                "-m",
                "http.server",
                str(port),
                "--directory",
                str(preview_site),
            ],
            check=False,
        )
    finally:
        shutil.rmtree(staged_site, ignore_errors=True)
        shutil.rmtree(preview_root, ignore_errors=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--video-method", choices=["t-SNE", "UMAP", "PCA"], required=True)
    parser.add_argument("--label-method", choices=["t-SNE", "UMAP", "PCA"], required=True)
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    preview_staged_bundle(
        args.root.resolve(),
        args.video_method,
        args.label_method,
        args.port,
    )


if __name__ == "__main__":
    main()
