"""Compare archive stills to matched human reference sets in existing CLIP space.

Run with the repo root as the sole argument and NumPy installed.
"""
import json
from pathlib import Path
import sys

import numpy as np


def read(root, path):
    return json.loads((root / path).read_text())


def mean_top_two(query, reference, vectors):
    scores = sorted(float(vectors[query] @ vectors[item]) for item in reference)
    return sum(scores[-2:]) / 2


def compare_keyword(keyword, rows, vectors):
    human = [r for r in rows if r["source"] == "Human" and keyword in r["labels"]]
    ai = [r for r in rows if r["source"] == "AI" and keyword in r["labels"]]
    authors = sorted({r["participantSlug"] for r in human})
    if len(human) < 5 or len(authors) < 2 or not ai:
        return None
    folds = []
    for author in authors:
        test = [r["id"] for r in human if r["participantSlug"] == author]
        reference = [r["id"] for r in human if r["participantSlug"] != author]
        if len(reference) < 2:
            continue
        human_score = np.median([mean_top_two(item, reference, vectors) for item in test])
        ai_score = np.median([mean_top_two(r["id"], reference, vectors) for r in ai])
        folds.append((float(human_score), float(ai_score)))
    if len(folds) < 2:
        return None
    human_score, ai_score = np.mean(folds, axis=0)
    return len(human), len(ai), len(folds), human_score, ai_score, ai_score-human_score


def main(root):
    rows = read(root, "site/assets/data/video-index.v2.json")
    embeddings = read(root, "data/manifests/video-embeddings-v2.json")
    taxonomy = read(root, "site/assets/data/beams-taxonomy.v1.json")
    vectors = {}
    for record in embeddings["records"]:
        vector = np.asarray(record["embedding"], dtype=np.float64)
        vectors[record["id"]] = vector / np.linalg.norm(vector)
    assert {row["id"] for row in rows} == vectors.keys()
    for group in taxonomy["groups"].values():
        for keyword in group["labels"]:
            result = compare_keyword(keyword, rows, vectors)
            if result:
                human, ai, folds, human_score, ai_score, difference = result
                print(f"{keyword}\t{human}\t{ai}\t{folds}\t{human_score:.3f}\t{ai_score:.3f}\t{difference:+.3f}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
