import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GlassButton } from '@lenso/ui';
import { useReducedMotion } from 'motion/react';
import { Preview } from './Detail';
import { link } from './state';
import { useI18n } from './i18n';
import { getCategoryColor } from '../site/assets/js/label-utils';

const codes = [...'BEAMS'];

export function useGroups(db, filtered) {
  return useMemo(() => {
    const visible = new Set(filtered.videos);
    const clips = new Map(db.videos.filter(({id}) => visible.has(id)).map(row => [row.id, row]));
    const labels = new Set(filtered.labels);
    return codes.map(code => ({
      code, ...db.taxonomy[code],
      rows: db.labels.filter(row => row.categoryCode === code && labels.has(row.id))
        .map(label => ({label, clips: label.matchingVideoIds.map(id => clips.get(id)).filter(Boolean)}))
        .filter(row => row.clips.length),
    })).filter(group => group.rows.length);
  }, [db, filtered]);
}

export function GroupTitle({ group }) {
  const { language } = useI18n();
  return (
    <h2 className="beams-group-title">
      <span>{group.code}</span>
      {language === 'en' ? group.nameEn : group.nameZh}
    </h2>
  );
}

export function LabelLink({ row, onOpen, children, ...props }) {
  return (
    <a {...props} data-beams-label={row.label.id} href={link('label', row.label)}
      onClick={event => onOpen(event, 'label', row.label)}>
      {children ?? row.label.text}
    </a>
  );
}

export function IndexLayout({groups, muted, tilt, onOpen, titleFor, panel = false, query = ""}) {
  const {t, language} = useI18n();
  const [current, setCurrent] = useState(groups[0]?.code);
  const targets = useRef(new Map());
  const body = useRef(null);
  const active = groups.some(group => group.code === current) ? current : groups[0]?.code;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (panel) {
      body.current?.scrollTo({ top: 0, behavior: 'instant' });
      setCurrent(undefined);
    }
  }, [panel, query]);
  return (
    <div className="beams-index">
      <nav aria-label={t('beams.index')}>
        {groups.map(group => (
          <GlassButton key={group.code} size="sm" aria-pressed={active === group.code}
            title={group.code + " · " + (language === "en" ? group.nameEn : group.nameZh)}
            onClick={() => {
              setCurrent(group.code);
              const section = targets.current.get(group.code);
              const behavior = reduced ? 'auto' : 'smooth';
              if (panel && section && body.current) {
                const scroller = body.current;
                scroller.scrollTo({ top: scroller.scrollTop + section.getBoundingClientRect().top
                  - scroller.getBoundingClientRect().top, behavior });
              } else section?.scrollIntoView({ block: 'start', behavior });
            }}>
            {group.code}
          </GlassButton>
        ))}
      </nav>
      <div className="beams-index-body" ref={body} tabIndex={panel ? 0 : undefined}>
        {groups.map(group => (
          <section key={group.code} data-beam={group.code} ref={node => targets.current.set(group.code, node)}
            style={{'--beam-color':getCategoryColor(group.code)}}>
            <GroupTitle group={group} />
            {group.rows.map(row => (
              <div key={row.label.id} className="beams-index-row">
                <LabelLink row={row} onOpen={onOpen} />
                <div className="beams-index-prints" role="group" aria-label={row.label.text}>
                  {row.clips.map(clip => <Preview key={clip.id} row={clip} title={titleFor?.(clip)} muted={muted} tilt={tilt} onOpen={onOpen} />)}
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

