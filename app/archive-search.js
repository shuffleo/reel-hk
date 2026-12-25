import { distance } from "fastest-levenshtein";
import { archiveLabelAliases } from "../site/assets/js/archive-labels.js";

const normalize = (text) => text.normalize("NFKC").toLowerCase();
const words = (text) => text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const allHan = /^\p{Script=Han}+$/u;

function typoBudget(term) {
  if (allHan.test(term)) return term.length >= 3 ? 1 : 0;
  if (!/^\p{Script=Latin}+$/u.test(term)) return 0;
  return term.length >= 8 ? 2 : term.length >= 4 ? 1 : 0;
}

export function createArchiveSearch(labels, titleFor) {
  const labelsByVideo = new Map();
  for (const { matchingVideoIds, text, textEn } of labels) {
    const fields = textEn ? [...archiveLabelAliases(text), textEn] : [text];
    for (const id of matchingVideoIds) {
      if (!labelsByVideo.has(id)) labelsByVideo.set(id, []);
      labelsByVideo.get(id).push(...fields);
    }
  }
  const documents = new Map();
  function documentFor(clip) {
    if (!documents.has(clip.id)) {
      const fields = [titleFor(clip), clip.title, clip.category, clip.source,
        clip.label, ...(clip.labels ?? []), ...(labelsByVideo.get(clip.id) ?? [])];
      const text = fields.filter(Boolean).map(normalize).join(" ");
      documents.set(clip.id, { text, tokens: [...new Set(words(text))] });
    }
    return documents.get(clip.id);
  }

  return (groups, query) => {
    const terms = [...new Set(words(normalize(query)))];
    if (!terms.length) return groups;

    function filterGroups(allowTypos) {
      const accepted = new Map();
      function matches(clip) {
        if (!accepted.has(clip.id)) {
          const { text, tokens } = documentFor(clip);
          accepted.set(clip.id, terms.every(term => {
            if (text.includes(term)) return true;
            const budget = allowTypos ? typoBudget(term) : 0;
            return budget > 0 && tokens.some(token =>
              Math.abs(token.length - term.length) <= budget &&
              allHan.test(token) === allHan.test(term) &&
              distance(token, term) <= budget);
          }));
        }
        return accepted.get(clip.id);
      }

      return groups.map(group => ({
        ...group,
        rows: group.rows.map(row => ({
          ...row,
          clips: row.clips.filter(matches),
        })).filter(row => row.clips.length),
      })).filter(group => group.rows.length);
    }

    const exact = filterGroups(false);
    return exact.length || !terms.some(typoBudget) ? exact : filterGroups(true);
  };
}
