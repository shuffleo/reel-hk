import React, { useMemo, useRef, useState } from 'react';
import { GlassButton } from '@lenso/ui';
import { Grip, Network } from 'lucide-react';
import { motion, useDragControls, useMotionValue, useReducedMotion } from 'motion/react';
import { useI18n } from './i18n';
import { getCategoryColor } from '../site/assets/js/label-utils';
import { stableUnit } from '../site/assets/js/pile-layout';

import { useGroups, GroupTitle, LabelLink, IndexLayout } from './BeamsIndex';
const visual = {
  B: [22, 23], E: [77, 22], A: [16, 66], M: [87, 66], S: [53, 90],
};

function readPositions() {
  try {
    return JSON.parse(localStorage.getItem('reel.beams.arrangement')) ?? {};
  } catch { return {}; }
}

function LinkAtlas({ groups, db, onOpen, associations }) {
  const {t} = useI18n();
  const [active, select] = useState(null);
  const [layer, setLayer] = useState('embedding');
  const rows = useMemo(() => new Map(groups.flatMap(g => g.rows.map(row => [row.label.id, row]))), [groups]);
  const current = rows.get(active);
  const cooccurrence = (other) => {
    const shared = current.clips.filter(clip => other.clips.some(({id}) => clip.id === id)).length;
    return shared / (current.clips.length + other.clips.length - shared);
  };
  const edges = !current ? [] : (
    layer === 'embedding' ? db.edges.label
      .flatMap(edge => edge.sourceId === active ? [[edge.targetId, edge.similarity]]
        : edge.targetId === active ? [[edge.sourceId, edge.similarity]] : [])
      : layer === 'association' ? (associations?.edges ?? [])
        .filter(edge => edge.sourceId === active).map(edge => [edge.targetId, edge.weight])
        : [...rows].map(([id, row]) => [id, cooccurrence(row)])
  ).filter(([id, score]) => id !== active && rows.has(id) && score > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 4);
  const related = new Set(edges.map(([id]) => id));
  return (
    <div className="beams-atlas">
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="beams-branches">
        {groups.map(({code}) => {
          const [x, y] = visual[code];
          return <path key={code} d={`M 50 48 C 50 ${y}, ${x} 48, ${x} ${y}`}
            fill="none" vectorEffect="non-scaling-stroke" stroke={getCategoryColor(code)} />;
        })}
      </svg>
      {groups.map(group => (
        <section key={group.code} className={'beams-node branch-' + group.code}
          style={{'--beam-color':getCategoryColor(group.code)}}>
          <GroupTitle group={group} />
          <div className="beams-leaves">
            {group.rows.map(row => (
              <LabelLink key={row.label.id} row={row} onOpen={onOpen}
                className={(active === row.label.id ? 'selected' : related.has(row.label.id) ? 'linked' : undefined)}
                onFocus={() => select(row.label.id)}
                onPointerEnter={() => select(row.label.id)}>
                {row.label.text}
              </LabelLink>
            ))}
          </div>
        </section>
      ))}
      <aside className="beams-atlas-center">
        <div className="beams-atlas-title"><Network size={18} aria-hidden="true" /> BEAMS</div>
        <div className="beams-link-types" aria-label={t('beams.linkType')}>
          {(associations?.edges?.length ? ['embedding', 'cooccurrence', 'association'] : ['embedding', 'cooccurrence'])
            .map(item => (
              <GlassButton key={item} size="sm" aria-pressed={layer === item} onClick={() => setLayer(item)}>
                {t('beams.' + item)}
              </GlassButton>
            ))}
        </div>
        {current && <ul className="beams-neighbors" aria-label={current.label.text}>
          {edges.map(([id]) => <li key={id}>
            <LabelLink row={rows.get(id)} onOpen={onOpen} />
          </li>)}
        </ul>}
        {current && layer === 'association' && <small className="beams-provenance">{associations.source} · {associations.language}</small>}
      </aside>
    </div>
  );
}

function FilmPile({ row, index, surface, onOpen, offset, remember }) {
  const {t} = useI18n();
  const controls = useDragControls();
  const reduced = useReducedMotion();
  const x = useMotionValue(offset?.x ?? (stableUnit(row.label.id, 44) - .5) * 23);
  const y = useMotionValue(offset?.y ?? (stableUnit(row.label.id, 15) - .5) * 25);
  const store = () => remember(row.label.id, {x: x.get(), y: y.get()});
  const keyboard = event => {
    const steps = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const pile = event.currentTarget.closest('.beams-film-pile').getBoundingClientRect();
    const board = surface.current.getBoundingClientRect();
    x.set(x.get() + Math.max(board.left - pile.left, Math.min(board.right - pile.right, step[0] * 18)));
    y.set(y.get() + Math.max(board.top - pile.top, Math.min(board.bottom - pile.bottom, step[1] * 18)));
    store();
  };
  return (
    <motion.div className="beams-film-pile" drag dragControls={controls} dragListener={false}
      dragConstraints={surface} dragMomentum={false} dragElastic={.045} onDragEnd={store}
      style={{x, y, rotate: (stableUnit(row.label.id, 62) - .5) * 9, zIndex: index + 1}}
      whileDrag={reduced ? {zIndex: 100} : {zIndex: 100, scale: 1.06}}>
      <LabelLink row={row} onOpen={onOpen} className="beams-film-open">
        <span className="beams-film-thumbnails" aria-hidden="true">
          {row.clips.slice(0, 3).map((clip, i) => (
            <img key={clip.id} src={clip.thumbnailPath} loading="lazy" alt="" style={{
              '--photo-x': (i - 1) * 19 + 'px', '--photo-y': i % 2 ? '4px' : '0px',
              '--photo-angle': ((i - 1) * 15 + (stableUnit(clip.id) - .5) * 10) + 'deg',
            }} />
          ))}
        </span>
        <span>{row.label.text}</span>
      </LabelLink>
      <button type="button" className="beams-pile-handle"
        aria-label={t('beams.movePile', {label: row.label.text})}
        title={t('beams.movePile', {label: row.label.text})}
        onPointerDown={event => controls.start(event)} onKeyDown={keyboard}>
        <Grip size={15} />
      </button>
    </motion.div>
  );
}

function LooseBoard({ groups, local, onOpen }) {
  const surface = useRef(null);
  const [positions, setPositions] = useState(() => local ? {} : readPositions());
  const remember = (id, value) => {
    const next = {...positions, [id]: value};
    setPositions(next);
    if (!local) try { localStorage.setItem('reel.beams.arrangement', JSON.stringify(next)); } catch {}
  };
  return (
    <div className="beams-loose-board" ref={surface}>
      {groups.map(group => (
        <section key={group.code} style={{'--beam-color':getCategoryColor(group.code)}}>
          <GroupTitle group={group} />
          <div className="beams-loose-cluster">
            {group.rows.map((row, i) => (
              <FilmPile key={row.label.id} row={row} index={i} surface={surface}
                onOpen={onOpen} offset={positions[row.label.id]} remember={remember} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function BeamsLayouts({ theme, db, filtered, onOpen, muted, tilt, associations, visible }) {
  const groups = useGroups(db, filtered);
  if (!groups.length) return null;
  return (
    <motion.div className="beams-alternative" data-beams-theme={theme} inert={!visible}
      initial={{opacity:0}} animate={{opacity:visible ? 1 : .12}} transition={{duration:.22}}>
      {theme === 'atlas' && <LinkAtlas groups={groups} db={db} onOpen={onOpen} associations={associations} />}
      {theme === 'loose' && <LooseBoard groups={groups} local={db.local} onOpen={onOpen} />}
      {theme === 'index' && <IndexLayout groups={groups} onOpen={onOpen} muted={muted} tilt={tilt} />}
    </motion.div>
  );
}
