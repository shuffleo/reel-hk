"""Export or apply English and Traditional Chinese interface and editorial copy."""
import csv
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app"
LOCALES = APP / "locales"

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

UI_GROUPS = {
    "brand": "Shared / Project name",
    "action": "Shared / Actions",
    "panel": "Shared / Panels",
    "toolbar": "Explorer / Toolbar",
    "stage": "Explorer / Stage",
    "type": "Explorer / Content types",
    "mode": "Explorer / Layouts",
    "landing": "Landing",
    "beams": "Explorer / BEAMS",
    "filter": "Explorer / Filters",
    "axis": "Explorer / XY axes",
    "detail": "Record detail",
    "meta": "Records / Metadata",
    "metric": "Records / Metric help",
    "about": "About",
    "notes": "Notes",
    "lab": "Dataset Lab",
    "tune": "Developer / Tune",
}
COLUMNS = ("Page / UI", "Key", "English", "繁體中文")
PLACEHOLDER = re.compile(r"\{[a-zA-Z_][a-zA-Z0-9_]*\}")


def load_catalog():
    paths = [LOCALES / "en.json", LOCALES / "zh-Hant.json",
             LOCALES / "archive.json", APP / "journey.json",
             LOCALES / "journey.zh-Hant.json", APP / "map-stops.json"]
    documents = {path: read(path) for path in paths}
    en_path, zh_path, archive, journey, zh_journey, markers = paths
    catalog = {}

    def add(group, key, english, chinese):
        catalog[key] = (group, (english, chinese))

    def reference(path, value, prefix, access):
        if isinstance(value, str):
            yield prefix, (path, access)
        elif isinstance(value, dict):
            for key, child in value.items():
                yield from reference(path, child, f"{prefix}.{key}", (*access, key))
        elif isinstance(value, list):
            for index, child in enumerate(value):
                yield from reference(path, child, f"{prefix}.{index}", (*access, index))

    for key in dict.fromkeys((*documents[en_path], *documents[zh_path])):
        add(UI_GROUPS.get(key.split(".")[0], "Shared"), key, (en_path, (key,)), (zh_path, (key,)))
    localized_archive = [dict(reference(archive, documents[archive][lang], "archive", (lang,)))
                         for lang in ("en", "zh-Hant")]
    english_journey = dict(
        entry for index, beat in enumerate(documents[journey]) for field in ("title", "paragraphs")
        for entry in reference(journey, beat[field], f"journey.{beat['id']}.{field}", (index, field))
    )
    chinese_journey = dict(reference(zh_journey, documents[zh_journey], "journey", ()))
    for group, english, chinese in (("About / Editorial", *localized_archive),
                                    ("Landing / Walking route", english_journey, chinese_journey)):
        for key in dict.fromkeys((*english, *chinese)):
            add(group, key, english.get(key), chinese.get(key))
    for index in range(len(documents[markers])):
        add("Landing / Map markers", f"map-stop.{index}", (markers, (index, "en")), (markers, (index, "zh")))
    return documents, catalog


def field(documents, ref):
    path, access = ref
    container = documents[path]
    for part in access[:-1]:
        container = container[part]
    return container, access[-1]


def apply_review(source, documents, catalog, check):
    seen = set()
    changed = set()
    with source.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.DictReader(stream)
        if tuple(rows.fieldnames or ()) != COLUMNS:
            raise ValueError("Use the four column headers from the export.")
        for row in rows:
            key = row["Key"]
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"Row {rows.line_num} must contain four columns.")
            if key not in catalog or key in seen:
                raise ValueError(f"Unknown or repeated key on row {rows.line_num}: {key}")
            seen.add(key)
            for lang, ref in zip(COLUMNS[2:], catalog[key][1]):
                value = row[lang]
                if ref is None:
                    if value:
                        raise ValueError(f"Missing source field for {key} ({lang}).")
                    continue
                container, index = field(documents, ref)
                previous = container.get(index, "") if isinstance(container, dict) else container[index]
                if previous == value:
                    continue
                if not value.strip() or Counter(PLACEHOLDER.findall(previous)) != Counter(PLACEHOLDER.findall(value)):
                    raise ValueError(f"Keep the text and all placeholders for {key} ({lang}).")
                container[index] = value
                changed.add(ref[0])
    if not check:
        for path in sorted(changed):
            path.write_text(json.dumps(documents[path], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Checked {len(seen)} copy rows. {len(changed)} files {'would change' if check else 'updated'}.")


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, nargs="?")
    parser.add_argument("--apply", type=Path, metavar="CSV")
    parser.add_argument("--check", action="store_true", help="Validate CSV edits without changing files.")
    args = parser.parse_args()
    if bool(args.output) == bool(args.apply) or (args.check and not args.apply):
        parser.error("Specify an export path or --apply CSV [--check].")
    documents, catalog = load_catalog()
    try:
        if args.apply:
            apply_review(args.apply, documents, catalog, args.check)
        else:
            with args.output.open("w", encoding="utf-8-sig", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(COLUMNS)
                for key, (group, refs) in sorted(catalog.items(), key=lambda row: (row[1][0], row[0])):
                    copy = []
                    for ref in refs:
                        if not ref:
                            copy.append("")
                            continue
                        container, index = field(documents, ref)
                        copy.append(container.get(index, "") if isinstance(container, dict) else container[index])
                    writer.writerow((group, key, *copy))
            print(f"Exported {len(catalog)} copy rows to {args.output}")
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"{error}\n")
