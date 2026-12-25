import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  useDeferredValue,
  useRef,
  lazy,
  Suspense,
} from "react";
import { createRoot } from "react-dom/client";
import { ThemeScope, GlassProvider } from "@lenso/ui";
import {
  motion,
  AnimatePresence,
  MotionConfig,
  useReducedMotion,
} from "motion/react";
import { gsap } from "gsap";
import {
  Info,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Focus,
  Move,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Plus,
  Minus,
  X,
  Settings2,
  Languages,
  Library,
  Search,
} from "lucide-react";
import {
  Action,
  Segments,
  Selector,
  Panel,
  GlassMorph,
  ToolbarAction,
  ToolStrip,
  types,
  spring,
} from "./ui";
import { ToolbarIcons, iconDefaults, resolveIcons } from "./toolbar-icons";
import { zoomBounds, zoomDefaults, select, layouts, visibleModes, engineMode, visible, route, link, publicationId } from "./state";
import Browse from "./Browse";
import Landing from "./Landing";
import About from "./About";
import { Notes, Filters } from "./Panels";
import Detail from "./Detail";
import {
  detailHeroRect,
  makeFlightGhost,
  pinStageRecord,
  startReturn,
  interruptEntry,
} from "./record-flight";
import {
  Locale,
  languages,
  translator,
  useI18n,
  localizeMetadata,
} from "./i18n";
import { axisFeature } from "./axis-features";
import { displayArchiveLabel } from "../site/assets/js/archive-labels";
import { pileLookDefaults } from "../site/assets/js/pile-layout";
import { letterMotionDefaults } from "../site/assets/js/letter-motion";
import "@lenso/tokens/styles.css";
import "./styles.css";
const Tuning = lazy(() => import("./Tuning"));
const BeamsLayouts = lazy(() => import("./BeamsLayouts"));
const DatasetLab = lazy(() => import("./DatasetLab"));
let hoverRecord = null;
const hoverListeners = new Set();
const hoverStore = {
  read: () => hoverRecord,
  subscribe(listener) {
    hoverListeners.add(listener);
    return () => hoverListeners.delete(listener);
  },
  publish(record) {
    if (record?.id === hoverRecord?.id && record?.space === hoverRecord?.space) return;
    hoverRecord = record;
    hoverListeners.forEach(listener => listener());
  },
};

function HoverReadout() {
  const { t } = useI18n();
  const hover = useSyncExternalStore(hoverStore.subscribe, hoverStore.read);
  return (
    <div className="hover-hud" data-visible={Boolean(hover)} aria-hidden={!hover}>
      {hover && <div className="hud-record" id="stage-readout" data-node-id={hover.id}
        data-node-kind={hover.kind} data-space={hover.space}>
        <strong>{hover.title}</strong>
        <dl>
          {hover.lines.map(line => {
            const [label, value] = localizeMetadata(line, t);
            return <div key={line}><dt>{label}</dt><dd>{value}</dd></div>;
          })}
        </dl>
      </div>}
    </div>
  );
}
const defaults = {
  ...iconDefaults, ...zoomDefaults,
  duration: 0.68,
  layoutSeconds: 0.32,
  pixelLimit: 2,
  pileSpread: 1.85,
  ...pileLookDefaults,
  motionCurve: "glide",
  retireSeconds: .42,
  inkStyle: "prism",
  inkEnergy: 1,
  labelColors: true,
  gooEnabled: true,
  gooAmount: 1,
  showBeamsView: false,
  fieldDetail: 36,
  fieldStyle: "etch",
  fieldDrift: 0.48,
  blur: 34,
  opacity: 0.87,
  frost: 0.56,
  linkStyle: "slime",
  linkWidth: 4,
  linkSpeed: 0.7,
  linkOpacity: 0.6,
  tint: 0.42,
  mapZoom: 1.55,
  mapEase: 0.44,
  routeWidth: 2.7,
  pinStyle: "register",
  floaters: false,
  floatSeconds: 7,
  orbitSpeed: 0.55,
  goo: "Wiggle",
  intensity: 0.56,
  ...letterMotionDefaults,
  trace: 0.37,
};
const baseFilters = { source: null, terms: [], date: [0, 1], color: "" };

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function readAppearance(defaults) {
  const current = read("reel.settings.v4", null);
  if (current && typeof current === "object") {
    // Hide BEAMS on upgrade; only a new Tweakpane opt-in enables it again.
    delete current.showBeams;
    return { ...defaults, ...current, showBeamsView: current.showBeamsView === true };
  }
  const previous = {
    ...read("reel.settings.v2", {}),
    ...read("reel.settings.v3", {
      blur: defaults.blur,
      opacity: defaults.opacity,
    }),
  };
  const next = {
    ...defaults,
    ...previous,
    linkWidth: defaults.linkWidth,
    linkOpacity: defaults.linkOpacity,
    inkStyle: defaults.inkStyle,
    inkEnergy: defaults.inkEnergy,
    pinStyle: defaults.pinStyle,
    floaters: defaults.floaters,
    showBeamsView: defaults.showBeamsView,
    gooAmount: Number.isFinite(previous.gooAmount)
      ? previous.gooAmount
      : defaults.gooAmount,
  };
  for (const key of Object.keys(zoomDefaults)) {
    if (key.startsWith("min_")) next[key] = 50;
  }
  return next;
}
function useMedia(query) {
  const [matches, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const handle = () => set(m.matches);
    m.addEventListener("change", handle);
    return () => m.removeEventListener("change", handle);
  }, [query]);
  return matches;
}
function holdBeamsRecord(root, kind, id) {
  const anchor = [...root.querySelectorAll(kind === "video" ? "[data-beams-video]" : "[data-beams-label]")]
    .find(node => (node.dataset.beamsLabel ?? node.dataset.beamsVideo) === id);
  if (!anchor) return null;
  const hero = anchor.querySelector("img") ?? anchor;
  const box = hero.getBoundingClientRect();
  if (box.width <= 1 || box.height <= 1 || box.bottom <= 0 || box.top >= innerHeight) return null;
  hero.style.visibility = "hidden";
  return {rect: {...box.toJSON(), aspect: box.width / box.height}, release: () => {hero.style.visibility = "";}};
}

function App() {
  const devMode = new URLSearchParams(window.location.search).get("devmode") === "true";
  const [language, updateLanguage] = useState(() => {
    const saved = read("reel.language.preference", "zh-Hant");
    return Object.hasOwn(languages, saved) ? saved : "zh-Hant";
  });
  const t = useMemo(() => translator(language), [language]);
  function setLanguage(next) {
    updateLanguage(next);
    try {
      localStorage.setItem("reel.language.preference", JSON.stringify(next));
    } catch {}
  }
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const reduced = useReducedMotion(),
    mobile = useMedia("(max-width: 720px)"),
    narrow = useMedia("(max-width: 1100px)"),
    tiny = useMedia("(max-width: 374px)");
  const [hash, setHash] = useState(location.hash),
    [db, setDb] = useState(null),
    [pile, setPile] = useState(null),
    [crosshair, setCrosshair] = useState(false),
    [lost, onContext] = useState(false),
    [error, onError] = useState(null),
    [dirty, onDirty] = useState(false);
  const [view, setView] = useState({
    type: "video",
    mode: "globe",
    ...baseFilters,
    orbit: !reduced,
    beam: "B",
  });
  const { type, mode, orbit } = view;
  const patch = (change) => setView((v) => ({ ...v, ...change }));
  const [muted, mute] = useState(true),
    [panel, setPanel] = useState(null),
    [nav, setNav] = useState(false),
    [tune, setTune] = useState(false),
    [tuneGeneration, setTuneGeneration] = useState(0);
  const [notes, setNotes] = useState(() => {
      const stored = read("reel.notes.v2", []);
      return Array.isArray(stored)
        ? stored.map(note => note?.view?.mode === "beams" && note.view.type === "video"
            ? {...note, view: {...note.view, type: "label", color: ""}}
            : note).filter(
            (n) =>
              typeof n?.body === "string" &&
              Array.isArray(layouts[n.view?.type]) &&
              layouts[n.view.type].includes(n.view.mode) &&
              n.camera?.target &&
              n.camera?.position &&
              Array.isArray(n.view.terms) &&
              Array.isArray(n.view.date),
          ).map(note => ({...note, view: {...note.view, terms: note.view.terms.map(displayArchiveLabel)}}))
        : [];
    }),
    [warning, warn] = useState(""),
    [settings, setSettings] = useState(() => readAppearance(defaults));
  const modes = visibleModes(type, settings.showBeamsView);
  useEffect(() => {
    if (mode === "beams" && !settings.showBeamsView) patch({ mode: "globe" });
  }, [mode, settings.showBeamsView, patch]);
  const icons = useMemo(() => resolveIcons(settings), [settings]);
  // Notes stays implemented; hide the toolbar entry until more notes exist (README todo).
  const panels = ["Filter","About"].map(key => [key,key,icons[key]]);
  const { min: minZoom, max: maxZoom } = zoomBounds(settings, view);
  const [machine, setMachine] = useState();
  const [loadProgress, setLoadProgress] = useState(0);
  const [localNotes, setLocalNotes] = useState([]);
  const [ownerToken, setOwnerToken] = useState("");
  const [publicationError, setPublicationError] = useState(null);
  const collection = useRef(null);
  const records = useRef(null);
  const restore = useRef(),
    previous = useRef(),
    screen = useRef();
  const index = useMemo(
    () =>
      db
        ? {
            video: new Map(db.videos.map((v) => [v.id, v])),
            label: new Map(db.labels.map((l) => [l.id, l])),
          }
        : null,
    [db],
  );
  function switchCollection(next, navigate = true) {
    if (!db) return;
    const previous = collection.current;
    collection.current = next;
    const data = db.switchCollection(next);
    records.current = {
      video: new Map(data.videos.map((record) => [record.id, record])),
      label: new Map(data.labels.map((record) => [record.id, record])),
    };
    setDb({ ...db, ...data });
    setLocalNotes([]);
    setView((v) => ({ ...v, ...baseFilters, type: "video", mode: "globe", beam: "B", axes: db.getAxes() }));
    setPanel(null);
    setNav(false);
    setFlight(null);
    setPile(null);
    if (next?.skipped.length) warn(t("lab.skipped", { count: next.skipped.length }));
    else warn("");
    if (previous) requestAnimationFrame(previous.release);
    if (navigate) location.hash = "/explore";
  }
  useEffect(() => {
    if (!warning) return;
    const timer = setTimeout(() => warn(""), 6200);
    return () => clearTimeout(timer);
  }, [warning]);

  const sharedId = publicationId(hash);
  const loadedId = collection.current?.publicationId;
  const stageRoute = loadedId ? "/dataset/" + loadedId : "/explore";
  useEffect(() => {
    if (!db || sharedId === loadedId) return;
    if (!sharedId) {
      switchCollection(null, false);
      return;
    }
    const controller = new AbortController();
    setPublicationError(null);
    import("./public-dataset")
      .then(({ loadPublication }) => loadPublication(sharedId, db.taxonomy, controller.signal))
      .then(value => {
        if (controller.signal.aborted) value.release();
        else switchCollection(value, false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPublicationError(sharedId);
      });
    return () => controller.abort();
  }, [db, sharedId, loadedId]);

  const current =
    sharedId && loadedId !== sharedId
      ? { kind: "publication-loading" }
      : hash === "#/lab"
      ? { kind: "lab" }
      : db
        ? route(hash, index)
        : { kind: "landing" };
  const stage = current.kind === "explore",
    detail = ["video", "label"].includes(current.kind),
    landing = current.kind === "landing";
  const alternate = mode === "beams" && ["atlas", "loose", "index"].includes(settings.pileTheme);
  const [associations, setAssociations] = useState(null);
  useEffect(() => {
    if (location.protocol === "file:") return;
    const abort = new AbortController();
    fetch("assets/associations.json", {signal: abort.signal})
      .then(response => response.ok ? response.json() : null)
      .then(value => { if (value?.version === 1 && Array.isArray(value.edges)) setAssociations(value); })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  const filtered = useMemo(
    () => db && visible(db, view),
    [db, view.terms, view.source, view.date],
  );
  const beamGroups = useMemo(() => {
    if (mode !== "beams" || !filtered || !index) return [];
    const clips = new Set(filtered.videos);
    const codes = new Set(
      filtered.labels
        .map((id) => index.label.get(id))
        .filter((label) => label.matchingVideoIds.some((id) => clips.has(id)))
        .map((label) => label.categoryCode),
    );
    return Object.keys(db.taxonomy).filter((code) => codes.has(code));
  }, [db, mode, filtered, index]);
  const activeBeam =
    mobile && mode === "beams"
      ? beamGroups.includes(view.beam)
        ? view.beam
        : beamGroups[0]
      : undefined;
  const count = filtered?.[type === "label" ? "labels" : "videos"].length;
  const hasFilter = Boolean(
    view.source ||
      view.terms.length ||
      view.date[0] !== 0 ||
      view.date[1] !== 1,
  );
  const activePile = index?.label.get(pile);
  const letterMotion = useMemo(
    () => ({
      goo: settings.goo,
      letterTempo: settings.letterTempo,
      letterDrift: settings.letterDrift,
      letterLift: settings.letterLift,
      letterTwist: settings.letterTwist,
      letterStretch: settings.letterStretch,
      letterPulse: settings.letterPulse,
      letterVariety: settings.letterVariety,
      letterHover: settings.letterHover,
    }),
    [
      settings.goo,
      settings.letterTempo,
      settings.letterDrift,
      settings.letterLift,
      settings.letterTwist,
      settings.letterStretch,
      settings.letterPulse,
      settings.letterVariety,
      settings.letterHover,
    ],
  );
  const [flight, setFlight] = useState(null);
  const openRelated = (event, kind, row) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const anchor = event.currentTarget;
    const visual = (kind === "video"
      ? anchor.querySelector("video") ?? anchor.querySelector("img")
      : anchor.querySelector(".word")) ?? anchor;
    const rect = visual.getBoundingClientRect();
    if (!reduced && rect.width > 0 && rect.height > 0) {
      const aspect = kind === "video"
        ? (visual.videoWidth || visual.naturalWidth || rect.width)
            / (visual.videoHeight || visual.naturalHeight || rect.height)
        : rect.width / rect.height;
      setFlight({ kind, id: row.id, origin: { ...rect.toJSON(), aspect, element: visual } });
    }
    location.hash = link(kind, row);
  };
  const returnFlight = useRef(null);
  const previousMode = useRef(mode);
  const noteNav = useRef(false);
  useEffect(() => {
    if (
      stage &&
      mode === "xy" &&
      previousMode.current !== "xy" &&
      !noteNav.current
    )
      setPanel("Filter");
    previousMode.current = mode;
    noteNav.current = false;
  }, [stage, mode, view]);
  const sound = muted ? VolumeX : Volume2;
  useEffect(() => {
    const change = () => {
      if (location.hash === "#/explore" || /^#\/dataset\/[a-f0-9-]{36}$/.test(location.hash)) {
        const article = screen.current?.querySelector(
          '.detail[data-detail-present="true"]',
        );
        const hero = article?.querySelector("[data-record-hero]");
        if (hero)
          returnFlight.current = {
            id: article.dataset.recordId,
            kind: article.dataset.recordKind,
            hero,
          };
      } else returnFlight.current = null;
      setHash(location.hash);
      if (!/^#\/(?:dataset\/[a-f0-9-]{36}\/)?(video|label)\//.test(location.hash)) setFlight(null);
      setPanel(null);
      setNav(false);
      setTune(false);
    };
    window.addEventListener("hashchange", change);
    import("./scene")
      .then(({ connect }) =>
        connect({
          active: false,
          muted: true,
          onDirty,
          onHover: hoverStore.publish,
          onPile: setPile,
          onCrosshair: setCrosshair,
          onError,
          onContext,
          onLoadProgress: setLoadProgress,
          onSelect: (kind, id, origin) => {
            const row = records.current?.[kind]?.get(id);
            if (row) {
              pinStageRecord(origin);
              setFlight(origin ? { kind, id, origin } : null);
              location.hash = link(kind, row);
            }
          },
        }),
      )
      .then((engine) => {
        records.current = {
          video: new Map(engine.videos.map((x) => [x.id, x])),
          label: new Map(engine.labels.map((x) => [x.id, x])),
        };
        patch({ axes: engine.getAxes() });
        setCrosshair(engine.getKnobs().crosshair);
        setDb(engine);
      })
      .catch(onError);
    fetch("assets/machine.json")
      .then((r) => (r.ok ? r.json() : null))
      .then(setMachine)
      .catch(() => setMachine(null));
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    function key(e) {
      if (e.key === "Escape" && !e.defaultPrevented) {
        if (document.querySelector("[data-metric-tooltip]:not([hidden])")) return;
        if (tune) setTune(false);
        else if (panel) setPanel(null);
        else if (nav) setNav(false);
        else if (detail) location.hash = stageRoute;
        else if (pile) db?.openPile(null);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [detail, tune, panel, nav, pile, db, stageRoute]);
  const sceneAxes = useDeferredValue(view.axes);
  useLayoutEffect(() => {
    if (!db) return;
    try {
      db.quality(settings.pixelLimit);
      db.setPresentation({
        minZoom, maxZoom,
        language,
        xyLabels: sceneAxes && {
          x: t("filter.percentile", {
            name: axisFeature(sceneAxes.x, t).label,
          }),
          y: t("filter.percentile", {
            name: axisFeature(sceneAxes.y, t).label,
          }),
        },
        xyInset:
          mode === "xy" && panel && !mobile
            ? (screen.current.querySelector(".panel")?.offsetWidth ?? 0)
            : 0,
        xyBottom: mode === "xy" && panel && mobile ? innerHeight * 0.53 : 0,
        mobileBeam: Boolean(activeBeam && !alternate),
        motionStyle: {
          curve: settings.motionCurve,
          retire: settings.retireSeconds,
          ink: settings.inkStyle,
          energy: settings.inkEnergy,
        },
        pileStyle: {
          pileTheme: alternate ? "folder" : settings.pileTheme,
          folderColor: settings.folderColor,
          folderReveal: settings.folderReveal,
          pileSeconds: settings.pileSeconds,
          pileStagger: settings.pileStagger,
          videoTilt: settings.videoTilt,
        },
        links: {
          style: settings.linkStyle,
          width: settings.linkWidth,
          speed: settings.linkSpeed,
          opacity: settings.linkOpacity,
        },
      });
      db.update(
        engineMode(view),
        filtered,
        sceneAxes,
        reduced,
        settings.layoutSeconds,
        restore.current,
        alternate ? undefined : activeBeam,
      );
      restore.current = null;
      db.playback(
        mode === "globe" && orbit,
        muted,
        settings.orbitSpeed,
        view.color,
        reduced || settings.goo === "Still" ? 0 : settings.intensity,
        settings.gooEnabled,
        settings.pileSpread,
        settings.labelColors,
        letterMotion,
        settings.gooAmount,
      );
    } catch (e) {
      onError(e);
    }
  }, [
    db,
    view,
    sceneAxes,
    filtered,
    activeBeam,
    alternate,
    panel,
    language,
    t,
    mobile,
    minZoom, maxZoom,
    settings.motionCurve,
    settings.retireSeconds,
    settings.inkStyle,
    settings.inkEnergy,
    settings.linkStyle,
    settings.linkWidth,
    settings.linkSpeed,
    settings.linkOpacity,
    muted,
    reduced,
    settings.orbitSpeed,
    settings.layoutSeconds,
    settings.pixelLimit,
    settings.gooEnabled,
    settings.gooAmount,
    settings.pileSpread,
    settings.pileTheme,
    settings.folderColor,
    settings.folderReveal,
    settings.pileSeconds,
    settings.pileStagger,
    settings.videoTilt,
    settings.labelColors,
    settings.intensity,
    settings.goo,
    letterMotion,
  ]);
  useLayoutEffect(() => {
    if (!db) return;
    db.show(stage && !alternate);
    const container = document.getElementById("canvas-container");
    container.inert = !stage || alternate;
    const returning = stage && returnFlight.current;
    returnFlight.current = null;
    let cancelFlight;
    if (returning && !reduced) {
      const { id, kind, hero } = returning;
      const stageHero = alternate
        ? holdBeamsRecord(screen.current, kind, id)
        : db.holdRecord(kind, id) ?? holdBeamsRecord(screen.current, kind, id);
      if (stageHero) {
        const row = index[kind].get(id);
        const from =
          interruptEntry(hero) ?? detailHeroRect(hero, stageHero.rect.aspect);
        if (
          from.width > 1 &&
          from.height > 1 &&
          from.top < innerHeight &&
          from.top + from.height > 0
        ) {
          const ghost = makeFlightGhost(hero, row.thumbnailPath, "return");
          hero.dataset.returning = "true";
          hero.style.visibility = "hidden";
          cancelFlight = startReturn(ghost, from, stageHero.rect, () => {
            stageHero.release();
            delete hero.dataset.returning;
            hero.style.visibility = "";
          });
        } else stageHero.release();
      }
    }
    const fromLanding = previous.current === "landing" || !previous.current;
    previous.current = current.kind;
    const tl = gsap.timeline({
      defaults: { overwrite: "auto", ease: "power3.out" },
    });
    if (stage && !alternate && fromLanding && !reduced) {
      tl.fromTo(
        container,
        { scale: 0.83, opacity: 0 },
        { scale: 1, opacity: 1, duration: settings.duration },
        0,
      ).fromTo(
        ".edge",
        {
          opacity: 0,
          y: (_, node) => (node.classList.contains("bottom") ? 22 : -22),
        },
        { opacity: 1, y: 0, duration: 0.38, clearProps: "transform,opacity" },
        0.1,
      );
    } else
      tl.to(container, {
        opacity: stage && !alternate ? 1 : detail && !alternate ? 0.16 : 0,
        scale: 1,
        duration: reduced ? 0 : 0.25,
      });
    return () => {
      tl.kill();
      cancelFlight?.();
    };
  }, [db, current.kind, current.id, alternate, reduced]);
  function persist(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error("Storage failure", err);
      warn(t("stage.storageError"));
    }
  }
  useEffect(() => {
    persist("reel.settings.v4", settings);
  }, [settings]);
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--blur", settings.blur + "px");
    root.setProperty("--fill", settings.opacity);
    root.setProperty("--frost", settings.frost);
    root.setProperty("--glass-tint", settings.tint);
  }, [settings.blur, settings.opacity, settings.frost, settings.tint]);
  const reserveModeWidth = !mobile && !narrow && Boolean(panel);
  const compactModes = (!mobile && (narrow || panel)) || (mobile && tiny);
  const viewSegments = (
    <Segments
      views
      label={t("toolbar.viewMode")}
      value={mode}
      options={modes}
      onChange={(mode) => patch({ mode })}
    />
  );
  const views = stage && (
    <div className={"view-picker " + (compactModes ? "compact" : "")}
      style={{ "--mode-count": modes.length }}>
      <GlassMorph id="view-glass" />
      <motion.div
        key={compactModes ? "compact" : "wide"}
        className="view-content"
        initial={{ opacity: 0.4 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.17 }}
      >
        {compactModes ? (
          <Selector
            plain
            label={t("toolbar.viewMode")}
            side={mobile ? "up" : ""}
            items={modes.map((k) => [k, t("mode." + k), icons[k]])}
            choice={mode}
            onChange={(mode) => patch({ mode })}
          >
            {t("mode." + mode)}
          </Selector>
        ) : viewSegments}
      </motion.div>
    </div>
  );
  const muteButton = (
    <Action
      aria-label={t(muted ? "action.unmute" : "action.mute")}
      icon={sound}
      onClick={() => mute(!muted)}
    />
  );
  const otherLanguage = language === "en" ? "zh-Hant" : "en";
  const mobileMenuActions = [
    ["mute", t(muted ? "action.unmute" : "action.mute"), sound],
    ["language", languages[otherLanguage], Languages],
  ];
  function selectMobileAction(id) {
    if (id === "mute") mute(!muted);
    else if (id === "language") setLanguage(otherLanguage);
    else if (id === "archive") switchCollection(null);
    else setPanel(id);
  }
  const orbitButton = mode === "globe" && (
    <Action
      icon={orbit ? Pause : Play}
      aria-label={t(orbit ? "action.pauseOrbit" : "action.startOrbit")}
      aria-pressed={orbit}
      data-lenso-slot="orbit-action"
      data-stage-action=""
      onClick={() => patch({ orbit: !orbit })}
    />
  );
  const tools = (
    <ToolStrip id="panel-glass" label={t("toolbar.archive")}>
      {panels.slice(0, mobile ? 1 : 3).map(([id, name, Icon]) => (
        <ToolbarAction
          key={id}
          aria-label={t("panel." + name)}
          title={t("panel." + name)}
          icon={Icon}
          aria-pressed={id === "Filter" ? hasFilter : undefined}
          onClick={() => setPanel(id)}
        />
      ))}
      {db?.local && !mobile && (
        <ToolbarAction icon={Library} aria-label={t("lab.returnArchive")} title={t("lab.returnArchive")}
          onClick={() => switchCollection(null)} />
      )}
      <ToolbarAction icon={Search} aria-label={t("browse.title")} title={t("browse.title")}
        aria-expanded={panel === "Browse"} onClick={() => setPanel("Browse")} />
      {mobile && (
        <Selector
          toolbar
          side="right"
          label={t("action.more")}
          triggerIcon={icons.more}
          items={[
            ...mobileMenuActions,
            ...(db?.local ? [["archive", t("lab.returnArchive"), Library]] : []),
            ...panels
              .slice(1)
              .map(([id, name, Icon]) => [id, t("panel." + name), Icon]),
          ]}
          onChange={selectMobileAction}
        />
      )}
    </ToolStrip>
  );
  const reset = () => patch(baseFilters);
  const languageToggle = (
    <Selector
      side="up right"
      label={t("action.language")}
      items={Object.entries(languages).map(([id, name]) => [
        id,
        name,
        Languages,
      ])}
      choice={language}
      onChange={setLanguage}
    >
      <span className="language-caption">{language === "en" ? "English" : "繁中"}</span>
    </Selector>
  );
  const start = () => {
    location.hash = stageRoute;
  };
  const brandTitle = collection.current?.title ?? (db?.local ? t("lab.localTitle") : <>
    {t("brand.name")}<span> {t("brand.region")}</span>
  </>);
  return (
    <Locale.Provider value={{ language, t }}>
      <ToolbarIcons.Provider value={icons}>
      <MotionConfig reducedMotion="user">
        <ThemeScope theme="dark">
          <GlassProvider tint={settings.tint}>
            <div
              ref={screen}
              className="shell"
              style={{
                "--blur": settings.blur + "px",
                "--fill": settings.opacity,
                "--frost": settings.frost,
                "--glass-tint": settings.tint,
              }}
            >
              <AnimatePresence>
                {landing && (
                  <motion.div
                    className="cover"
                    key="cover"
                    exit={{
                      scale: reduced ? 1 : 0.94,
                      opacity: 0,
                      pointerEvents: "none",
                    }}
                    transition={{
                      duration: settings.duration * 0.64,
                      ease: [0.3, 0, 0.12, 1],
                    }}
                  >
                    <Landing
                      start={start}
                      about={() => setPanel("About")}
                      switchLanguage={() =>
                        setLanguage(language === "en" ? "zh-Hant" : "en")
                      }
                      settings={settings}
                      reduced={reduced}
                      stacked={mobile}
                      busy={!db}
                      progress={loadProgress}
                      videos={db?.videos}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
              {current.kind === "lab" && (
                <Suspense fallback={null}>
                  <DatasetLab taxonomy={db?.taxonomy} open={switchCollection}
                    ownerToken={ownerToken} setOwnerToken={setOwnerToken} />
                </Suspense>
              )}
              {current.kind === "publication-loading" && <section className="fatal" role="status">
                <p>{publicationError === sharedId ? t("lab.publicUnavailable") : t("lab.loadingPublication")}</p>
                <a href="#/">{t("lab.returnArchive")}</a>
              </section>}
              {alternate && (stage || detail) && (
                <Suspense fallback={null}>
                  <BeamsLayouts key={settings.pileTheme} theme={settings.pileTheme} db={db}
                    filtered={filtered} visible={stage} onOpen={openRelated} muted={muted} tilt={settings.videoTilt}
                    associations={db.local ? null : associations} />
                </Suspense>
              )}
              {stage && (
                <>
                  {crosshair && (
                    <div className="stage-crosshair" aria-hidden="true" />
                  )}
                  {!mobile && <div className="brand edge">{brandTitle}</div>}
                  <div className="edge header">
                    <Selector
                      glassSurface
                      label={t("toolbar.contentType")}
                      choice={type}
                      items={Object.keys(types).map((k) => [
                        k,
                        t("type." + k),
                        icons[k],
                        t("type.description." + k),
                      ])}
                      onChange={(next) => setView((v) => select(v, next))}
                    >
                      <span className="content-type-caption">{t("type." + type)}</span>
                    </Selector>
                    {!mobile && (reserveModeWidth ? (
                      <div className="view-picker-anchor">
                        <div className="view-picker view-picker-sizer" inert aria-hidden="true">
                          <div className="view-content">{viewSegments}</div>
                        </div>
                        {views}
                      </div>
                    ) : views)}
                  </div>
                  {activeBeam && !alternate && !pile && beamGroups.length > 1 && (
                    <div className="beam-picker">
                      <Segments
                        label={t("toolbar.beams")}
                        options={beamGroups}
                        value={activeBeam}
                        onChange={(beam) => patch({ beam })}
                      />
                    </div>
                  )}
                  {activePile && !alternate && (
                    <div className="beam-open-record">
                      {mobile && <Action icon={X} aria-label={t("action.closePile")} onClick={() => db.openPile(null)} />}
                      <a href={link("label", activePile)} onClick={(event) => openRelated(event, "label", activePile)}
                        className="beam-open-link" data-beams-label={activePile.id}>
                        {activePile.text} <span>{t("beams.viewLabel")}</span>
                      </a>
                    </div>
                  )}
                  {!panel && <div className="edge tool-anchor">{tools}</div>}
                  {mobile && <div className="edge bottom left">{views}</div>}
                  {!mobile && !panel && <HoverReadout />}
                  <output className="sr" data-count={count}>
                    {t("stage.records", { count })}
                  </output>
                  {!count && (
                    <div className="empty-stage">
                      {t("stage.empty")}{" "}
                      <Action onClick={reset}>{t("stage.resetFilters")}</Action>
                    </div>
                  )}
                  {(!panel || (!mobile && panel === "Filter")) && (
                    <div className="edge bottom controls stage-controls">
                      {orbitButton}
                      {dirty && !alternate && (
                        <Action
                          icon={Focus}
                          aria-label={t("action.fit")}
                          data-lenso-slot="fit-action"
                          data-stage-action=""
                          onClick={() => db.fit(!reduced)}
                        />
                      )}
                      {!mobile && activePile && !alternate && (
                        <Action
                          icon={X}
                          aria-label={t("action.closePile")}
                          onClick={() => db.openPile(null)}
                        >
                          {t("beams.closePile")}
                        </Action>
                      )}
                      {!mobile && (
                        <ToolStrip
                          id="navigation-glass"
                          className="navigation-strip"
                          label={t(nav ? "toolbar.camera" : "toolbar.stage")}
                        >
                            <motion.div
                              key={nav ? "navigation" : "stage"}
                              className="toolbar-contents"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.14 }}
                            >
                              {nav ? (
                                <>
                                  {[
                                    ["left", ArrowLeft],
                                    ["up", ArrowUp],
                                    ["down", ArrowDown],
                                    ["right", ArrowRight],
                                  ].map(([d, Icon]) => (
                                    <ToolbarAction
                                      key={d}
                                      aria-label={t("nav." + d)}
                                      icon={Icon}
                                      onClick={() => db.pan(d)}
                                    />
                                  ))}
                                  <ToolbarAction
                                    aria-label={t("action.zoomOut")}
                                    icon={Minus}
                                    onClick={() => db.zoom(0.8)}
                                  />
                                  <ToolbarAction
                                    aria-label={t("action.zoomIn")}
                                    icon={Plus}
                                    onClick={() => db.zoom(1.25)}
                                  />
                                  <ToolbarAction
                                    aria-label={t("action.closeNav")}
                                    icon={X}
                                    onClick={() => setNav(false)}
                                  />
                                </>
                              ) : (
                                <>
                                  {!alternate && <ToolbarAction
                                    icon={Move}
                                    aria-label={t("action.navigation")}
                                    onClick={() => setNav(true)}
                                  />}
                                  <ToolbarAction
                                    icon={sound}
                                    aria-label={t(
                                      muted ? "action.unmute" : "action.mute",
                                    )}
                                    onClick={() => mute(!muted)}
                                  />
                                </>
                              )}
                            </motion.div>
                          {languageToggle}
                        </ToolStrip>
                      )}
                    </div>
                  )}
                </>
              )}
              <AnimatePresence>
                {detail && (
                  <Detail
                    key={current.kind + current.id}
                    route={current}
                    db={db}
                    index={index}
                    muted={muted}
                    space={type}
                    settings={settings}
                    machine={db.local ? null : machine}
                    close={start}
                    onOpen={openRelated}
                    flight={
                      flight?.id === current.id && flight.kind === current.kind
                        ? flight.origin
                        : null
                    }
                  />
                )}
              </AnimatePresence>
              {detail && (
                <>
                  <div className="close-detail">
                    <Action
                      icon={X}
                      aria-label={t("action.closeDetail")}
                      onClick={start}
                    />
                  </div>
                  {!panel && (
                    <div className="tool-anchor detail-tools">
                      {mobile ? (
                        <Selector side="right" triggerIcon={icons.more} label={t("action.more")}
                          items={[...mobileMenuActions, ["About", t("panel.About"), Info]]}
                          onChange={selectMobileAction} />
                      ) : <Action aria-label={t("panel.About")} icon={Info} onClick={() => setPanel("About")} />}
                    </div>
                  )}
                  {!mobile && <div className="bottom controls">
                    {muteButton}
                    {languageToggle}
                  </div>}
                </>
              )}
              {panel && (
                <Panel
                  name={t(panel === "Browse" ? "browse.title" : "panel." + panel)}
                  closeLabel={panel === "Browse" ? t("browse.close") : undefined}
                  fromToolbar
                  search={panel === "Browse"}
                  compact={mobile}
                  reserveControls={stage && panel === "Filter"}
                  chart={panel === "Filter" && mode === "xy"}
                  close={() => setPanel(null)}
                >
                  {panel === "Filter" ? (
                    <Filters
                      view={view}
                      patch={patch}
                      engine={db}
                      count={count}
                      reset={reset}
                    />
                  ) : panel === "Browse" ? (
                    <Browse db={db} filtered={filtered} onOpen={openRelated} muted={muted} tilt={settings.videoTilt} />
                  ) : panel === "Notes" ? (
                    <Notes
                      view={view}
                      engine={db}
                      notes={db.local ? localNotes : notes}
                      save={(n) => {
                        if (db.local) setLocalNotes(n);
                        else {
                          setNotes(n);
                          persist("reel.notes.v2", n);
                        }
                      }}
                      restore={(note) => {
                        noteNav.current = true;
                        restore.current = note.camera;
                        setView({ ...note.view, orbit: false });
                      }}
                    />
                  ) : (
                    <About landing={landing} />
                  )}
                </Panel>
              )}
              {warning && (
                <div role="status" className="warning">
                  {warning}
                </div>
              )}
              {(error || lost) && (
                <div className="fatal" role="alert">
                  <h2>{t(lost ? "stage.graphicsError" : "stage.openError")}</h2>
                  <p>{error?.message || t("stage.reconnect")}</p>
                  <button onClick={() => location.reload()}>
                    {t("action.reload")}
                  </button>
                </div>
              )}
              {current.kind === "lab" && (
                <div className="lab-language">{languageToggle}</div>
              )}
              {devMode && current.kind !== "lab" && (
                <button
                  className="tune"
                  aria-expanded={tune}
                  aria-label={t("action.tune")}
                  onClick={() => setTune(!tune)}
                >
                  <Settings2 size={16} />
                </button>
              )}
              {devMode && tune && current.kind !== "lab" && (
                <Suspense fallback={null}>
                  <Tuning
                    key={tuneGeneration}
                    settings={settings}
                    engine={db}
                    view={view}
                    resetSettings={() => {
                      setSettings({ ...defaults });
                      setTuneGeneration((n) => n + 1);
                      db?.resetKnobs();
                      if (db) patch({ axes: db.getAxes() });
                    }}
                    patch={patch}
                    reduced={reduced}
                    onChange={(key, value) => {
                      setSettings((current) => ({ ...current, [key]: value }));
                    }}
                  />
                </Suspense>
              )}
            </div>
          </GlassProvider>
        </ThemeScope>
      </MotionConfig>
      </ToolbarIcons.Provider>
    </Locale.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
