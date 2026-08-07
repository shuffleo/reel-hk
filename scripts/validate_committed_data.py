#!/usr/bin/env python3
"""Validate committed metadata without requiring ignored local media."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAFE_ID = re.compile(r"^[a-z0-9]+$")
SAFE_R2_KEY = re.compile(
    r"^(?:ai|participants/[a-z0-9-]+)/[a-z0-9]+\.webm$"
)


def load(path: str):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def main() -> None:
    ai = load("site/assets/data/ai-videos.json")
    participants = load("data/participant-media.json")
    taxonomy = load("data/beams-taxonomy.json")
    assert len(ai) == 140, f"expected 140 AI records, found {len(ai)}"
    assert len(participants) == 60, f"expected 60 participant records, found {len(participants)}"
    assert set(taxonomy) == {"A", "B", "E", "M", "S"}
    assert sum(len(value["labels"]) for value in taxonomy.values()) == 35

    records = ai + participants
    ids = [record["id"] for record in records]
    assert len(ids) == len(set(ids)), "duplicate asset IDs"
    for record in records:
        assert SAFE_ID.fullmatch(record["id"]), f"unsafe ID: {record['id']}"
        assert SAFE_R2_KEY.fullmatch(record["r2Key"]), (
            f"unsafe R2 key: {record['r2Key']}"
        )
        assert re.fullmatch(r"[a-f0-9]{64}", record["original"]["sha256"])
    for record in ai:
        assert len(record["coordinates"]) == 3
        assert (ROOT / "site" / record["thumbnail"]).is_file(), (
            f"missing thumbnail: {record['thumbnail']}"
        )
    print("Committed JSON and thumbnails are valid.")


if __name__ == "__main__":
    main()
