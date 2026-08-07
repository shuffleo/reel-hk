#!/usr/bin/env python3
"""Upload only indexed WebM derivatives to Cloudflare R2."""

from __future__ import annotations

import argparse
import json
import subprocess
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_records() -> list[dict]:
    paths = [
        ROOT / "site/assets/data/ai-videos.json",
        ROOT / "data/participant-media.json",
    ]
    records = []
    for path in paths:
        records.extend(json.loads(path.read_text(encoding="utf-8")))
    return records


def select_upload_ids(
    conversion: list[dict],
    requested_ids: list[str] | None = None,
    changed_only: bool = False,
) -> set[str] | None:
    selected = set(requested_ids or [])
    if changed_only:
        selected.update(
            item["id"] for item in conversion if item["status"] == "converted"
        )
        return selected
    return selected or None


def build_upload_jobs(
    records: list[dict], selected_ids: set[str] | None = None
) -> list[tuple[Path, str]]:
    jobs = []
    for record in records:
        if selected_ids is not None and record["id"] not in selected_ids:
            continue
        local = ROOT / record["localWebm"]
        key = record["r2Key"]
        if local.suffix != ".webm" or not key.endswith(".webm"):
            raise ValueError(f"{record['id']}: refusing non-WebM upload")
        jobs.append((local, key))
    return jobs


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--changed-only", action="store_true")
    parser.add_argument("--ids", nargs="+")
    args = parser.parse_args()
    conversion = []
    if args.changed_only:
        conversion_path = ROOT / "data/manifests/conversion.json"
        conversion = json.loads(conversion_path.read_text(encoding="utf-8"))
    selected_ids = select_upload_ids(conversion, args.ids, args.changed_only)
    jobs = build_upload_jobs(load_records(), selected_ids)
    if not jobs:
        print("No WebM objects selected for upload.")
        return
    missing = [str(path) for path, _ in jobs if not path.is_file()]
    if missing:
        raise FileNotFoundError(f"{len(missing)} WebMs missing; first: {missing[0]}")
    if args.dry_run:
        print(f"Upload dry run passed for {len(jobs)} WebM objects.")
        return
    npx = Path("/opt/homebrew/bin/npx")
    if not npx.exists():
        resolved = shutil.which("npx")
        if not resolved:
            raise FileNotFoundError("npx is required")
        npx = Path(resolved)
    for index, (path, key) in enumerate(jobs, start=1):
        subprocess.run(
            [
                str(npx),
                "wrangler",
                "r2",
                "object",
                "put",
                f"{args.bucket}/{key}",
                "--file",
                str(path),
                "--content-type",
                "video/webm",
                "--cache-control",
                "public, max-age=31536000, immutable",
                "--remote",
            ],
            cwd=ROOT,
            check=True,
        )
        print(f"[{index}/{len(jobs)}] {key}", flush=True)


if __name__ == "__main__":
    main()
