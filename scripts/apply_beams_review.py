#!/usr/bin/env python3
"""Apply curator decisions from planning/beams-review.md to participant JSON."""

from __future__ import annotations

import copy
import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
BEAMS_CODES = {"A", "B", "E", "M", "S"}
DECISION_LINE = re.compile(
    r"^- `(?P<tag>[^`]+)` → (?P<category>[BEMAS])(?: / (?P<detail>.+))?$"
)


def parse_reviewed_results(markdown: str) -> dict[str, dict[str, Any]]:
    """Parse the three curator decision sections into tag-keyed decisions."""
    if "# Reviewed Results" not in markdown:
        raise ValueError("missing '# Reviewed Results' section")
    section = markdown.split("# Reviewed Results", 1)[1]
    decisions: dict[str, dict[str, Any]] = {}
    kind: str | None = None
    for line in section.splitlines():
        stripped = line.strip()
        if stripped == "Confirm OK":
            kind = "confirm"
            continue
        if stripped == "轉 BEAMS category":
            kind = "category"
            continue
        if stripped.startswith("轉 tag"):
            kind = "tag"
            continue
        match = DECISION_LINE.match(stripped)
        if not match or kind is None:
            continue
        tag = match.group("tag")
        if tag in decisions:
            raise ValueError(f"duplicate reviewed decision for {tag}")
        detail = match.group("detail")
        label = None
        if kind == "tag":
            if not detail:
                raise ValueError(f"missing remapped label for {tag}")
            label = detail.removeprefix("轉做").strip()
            if not label:
                raise ValueError(f"missing remapped label for {tag}")
        decisions[tag] = {
            "category": match.group("category"),
            "label": label,
            "kind": kind,
        }
    if not decisions:
        raise ValueError("no reviewed decisions found")
    return decisions


def _validate_decisions(
    decisions: dict[str, dict[str, Any]], taxonomy: dict[str, Any]
) -> None:
    for tag, decision in decisions.items():
        category = decision.get("category")
        if category not in BEAMS_CODES or category not in taxonomy:
            raise ValueError(f"{tag}: invalid BEAM(S) category {category}")
        label = decision.get("label")
        if label is not None and label not in taxonomy[category].get("labels", []):
            raise ValueError(f"{tag}: label {label} is not official for {category}")


def apply_review_decisions(
    records: list[dict[str, Any]],
    decisions: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Apply reviewed categories/labels while retaining original raw tags."""
    updated = copy.deepcopy(records)
    remaining = set(decisions)
    for record in updated:
        for mapping in record.get("tagMappings", []):
            tag = mapping.get("normalizedTag")
            decision = decisions.get(tag)
            if decision is None:
                continue
            mapping["beamsCategory"] = decision["category"]
            mapping["beamsLabel"] = decision["label"]
            mapping["confidence"] = 1.0
            mapping["reviewStatus"] = "approved"
            remaining.discard(tag)
    if remaining:
        raise ValueError(
            "reviewed decisions do not match participant tags: "
            + ", ".join(sorted(remaining))
        )
    return updated


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any) -> None:
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def main() -> None:
    review = (ROOT / "planning/beams-review.md").read_text(encoding="utf-8")
    decisions = parse_reviewed_results(review)
    taxonomy = read_json(ROOT / "data/beams-taxonomy.json")
    _validate_decisions(decisions, taxonomy)
    records = read_json(ROOT / "data/participant-media.json")
    updated = apply_review_decisions(records, decisions)
    write_json(ROOT / "data/participant-media.json", updated)
    write_json(
        ROOT / "data/beams-tag-mappings.json",
        {record["id"]: record["tagMappings"] for record in updated},
    )
    print(f"Applied {len(decisions)} reviewed BEAM(S) decisions.")


if __name__ == "__main__":
    main()
