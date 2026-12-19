import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from scripts.publish_runtime_bundle import (
    build_selection,
    promote_selection,
    write_json,
)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class RuntimeBundlePublishTests(unittest.TestCase):
    def _make_root(self):
        root = Path(tempfile.mkdtemp())
        video_source = root / "data/manifests/video-embeddings-v2.json"
        label_source = root / "data/manifests/label-embeddings-v1.json"
        video_source.parent.mkdir(parents=True)
        write_json(
            video_source,
            {
                "vectorSpaceVersion": "video-v2",
                "records": [
                    {"id": "vidone", "embedding": [1.0, 0.0]},
                    {"id": "vidtwo", "embedding": [0.0, 1.0]},
                ],
            },
        )
        write_json(
            label_source,
            {
                "vectorSpaceVersion": "label-v1",
                "records": [
                    {"id": "lblone", "text": "one", "embedding": [1.0, 0.0]},
                    {"id": "lbltwo", "text": "two", "embedding": [0.0, 1.0]},
                ],
            },
        )
        projection_dir = root / "data/manifests/staging/projections"
        write_json(
            projection_dir / "video-pca-2d-v1.json",
            {
                "schemaVersion": 1,
                "projectionVersion": "projection-2d-v1",
                "space": "video",
                "vectorSpaceVersion": "video-v2",
                "sourceManifestSha256": digest(video_source),
                "method": "PCA",
                "assetCount": 2,
                "coordinates": [
                    {"id": "vidone", "coordinates": [1.0, 2.0]},
                    {"id": "vidtwo", "coordinates": [3.0, 4.0]},
                ],
            },
        )
        write_json(
            projection_dir / "label-pca-2d-v1.json",
            {
                "schemaVersion": 1,
                "projectionVersion": "projection-2d-v1",
                "space": "label",
                "vectorSpaceVersion": "label-v1",
                "sourceManifestSha256": digest(label_source),
                "method": "PCA",
                "assetCount": 2,
                "coordinates": [
                    {"id": "lblone", "coordinates": [1.0, 2.0]},
                    {"id": "lbltwo", "coordinates": [3.0, 4.0]},
                ],
            },
        )
        write_json(
            root / "data/manifests/staging/label-similarity-edges-v1.json",
            {
                "schemaVersion": 1,
                "edgeVersion": "label-cosine-edges-v1",
                "vectorSpaceVersion": "label-v1",
                "metric": "cosine",
                "sourceManifestSha256": digest(label_source),
                "edgeCount": 1,
                "edges": [
                    {
                        "sourceId": "lblone",
                        "targetId": "lbltwo",
                        "similarity": 0.0,
                    }
                ],
            },
        )
        write_json(
            root / "data/manifests/staging/video-similarity-edges-v1.json",
            {
                "schemaVersion": 1,
                "edgeVersion": "video-cosine-edges-v1",
                "space": "video",
                "vectorSpaceVersion": "video-v2",
                "metric": "cosine",
                "sourceManifestSha256": digest(video_source),
                "edgeCount": 1,
                "edges": [
                    {
                        "sourceId": "vidone",
                        "targetId": "vidtwo",
                        "similarity": 0.0,
                    }
                ],
            },
        )
        active = root / "site/assets/data"
        active.mkdir(parents=True)
        video_index = active / "video-index.v2.json"
        label_index = active / "label-index.v1.json"
        video_index.write_text("video", encoding="utf-8")
        label_index.write_text("label", encoding="utf-8")
        pixel_source = hashlib.sha256(b"pixel features").hexdigest()
        pixel_projections = {}
        for key, name in (("videoPixel2d", "video-pixel-2d-v1"), ("videoPixel3d", "video-pixel-3d-v1")):
            path = active / "projections" / f"{name}.json"
            write_json(path, {"sourceManifestSha256": pixel_source})
            pixel_projections[key] = {
                "path": path.relative_to(root / "site").as_posix(),
                "sha256": digest(path),
                "sourceManifestSha256": pixel_source,
            }
        write_json(
            active / "index-manifest.json",
            {
                "schemaVersion": 1,
                "videoIndex": "video-index.v2.json",
                "labelIndex": "label-index.v1.json",
                "videoVectorSpaceVersion": "video-v2",
                "labelVectorSpaceVersion": "label-v1",
                "selectedTextModel": "bge-m3",
                "sourceManifests": {"videoPixel": pixel_source},
                "projections": pixel_projections,
                "artifacts": {
                    "video": {
                        "path": "assets/data/video-index.v2.json",
                        "sha256": digest(video_index),
                    },
                    "label": {
                        "path": "assets/data/label-index.v1.json",
                        "sha256": digest(label_index),
                    },
                },
            },
        )
        return root

    def test_selection_is_explicit_and_promotion_replaces_the_bundle_atomically(self):
        root = self._make_root()
        try:
            selection, selected_paths = build_selection(root, "PCA", "PCA")
            self.assertEqual(selection["review"]["videoMethod"], "PCA")
            active = root / "site/assets/data"
            original = json.loads((active / "index-manifest.json").read_text())
            self.assertFalse((active / "projections/video-2d-v1.json").exists())

            promote_selection(root, selection, selected_paths)

            self.assertTrue(
                (root / "site/assets/data/projections/video-2d-v1.json").is_file()
            )
            manifest = json.loads((active / "index-manifest.json").read_text())
            self.assertEqual(
                manifest["sourceManifests"]["videoPixel"], original["sourceManifests"]["videoPixel"]
            )
            for key, spec in original["projections"].items():
                self.assertEqual(manifest["projections"][key], spec)
            self.assertEqual(
                manifest["projections"]["label2d"]["path"],
                "assets/data/projections/label-2d-v1.json",
            )
            self.assertTrue(
                (root / "data/manifests/staging/runtime-selection-v1.json").is_file()
            )
        finally:
            import shutil

            shutil.rmtree(root)


if __name__ == "__main__":
    unittest.main()
