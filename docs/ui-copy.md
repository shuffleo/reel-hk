# Edit the English and Traditional Chinese copy

## Edit a spreadsheet

From the extracted production source, run these commands with Python 3.12.

```bash
python scripts/export_translation_review.py Reel_UI_Copy.csv
```

Open the CSV in Excel, Numbers, Google Sheets or a text editor. Filter by **Page / UI** to review an area. Edit **English** and **繁體中文**. Keep the `Key` column, headers and placeholders such as `{count}` and `{name}` intact. Export as UTF-8 CSV. You can keep just the rows you edited if you preserve the headers.

```bash
python scripts/export_translation_review.py --apply Reel_UI_Copy.csv --check
python scripts/export_translation_review.py --apply Reel_UI_Copy.csv
npm run build
```

The first command validates the spreadsheet without changing files. The second updates the source copy. Review the file changes before rebuilding a preview.

## Edit JSON directly

| Copy | Files |
| --- | --- |
| Buttons, tooltips, menu items, status messages | [en.json](../app/locales/en.json) and [zh-Hant.json](../app/locales/zh-Hant.json) |
| About, FAQ and reading list | [archive.json](../app/locales/archive.json) |
| Landing route titles and paragraphs | [journey.json](../app/journey.json) and [journey.zh-Hant.json](../app/locales/journey.zh-Hant.json) |
| Map marker labels | [map-stops.json](../app/map-stops.json) |

Change the values only. Keep route IDs and point coordinates intact for copy-only edits. Use `\n` for a line break in JSON. Video titles and dataset labels belong to their respective collections and are edited through the dataset workflow. Repo URLs and linked resources are configuration or editorial links, so update those directly in their source files.
