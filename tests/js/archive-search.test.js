import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createArchiveSearch } from "../../app/archive-search.js";
import { archivePreviewTitle, displayArchiveLabel } from "../../site/assets/js/archive-labels.js";

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const data = "../../site/assets/data/";
const records = read(data + "label-index.v1.json");
const videos = read(data + "video-index.v2.json");
const labels = records.map(label => ({ ...label, text: displayArchiveLabel(label.text) }));
const byId = new Map(videos.map(clip => [clip.id, clip]));
const groups = [..."BEAMS"].map(code => ({
  code,
  rows: labels.filter(label => label.categoryCode === code).map(label => ({
    label,
    clips: label.matchingVideoIds.map(id => byId.get(id)),
  })),
}));
const search = createArchiveSearch(labels, archivePreviewTitle);
const ids = result => [...new Set(result.flatMap(group =>
  group.rows.flatMap(row => row.clips.map(clip => clip.id))))].sort();

test("the published label catalog translates every clip tag", () => {
  const translations = read("../../data/archive-label-translations.en.json");
  assert.deepEqual(Object.fromEntries(records.map(row => [row.text, row.textEn])), translations);
  const englishByLabel = new Map(records.map(row => [row.text, row.textEn]));
  for (const clip of videos) {
    for (const tag of [clip.label, ...clip.labels, ...clip.tags]) {
      assert.match(englishByLabel.get(tag), /[A-Za-z]/, `translation for ${clip.id}: ${tag}`);
    }
  }
});

test("matches English and Chinese equivalently, irrespective of displayed text", () => {
  const expected = ids(search(groups, "雕塑"));
  assert.ok(expected.includes("gai0001"));
  assert.deepEqual(ids(search(groups, "  ＳＣＵＬＰＴＵＲＥ  ")), expected);
  assert.deepEqual(ids(search(groups, "雕塑、ScULpTuRe")), expected);
  assert.ok(ids(search(groups, "mutual aid networks")).length);
  assert.deepEqual(ids(search(groups, "mutual aid networks")), ids(search(groups, "互助網路")));
  assert.deepEqual(ids(search(groups, "neighbourhood relationships")), ids(search(groups, "信鄰里關係")));
  assert.deepEqual(ids(search(groups, "倫理關係")), ids(search(groups, "信鄰里關係")));
});

test("finds small typos only when exact matches are unavailable", () => {
  const expected = ids(search(groups, "Sculpture"));
  assert.deepEqual(ids(search(groups, "scultpure")), expected);
  assert.deepEqual(ids(search(groups, "雕塑 scultpure")), expected);
  assert.deepEqual(ids(search(groups, "書法")), ids(search(groups, "Calligrapy")));
  assert.deepEqual(ids(search(groups, "竹棚假")), ids(search(groups, "竹棚")));
  assert.deepEqual(search(groups, "no such label exists"), []);
  assert.deepEqual(search(groups, "雕朔"), []);
});

test("keeps supplied group filters and custom labels without translations", () => {
  const localClip = { id: "local1", title: "Mong Kok", labels: ["集市"] };
  const localLabel = { id: "local-label", text: "集市", matchingVideoIds: [localClip.id] };
  const localGroups = [{ code: "M", rows: [{ label: localLabel, clips: [localClip] }] }];
  const localSearch = createArchiveSearch([localLabel], clip => clip.title);
  assert.deepEqual(localSearch(localGroups, "、 "), localGroups);
  assert.deepEqual(ids(localSearch(localGroups, "MONG、集市")), ["local1"]);
  assert.deepEqual(localSearch(localGroups, "雕塑"), []);
  const restricted = search(groups.filter(group => group.code === "B"), "Sculpture");
  assert.deepEqual(restricted.map(group => group.code), ["B"]);
  assert.deepEqual(ids(restricted), ["pev0005"]);
});
