import { ToolbarIcons } from './toolbar-icons';
import React, { useState, useRef, useEffect } from 'react';
import { GlassButton, SegmentedControl, Sheet, Toolbar } from '@lenso/ui';
import { useI18n } from './i18n';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  ChevronDown,
  X,
} from 'lucide-react';

export const types = {
  video: 'Video embeddings',
  pixel: 'Colour data',
  label: 'Labels',
};
export const modes = {
  grid: 'Grid',
  globe: 'Globe',
  similarity: 'Similarity',
  beams: 'BEAMS',
  xy: 'XY axis',
};
export const spring = {
  type: 'spring',
  stiffness: 480,
  damping: 38,
  mass: 0.85,
};
export function Action({ icon: Icon, children, ...props }) {
  return (
    <GlassButton size="md" variant="default" isIconOnly={!children} {...props}>
      {Icon && <Icon size={18} strokeWidth={1.65} aria-hidden />}
      {children}
    </GlassButton>
  );
}
export function Segments({
  options,
  value,
  onChange,
  label,
  views = false,
  captions = {},
}) {
  const { t } = useI18n();
  const icons = React.useContext(ToolbarIcons);
  return (
    <SegmentedControl
      aria-label={label}
      glass={!views}
      elastic={!views}
      size="lg"
      value={value}
      onValueChange={onChange}
      items={options.map((key) => {
        const Icon = icons[key];
        return {
          value: key,
          label: (
            <span className="segment-caption">
              {views && <Icon size={15} />}
              {views ? t('mode.' + key) : (captions[key] ?? key)}
            </span>
          ),
        };
      })}
    />
  );
}
export function Selector({
  items,
  choice,
  onChange,
  label,
  children,
  side = '',
  plain = false,
  toolbar = false,
  glassSurface = false,
  triggerIcon,
}) {
  const [open, setOpen] = useState(false),
    ref = useRef();
  useEffect(() => {
    if (!open) return;
    function close(e) {
      if (!ref.current?.contains(e.target)) setOpen(false);
    }
    function key(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        ref.current.querySelector('button')?.focus();
      }
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);
  const icons = React.useContext(ToolbarIcons);
  const Trigger = toolbar ? ToolbarAction : Action;
  return (
    <div
      className={'selector ' + side + (plain ? ' selector-plain' : '') + (glassSurface ? ' selector-surface' : '')}
      ref={ref}
    >
      {glassSurface && <GlassMorph id="content-type-glass" />}
      <Trigger
        icon={triggerIcon ?? icons[choice]}
        variant={toolbar ? 'plain' : 'default'}
        elastic={false}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {choice ? <>{children}<ChevronDown size={14} /></> : children}
      </Trigger>
      <AnimatePresence>
        {open && (
          <motion.div
            className="menu material"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{
              opacity: 0,
              y: -4,
              transition: { duration: 0.11 },
            }}
            transition={spring}
          >
            {items.map(([id, title, Icon, description]) => (
              <button
                key={id}
                aria-label={description ? title : undefined}
                aria-description={description}
                aria-pressed={choice === id}
                onClick={() => {
                  setOpen(false);
                  onChange(id);
                  ref.current.querySelector('button')?.focus();
                }}
              >
                <Icon size={17} aria-hidden />
                {description ? <span className="menu-option-copy">
                  <span>{title}</span><small>{description}</small>
                </span> : title}
                {choice === id && <Check size={16} />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
export function GlassMorph({ id }) {
  return (
    <motion.div
      aria-hidden
      className="morph-glass material"
      layoutId={id}
      transition={spring}
    />
  );
}
export function ToolbarAction({ icon: Icon, children, ...props }) {
  return (
    <Toolbar.Button
      size="md"
      variant="plain"
      elastic={false}
      isIconOnly={!children}
      {...props}
    >
      {Icon && <Icon size={18} strokeWidth={1.7} aria-hidden />}
      {children}
    </Toolbar.Button>
  );
}
export function ToolStrip({ id, label, children, className = '' }) {
  return (
    <div className={'toolstrip ' + className}>
      <GlassMorph id={id} />
      <Toolbar.Root aria-label={label} elastic={false}>
        <Toolbar.Group>{children}</Toolbar.Group>
      </Toolbar.Root>
    </div>
  );
}
export function Panel({ compact, name, close, closeLabel, children, fromToolbar, chart, reserveControls, search }) {
  const { t } = useI18n();
  if (compact)
    return (
      <Sheet.Root
        open
        onOpenChange={(open) => {
          if (!open) close();
        }}
        edgeAttachedSnapPoints={chart ? [0.53, 0.9] : [0.76, 1]}
        defaultSnapPoint={search ? 1 : undefined}
      >
        <Sheet.Backdrop />
        <Sheet.Content data-mobile-sheet="" style={{ zIndex: 45 }}>
          <Sheet.Handle />
          <Sheet.Header>
            <Sheet.Title>{name}</Sheet.Title>
            <Sheet.Close aria-label={closeLabel ?? t('action.closePanel')}>
              <X size={18} />
            </Sheet.Close>
          </Sheet.Header>
          <Sheet.Body className="sheet-content" data-drawer-no-drag="">{children}</Sheet.Body>
        </Sheet.Content>
      </Sheet.Root>
    );
  return (
    <aside className={"panel" + (reserveControls ? " panel-above-controls" : "") + (search ? " panel-search" : "")} aria-label={name}>
      <GlassMorph id={fromToolbar ? 'panel-glass' : 'browse-glass'} />
      <motion.header
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        <h2>{name}</h2>
        <Action aria-label={closeLabel ?? t('action.closePanel')} icon={X} onClick={close} />
      </motion.header>
      <motion.div
        className="payload"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        {children}
      </motion.div>
    </aside>
  );
}
