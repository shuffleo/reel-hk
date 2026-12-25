const corrections = new Map([
  ['信互助網路', '互助網路'],
  ['信互助網絡', '互助網路'],
  ['信鄰里關係', '倫理關係'],
  ['信倫理關係', '倫理關係'],
  ['信倫理關系', '倫理關係'],
]);

// IDs and indexed texts stay stable. These are editorial display aliases.
export const displayArchiveLabel = (word) => corrections.get(word) ?? word;
export function archiveLabelAliases(word) {
  const display = displayArchiveLabel(word);
  return [display, ...[...corrections].filter(([, alias]) => alias === display).map(([source]) => source)];
}

export function displayArchiveTitle(title) {
  for (const [original, replacement] of corrections) {
    title = title.replaceAll(original, replacement);
  }
  return title;
}

export function archivePreviewTitle(record, customCollection = false) {
  if (customCollection) return record.title || record.label || '';
  const words = [...new Set((record.labels?.length ? record.labels : [record.label])
    .filter(Boolean).map(word => displayArchiveLabel(word.trim())).filter(Boolean))];
  if (words.length) return `最油麻地的${words.join('、')}。`;
  return record.title && record.title !== record.id ? displayArchiveTitle(record.title) : '';
}
