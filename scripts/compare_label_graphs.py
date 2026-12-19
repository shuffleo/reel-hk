#!/usr/bin/env python3
"""Compare pinned multilingual embedding neighbours with an association release."""

from __future__ import annotations

import argparse
from collections import Counter
import csv
from pathlib import Path
import re
import unicodedata

try:
    from scripts.build_label_index import MODEL_CANDIDATES, ROOT, load_text_encoder, read_json, write_json
except ModuleNotFoundError:
    from build_label_index import MODEL_CANDIDATES, ROOT, load_text_encoder, read_json, write_json

LANGUAGE = re.compile(r"[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*")
RUNTIME = ROOT / "site/assets/data"
CORRECTIONS = {
    "信互助網路": "互助網路", "信互助網絡": "互助網路",
    "信鄰里關係": "倫理關係", "信倫理關係": "倫理關係", "信倫理關系": "倫理關係",
}


def normalize(value: str) -> str:
    return " ".join(unicodedata.normalize("NFC", value).casefold().split())


def label_forms(row, language, default_language):
    literal = row["text"]
    tagged = row.get("language", default_language).lower()
    forms = [literal, CORRECTIONS.get(literal, literal)] if tagged == language else []
    return sorted({normalize(word) for word in [*forms, *row.get("forms", {}).get(language, [])] if word.strip()})


def read_counts(path: Path, names, aliases):
    counts, totals, covered = Counter(), Counter(), set()
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle, delimiter="\t" if path.suffix == ".tsv" else ",")
        cue, response, quantity = names
        if not set(names) <= set(reader.fieldnames or ()):
            raise ValueError(f"Expected columns {', '.join(names)} in {path.name}")
        for row in reader:
            a = aliases.get(normalize(row[cue]))
            if a is None:
                continue
            count = int(row[quantity])
            if count < 0:
                raise ValueError(f"Negative count at row {reader.line_num}")
            b = aliases.get(normalize(row[response]))
            totals[a] += count
            covered.add(a)
            if b is not None and a != b and count:
                counts[a, b] += count
    return counts, totals, covered


def audit_association(catalog, language, default_language, path, fields, source, release):
    aliases = {}
    for row in catalog:
        for value in label_forms(row, language, default_language):
            aliases.setdefault(value, set()).add(row["id"])
    ambiguous = {form: sorted(ids) for form, ids in aliases.items() if len(ids) > 1}
    unique = {word: next(iter(ids)) for word, ids in aliases.items() if len(ids) == 1}
    counts, totals, covered = read_counts(path, fields, unique)
    edges = [
        {"sourceId": a, "targetId": b, "weight": count / totals[a], "count": count, "total": totals[a]}
        for (a, b), count in sorted(counts.items())
    ]
    return ({
        "version": 1, "source": source, "release": release, "language": language,
        "directed": True, "edges": edges,
    }, {
        "matchingCues": sorted(covered), "ambiguousForms": ambiguous,
        "catalogSize": len(catalog),
        "labelsWithoutCue": sorted(row["id"] for row in catalog if row["id"] not in covered),
    })


def top_edges(edges, *, directed=False):
    result = {}
    for row in edges:
        a, b = row["sourceId"], row["targetId"]
        score = row.get("similarity", row.get("weight"))
        result.setdefault(a, []).append({"id": b, "score": score})
        if not directed:
            result.setdefault(b, []).append({"id": a, "score": score})
    return {key: sorted(items, key=lambda item: (-item["score"], item["id"]))[:5]
            for key, items in result.items()}


def overlap_edges(catalog):
    clips = {row["id"]: set(row.get("matchingVideoIds", [])) for row in catalog}
    ids = list(clips)
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            if shared := clips[a] & clips[b]:
                yield {"sourceId": a, "targetId": b, "similarity": len(shared) / len(clips[a] | clips[b])}


def model_edges(catalog, model_key):
    encoder, provenance = load_text_encoder(model_key)
    vectors = encoder([f"{row['text']} — {row['gloss']}" if row.get("gloss") else row['text']
                       for row in catalog])
    edges = []
    for i, source in enumerate(catalog):
        for j, destination in enumerate(catalog[i + 1:], i + 1):
            cosine = sum(a * b for a, b in zip(vectors[i], vectors[j], strict=True))
            edges.append({"sourceId": source["id"], "targetId": destination["id"],
                          "similarity": max(-1., min(1., cosine))})
    return edges, provenance


def read_catalog(path, aliases_path, default_language):
    catalog = read_json(path)
    if not isinstance(catalog, list):
        raise ValueError("The label catalog must be a JSON array")
    aliases = read_json(aliases_path) if aliases_path else {}
    by_id = {row["id"]: row for row in catalog}
    if len(by_id) != len(catalog) or set(aliases) - set(by_id):
        raise ValueError("Catalog IDs must be unique and aliases must refer to existing IDs")
    for row in catalog:
        if not row["text"].strip() or not LANGUAGE.fullmatch(row.get("language", default_language)):
            raise ValueError(f"Empty display text or invalid language for {row['id']}")
        forms = {**row.get("forms", {}), **aliases.get(row["id"], {})}
        if any(not LANGUAGE.fullmatch(key) or not isinstance(items, list)
               or any(not isinstance(item, str) for item in items) for key, items in forms.items()):
            raise ValueError(f"Invalid forms for {row['id']}")
        row["forms"] = {code.lower(): words for code, words in forms.items()}
    return catalog


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--labels", type=Path, default=RUNTIME / "label-index.v1.json")
    parser.add_argument("--aliases", type=Path, help="JSON mapping stable label IDs to reviewed BCP 47 aliases")
    parser.add_argument("--default-label-language", default="zh-Hant")
    parser.add_argument("--model", choices=MODEL_CANDIDATES, action="append", default=[])
    parser.add_argument("--semantic-edges", type=Path, help="Reuse a published embedding graph")
    parser.add_argument("--association", type=Path, help="Local CSV or TSV of directional counts")
    parser.add_argument("--association-language", help="BCP 47 language/script tag for this release")
    parser.add_argument("--source", help="Association dataset name")
    parser.add_argument("--release", help="Version/date plus response convention, such as R1")
    parser.add_argument("--columns", nargs=3, default=["cue", "response", "count"],
                        metavar=("CUE", "RESPONSE", "COUNT"))
    parser.add_argument("--graph-out", type=Path, help="Optional opt-in browser sidecar for a publishable source")
    parser.add_argument("--out", required=True, type=Path, help="Private comparison report")
    args = parser.parse_args()
    if not LANGUAGE.fullmatch(args.default_label_language):
        parser.error("--default-label-language needs a BCP 47 language tag")
    if args.association and not (args.source and args.release and
                                 LANGUAGE.fullmatch(args.association_language or "")):
        parser.error("--association requires --source, --release and --association-language")
    if args.graph_out and not args.association:
        parser.error("--graph-out needs --association")

    default_language = args.default_label_language.lower()
    catalog = read_catalog(args.labels, args.aliases, default_language)
    valid_ids = {row["id"] for row in catalog}
    semantic = {}
    existing = args.semantic_edges or (
        RUNTIME / "label-similarity-edges.v1.json" if args.labels.resolve() == RUNTIME / "label-index.v1.json" else None
    )
    if existing:
        indexed = read_json(existing)
        edges = [row for row in indexed["edges"] if row["sourceId"] in valid_ids and row["targetId"] in valid_ids]
        semantic["published"] = {"version": indexed.get("vectorSpaceVersion"), "neighbors": top_edges(edges)}
    for key in dict.fromkeys(args.model):
        edges, provenance = model_edges(catalog, key)
        semantic[key] = {"model": provenance, "neighbors": top_edges(edges)}

    association, coverage = None, None
    if args.association:
        association, coverage = audit_association(
            catalog, args.association_language.lower(), default_language, args.association,
            args.columns, args.source, args.release,
        )
        if args.graph_out:
            write_json(args.graph_out, association)
    write_json(args.out, {
        "version": 1, "labels": [{"id": row["id"], "text": row["text"],
                                    "language": row.get("language", default_language)} for row in catalog],
        "semantic": semantic, "cooccurrence": top_edges(overlap_edges(catalog)),
        "coverage": coverage, "association": association,
        "associationNeighbors": top_edges((association or {}).get("edges", []), directed=True),
    })
    print(f"{len(catalog)} labels · {len(association['edges']) if association else 0} directional edges")


if __name__ == "__main__":
    main()
