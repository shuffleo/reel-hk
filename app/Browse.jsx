import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { IndexLayout, useGroups } from "./BeamsIndex";
import { useI18n } from "./i18n";
import { createArchiveSearch } from "./archive-search";
import { archivePreviewTitle } from "../site/assets/js/archive-labels";

export default function Browse({ db, filtered, muted, tilt, onOpen }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const groups = useGroups(db, filtered);
  const titles = useMemo(() => new Map(db.videos.map(clip =>
    [clip.id, archivePreviewTitle(clip, db.local)])), [db]);
  const search = useMemo(() => createArchiveSearch(db.labels, clip => titles.get(clip.id)), [db.labels, titles]);
  const results = useMemo(() => search(groups, query), [search, groups, query]);
  return (
    <div className="archive-search">
      <label className="browse-field">
        <Search size={17} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder={t("browse.placeholder")} aria-label={t("browse.placeholder")} />
      </label>
      {results.length
        ? <IndexLayout groups={results} titleFor={clip => titles.get(clip.id)}
            muted={muted} tilt={tilt} onOpen={onOpen} panel query={query} />
        : <p className="browse-empty" role="status">{t("browse.noResults")}</p>}
    </div>
  );
}
