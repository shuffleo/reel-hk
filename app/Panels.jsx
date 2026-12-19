import React, { useState, useRef } from 'react';
import { GlassButton, TextArea } from '@lenso/ui';
import {
  RotateCcw,
  UserRound,
  Sparkles,
  ArrowUp,
  ArrowDown,
  Plus,
  ArrowRight,
  GripVertical,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Segments, Action, spring } from './ui';
import AxisControls from './AxisControls';
import { useI18n } from './i18n';
import { COLORIZE_SOURCE_FILLS } from '../site/assets/js/interaction-utils';
import { getCategoryColor } from '../site/assets/js/label-utils';
export function Filters({ view: v, patch, engine, count, reset }) {
  const { t, language } = useI18n();
  const [beam, setBeam] = useState('B');
  const { terms, source, color } = v;
  const taxonomy = engine.taxonomy;
  const group = taxonomy[beam];
  const showColor = v.type !== 'label';
  const hasChanges = source || terms.length || color || v.date?.[0] !== 0 || v.date?.[1] !== 1;
  const header = (title, clear, key, active) => (
    <header>
      <h3>{t('filter.' + title.toLowerCase())}</h3>
      {active && <button aria-label={t('filter.reset' + title)} onClick={clear}>
        <RotateCcw size={15} />
      </button>}
      {showColor && key && (
        <button
          aria-label={t('filter.colour' + title)}
          aria-pressed={key === color}
          onClick={() => patch({ color: color === key ? '' : key })}
        >
          {t('filter.colourise')}
        </button>
      )}
    </header>
  );
  return (
    <div className="filters">
      {v.mode === 'xy' && (
        <AxisControls
          axes={v.axes}
          features={engine.axes}
          onChange={(axes) => patch({ axes })}
        />
      )}
      <section>
        {header('Source', () => patch({ source: null, ...(color === 'source' && { color: '' }) }), 'source', source || color === 'source')}
        <div className="cards">
          {['Human', 'AI'].map((key, i) => (
            <GlassButton
              type="button" size="md" className="filter-glass" data-filter-chip
              key={key}
              style={{ '--chip-tint': COLORIZE_SOURCE_FILLS[key] }}
              aria-pressed={source === key}
              aria-label={t('filter.' + key.toLowerCase())}
              onClick={() => patch({ source: key === source ? null : key })}
            >
              {i ? <Sparkles /> : <UserRound />}
              <span>{t('filter.' + key.toLowerCase())}</span>
              <small>
                {engine.videos.filter((v) => v.source === key).length}
              </small>
            </GlassButton>
          ))}
        </div>
      </section>
      <section>
        {header('Label', () => patch({ terms: [], ...(color === 'category' && { color: '' }) }), 'category', terms.length > 0 || color === 'category')}
        <Segments
          label={t('filter.categories')}
          options={Object.keys(taxonomy)}
          value={beam}
          onChange={setBeam}
        />
        <p>{language === 'zh-Hant' ? group.nameZh : group.nameEn}</p>
        <div className="terms">
          {[
            ...new Set([
              ...group.labels,
              ...engine.labels
                .filter((l) => l.categoryCode === beam)
                .map((l) => l.text),
            ]),
          ].map((t) => (
            <GlassButton
              type="button" size="sm" className="filter-glass" data-filter-chip
              key={t}
              style={{ '--chip-tint': getCategoryColor(beam) }}
              aria-pressed={terms.includes(t)}
              onClick={() =>
                patch({
                  terms: terms.includes(t)
                    ? terms.filter((x) => x !== t)
                    : [...terms, t],
                })
              }
            >
              {t}
            </GlassButton>
          ))}
        </div>
      </section>
      <footer>
        <span aria-live="polite">
          {t('filter.summary', { count, keywords: terms.length })}
        </span>
        {hasChanges ? <button onClick={reset}>{t('filter.resetAll')}</button> : null}
      </footer>
    </div>
  );
}
export function Notes({ view, engine, restore, notes, save }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(null),
    [tab, setTab] = useState('All'),
    [top, setTop] = useState(false);
  const list = useRef(),
    dragging = useRef();
  const names = {
    video: t('notes.type.video'),
    pixel: t('notes.type.pixel'),
    label: t('notes.type.label'),
  };
  function move(id, target) {
    if (!target || target === id) return;
    const i = notes.findIndex((n) => n.id === id),
      j = notes.findIndex((n) => n.id === target);
    if (i < 0 || j < 0) return;
    const next = [...notes];
    next.splice(j, 0, ...next.splice(i, 1));
    save(next);
  }
  const shown = notes.filter((n) => tab === 'All' || n.view.type === tab);
  return (
    <div className="notes">
      <Segments
        label={t('notes.byContent')}
        options={['All', ...Object.keys(names)]}
        captions={{ All: t('notes.all'), ...names }}
        value={tab}
        onChange={setTab}
      />
      <ol ref={list} onScroll={(e) => setTop(e.target.scrollTop > 180)}>
        {!shown.length && <li className="empty">{t('notes.empty')}</li>}
        {shown.map((n, i) => (
          <motion.li layout="position" key={n.id} data-id={n.id}>
            <header>
              <span className="micro">
                {String(notes.indexOf(n) + 1).padStart(2, '0')}
              </span>
              <button onClick={() => restore(n)}>
                {names[n.view.type]} · {t('mode.' + n.view.mode)}{' '}
                <ArrowRight size={13} />
              </button>
              <button
                aria-label={t('notes.up')}
                disabled={!i}
                onClick={() => move(n.id, shown[i - 1]?.id)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                aria-label={t('notes.down')}
                disabled={i === shown.length - 1}
                onClick={() => move(n.id, shown[i + 1]?.id)}
              >
                <ArrowDown size={14} />
              </button>
              <span
                className="grip"
                onPointerDown={(e) => {
                  dragging.current = n.id;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerUp={(e) => {
                  move(
                    dragging.current,
                    document
                      .elementFromPoint(e.clientX, e.clientY)
                      ?.closest('li')?.dataset.id,
                  );
                  dragging.current = null;
                }}
              >
                <GripVertical size={18} />
              </span>
            </header>
            <p>{n.body}</p>
          </motion.li>
        ))}
      </ol>
      <footer>
        {top && (
          <Action
            icon={ArrowUp}
            aria-label={t('notes.top')}
            onClick={() => (list.current.scrollTop = 0)}
          />
        )}
        {draft ? (
          <motion.form
            layoutId="composer"
            className="composer"
            transition={spring}
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.body.trim()) return;
              save([...notes, { ...draft, id: crypto.randomUUID() }]);
              setTab('All');
              setDraft(null);
              requestAnimationFrame(() => {
                if (list.current)
                  list.current.scrollTop = list.current.scrollHeight;
              });
            }}
          >
            <small>
              {t('mode.' + draft.view.mode)} ·{' '}
              {Object.values(draft.camera.position).map(Math.round).join(', ')}{' '}
              · {draft.camera.zoomPercentage}%
            </small>
            <TextArea
              rows={4}
              value={draft.body}
              aria-label={t('notes.label')}
              placeholder={t('notes.placeholder')}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
            <div>
              <button type="button" onClick={() => setDraft(null)}>
                {t('notes.cancel')}
              </button>
              <Action type="submit" disabled={!draft.body.trim()}>
                {t('notes.save')}
              </Action>
            </div>
          </motion.form>
        ) : (
          <motion.div layoutId="composer" transition={spring}>
            <Action
              icon={Plus}
              onClick={() =>
                setDraft({ body: '', camera: engine.pose(), view })
              }
            >
              {t('notes.add')}
            </Action>
          </motion.div>
        )}
      </footer>
    </div>
  );
}
