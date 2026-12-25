import MetricTerm from "./MetricTerm";
import DetailStats from "./DetailStats";
import React, {
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { gsap } from "gsap";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { link } from "./state";
import { detailHeroRect, flyIntoDetail } from "./record-flight";
import { localizeMetadata, useI18n } from "./i18n";
import GlyphField from "./GlyphField";
import { videoTiltAt } from "../site/assets/js/pile-layout";
import {
  glyphsFor,
  letterProfile,
  sampleLetter,
} from "../site/assets/js/letter-motion";
import { formatHoverDetail } from "../site/assets/js/hover-preview";
import {
  matchingVideosForLabel,
  getCategoryColor,
} from "../site/assets/js/label-utils";
import { focusNeighborhood } from "../site/assets/js/similarity-utils";
import { waveformColumnDensity } from "../site/assets/js/video-scopes";
import { replayVideo } from "../site/assets/js/video-playback";

function WaveformBackdrop({ row, player, opacity }) {
  const bg = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const back = bg.current.getContext("2d");
    const frame = document.createElement("canvas");
    frame.width = 168;
    frame.height = 96;
    const read = frame.getContext("2d", { willReadFrequently: true });
    const still = new Image();
    let last,
      backgroundReady = false;
    function paint() {
      const video = player.current;
      const live = video?.readyState >= 2 && Boolean(video.videoWidth);
      const source = live ? video : still;
      if (document.hidden || (!live && !still.naturalWidth)) return;
      const key = live ? video.currentTime : "still";
      if (key === last) return;
      last = key;
      let data;
      try {
        read.drawImage(source, 0, 0, 168, 96);
        data = read.getImageData(0, 0, 168, 96);
      } catch {
        return;
      }
      if (reduced && backgroundReady) return;
      backgroundReady = true;
      const bins = waveformColumnDensity(data);
      back.clearRect(0, 0, 840, 512);
      back.fillStyle = "#fff";
      for (let x = 0; x < 168; x++) {
        const distortion =
          3 * Math.sin(x * 0.065 + (live ? video.currentTime : 0));
        for (let y = 0; y < 256; y++) {
          const value = bins[x * 256 + y];
          if (!value) continue;
          back.globalAlpha = Math.min(0.94, Math.sqrt(value) * 0.27);
          back.fillRect(x * 5, 510 - y * 2 + distortion, 2, 2);
        }
      }
    }
    still.onload = paint;
    still.src = row.thumbnailPath;
    const timer = setInterval(paint, 115);
    return () => {
      clearInterval(timer);
      still.onload = null;
    };
  }, [row, player, reduced]);
  return (
    <>
      <canvas
        ref={bg}
        className="wave"
        style={{ opacity }}
        width="840"
        height="512"
        aria-hidden="true"
      />
    </>
  );
}

function LiveWord({ word, code, settings, language }) {
  const root = useRef(null);
  const reduced = useReducedMotion(),
    id = useId().replaceAll(":", "");
  const active = !reduced && settings.goo !== "Still";
  const characters = useMemo(() => glyphsFor(word), [word]);
  const [size, setSize] = useState(30);
  useLayoutEffect(() => {
    const element = root.current;
    setSize(parseFloat(getComputedStyle(element).fontSize));
    const observe = new ResizeObserver(() =>
      setSize(parseFloat(getComputedStyle(element).fontSize)),
    );
    observe.observe(element);
    return () => observe.disconnect();
  }, []);
  const gooStrength =
    (settings.gooEnabled ? 1 : 0) *
    (Number.isFinite(settings.gooAmount) ? settings.gooAmount : 1);
  const gooBlur =
    size * (settings.goo === "Soft merge" ? 0.071 : 0.046) * gooStrength;
  useLayoutEffect(() => {
    if (!active) return;
    const element = root.current;
    const letters = Array.from(
      element.querySelectorAll(".glyph"),
      (node, index) => ({
        node,
        profile: letterProfile(word, index),
      }),
    );
    const reaction = { spring: 0 };
    function render(time) {
      for (const { node, profile } of letters) {
        const pose = sampleLetter(profile, time, settings, reaction.spring);
        node.style.transform = `translate(${pose.x}%,${pose.y}%) rotate(${pose.rotation}deg) scale(${1 - pose.stretch * 0.6},${1 + pose.stretch})`;
      }
    }
    // Each glyph uses its own phases and cadence on the shared GSAP clock.
    const entrance = () => {
      gsap.fromTo(
        reaction,
        { spring: 0 },
        {
          keyframes: [
            { spring: 1, duration: 0.09, ease: "power3.out" },
            { spring: 0, duration: 0.63, ease: "elastic.out(1,.43)" },
          ],
          overwrite: true,
        },
      );
    };
    render(gsap.ticker.time);
    gsap.ticker.add(render);
    element.addEventListener("pointerenter", entrance);
    return () => {
      element.removeEventListener("pointerenter", entrance);
      gsap.ticker.remove(render);
      gsap.killTweensOf(reaction);
      for (const { node } of letters) node.style.transform = "";
    };
  }, [word, characters, settings, active]);
  const color = settings.labelColors ? getCategoryColor(code) : undefined;
  return (
    <span
      lang={language}
      dir="auto"
      className="word"
      ref={root}
      aria-label={word}
      style={{ color, "--ink": active ? settings.inkEnergy : 0 }}
      data-ink={active ? settings.inkStyle : undefined}
    >
      {gooStrength > 0.01 && active && (
        <svg className="word-filter" width="0" height="0" aria-hidden="true">
          <filter
            id={id}
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={gooBlur}
              result="blur"
            />
            <feColorMatrix
              in="blur"
              type="matrix"
              values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 24 -9"
              result="merged"
            />
            <feBlend in="SourceGraphic" in2="merged" />
          </filter>
        </svg>
      )}
      <span
        className="glyphs"
        aria-hidden="true"
        style={
          gooStrength > 0.01 && active
            ? { filter: "url(#" + id + ")" }
            : undefined
        }
      >
        {characters.map((char, i) => (
          <span className="glyph" key={i}>
            {char}
          </span>
        ))}
      </span>
    </span>
  );
}

function pointerVideoTilt(event, degrees) {
  if (event.pointerType !== "mouse" || !degrees) return;
  const element = event.currentTarget;
  const rect = element.getBoundingClientRect();
  const tilt = videoTiltAt(
    (event.clientX - rect.left) / rect.width,
    1 - (event.clientY - rect.top) / rect.height,
    degrees,
  );
  element.style.setProperty("--video-rx", tilt.x + "rad");
  element.style.setProperty("--video-ry", tilt.y + "rad");
}

function clearVideoTilt(event) {
  event.currentTarget.style.removeProperty("--video-rx");
  event.currentTarget.style.removeProperty("--video-ry");
}

export function Preview({ row, title, muted, tilt = 6, onOpen }) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(false);
  return (
    <a
      className="preview"
      data-beams-video={row.id}
      aria-label={title || row.title || row.id}
      title={title}
      href={link("video", row)}
      onClick={onOpen ? (event) => onOpen(event, "video", row) : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" && row.videoPath) setActive(true);
      }}
      onPointerMove={(event) => {
        if (!reduced) pointerVideoTilt(event, tilt);
      }}
      onPointerLeave={(event) => {
        setActive(false);
        clearVideoTilt(event);
      }}
    >
      <img src={row.thumbnailPath} alt="" loading="lazy" />
      {active && (
        <video
          playsInline
          muted={muted}
          autoPlay
          src={row.videoPath}
          onEnded={event => {
            const video = event.currentTarget;
            replayVideo(video).catch(() => {
              if (video.isConnected) setActive(false);
            });
          }}
          onError={() => setActive(false)}
        />
      )}
    </a>
  );
}

export default function Detail({
  route,
  db,
  index,
  space,
  muted,
  settings,
  machine,
  close,
  flight,
  onOpen,
}) {
  const { t, language } = useI18n();
  const reduced = useReducedMotion();
  const heroTarget = useRef(null);
  const gesture = useRef(null);
  const protectedTarget = node => node.closest(
    "[data-detail-interactive],button,a,input,textarea,select,video,figure,h2,h3,dt,dd,p,small,[contenteditable]"
  );
  const player = useRef(null),
    present = useIsPresent();
  const [arrived, setArrived] = useState(!flight || reduced);
  const [failed, setFailed] = useState(false),
    [blocked, setBlocked] = useState(false);
  const { kind, id } = route,
    word = kind === "label",
    item = index[kind].get(id);
  const representation = word
    ? "label"
    : space === "pixel"
      ? "video-pixel"
      : "video";
  const related = useMemo(
    () => (word ? matchingVideosForLabel(item, db.videos) : []),
    [word, item, db],
  );
  const detail = formatHoverDetail({
    ...item,
    kind,
    space: representation,
    pixelFeatures: null,
    matchingVideos: related,
  });
  const relatedWords = word
    ? []
    : db.labels.filter((label) => label.matchingVideoIds.includes(id));
  const entries = focusNeighborhood(
    db.edges[representation],
    id,
    db.local ? 0 : db.similarityThreshold(representation),
  ).edges;
  const auto = machine?.clips?.[id];
  useLayoutEffect(() => {
    const target = word ? heroTarget.current : player.current;
    if (!flight || !target || reduced) return;
    const destination = detailHeroRect(target, flight.aspect);
    if (destination.width < 1 || destination.height < 1) {
      setArrived(true);
      return;
    }
    return flyIntoDetail(target, item.thumbnailPath, flight, destination, () => setArrived(true));
  }, [id, flight, reduced]);

  useEffect(() => {
    const video = player.current;
    if (!video || !item.videoPath) return;
    if (!present) {
      video.pause();
      return;
    }
    if (!failed && arrived)
      video.play().catch(() => {
        if (video.isConnected && video.src) setBlocked(true);
      });
  }, [present, failed, item.videoPath, arrived]);
  return (
    <motion.article
      className="detail"
      aria-label={detail.title}
      data-record-kind={kind}
      data-record-id={id}
      data-detail-present={present}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, pointerEvents: "none" }}
      transition={{ duration: 0.23 }}
      onPointerDownCapture={e => {
        gesture.current = { x:e.clientX, y:e.clientY, blocked:
          !e.isPrimary || e.button !== 0 || protectedTarget(e.target) || !window.getSelection()?.isCollapsed };
      }}
      onPointerMoveCapture={e => {
        const g = gesture.current;
        if (g && Math.hypot(e.clientX-g.x,e.clientY-g.y)>6) g.blocked=true;
      }}
      onPointerCancelCapture={() => { gesture.current = null; }}
      onClick={e => {
        const g = gesture.current;
        gesture.current = null;
        if (!g || g.blocked || e.defaultPrevented || protectedTarget(e.target) ||
          !window.getSelection()?.isCollapsed || Math.hypot(e.clientX-g.x,e.clientY-g.y)>6) return;
        close();
      }}
    >
      {word ? (
        <GlyphField
          word={item.text}
          opacity={settings.trace}
          density={settings.fieldDetail}
          drift={settings.fieldDrift}
          field={settings.fieldStyle}
        />
      ) : (
        <WaveformBackdrop row={item} player={player} opacity={settings.trace} />
      )}
      <motion.div
        className="hero"
        onPointerMove={
          word || reduced
            ? undefined
            : (event) => pointerVideoTilt(event, settings.videoTilt)
        }
        onPointerLeave={word || reduced ? undefined : clearVideoTilt}
        initial={{ scale: flight ? 1 : 0.93 }}
        animate={{ scale: 1 }}
        transition={{ duration: settings.duration, ease: [0.2, 0.8, 0.2, 1] }}
      >
        {word ? (
          <h1
            ref={heroTarget}
            data-record-hero
            data-detail-interactive
            style={{
              fontSize:
                "min(" +
                Math.min(24, 85 / glyphsFor(item.text).length) +
                "cqw, 23vh)",
            }}
          >
            <LiveWord
              word={item.text}
              code={item.categoryCode}
              language={item.language}
              settings={settings}
            />
          </h1>
        ) : (
          <>
            <video
              data-detail-interactive
              ref={player}
              data-record-hero
              src={failed ? undefined : item.videoPath}
              crossOrigin="anonymous"
              poster={item.thumbnailPath}
              autoPlay={Boolean(item.videoPath) && arrived}
              playsInline
              muted={muted || !present}
              onLoadedMetadata={event => {
                const video = event.currentTarget;
                if (flight?.playbackTime > 0 && flight.playbackTime < video.duration)
                  video.currentTime = flight.playbackTime;
              }}
              onEnded={event => {
                if (!present) return;
                const video = event.currentTarget;
                replayVideo(video).catch(() => {
                  if (video.isConnected && video.src) setBlocked(true);
                });
              }}
              onPlaying={() => setBlocked(false)}
              onError={() => setFailed(true)}
            />

            {!db.local && !item.videoPath && <span className="retry">{t("detail.stillPreview")}</span>}
            {(failed || blocked) && (
              <button
                data-detail-interactive
                className="retry"
                onClick={() => {
                  if (failed) setFailed(false);
                  else player.current?.play().catch(() => setBlocked(true));
                }}
              >
                {t(failed ? "detail.retry" : "detail.play")}
              </button>
            )}
          </>
        )}
      </motion.div>
      <motion.div
        className="facts"
        tabIndex={0}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        {word ? (
          <>
            <h2>
              {t("detail.matching")}{" "}

            </h2>
            <div className="strip">
              {related.map((row) => (
                <Preview
                  key={row.id}
                  row={row}
                  muted={muted}
                  tilt={settings.videoTilt}
                  onOpen={onOpen}
                />
              ))}
            </div>
          </>
        ) : (
          <h2 className="label-sentence">
            <span>{t("detail.labelHeading")}</span>
            {relatedWords.map((l, index) => (
              <React.Fragment key={l.id}>
                {index === 0 ? " " : language === "zh-Hant" ? "、" : ", "}
                <a key={l.id} href={link("label", l)} onClick={(event) => onOpen(event, "label", l)}>
                  <LiveWord
                    word={l.text}
                    code={l.categoryCode}
                    language={l.language}
                    settings={settings}
                  />
                </a>
              </React.Fragment>
            ))}
          </h2>
        )}
        <dl>
          {detail.lines.filter(line => !line.startsWith("ID:") &&
            (!word || !line.startsWith("Matching videos:"))).map((line) => {
            const [name, value] = localizeMetadata(line, t);
            return (
              <div key={line}>
                <dt><MetricTerm metric={line.split(": ")[0]} local={db.local}>{name}</MetricTerm></dt>
                <dd>{value}</dd>
              </div>
            );
          })}
        </dl>
        {!word && <DetailStats item={item} db={db} />}
        {auto && (
          <p className="machine">
            {t("detail.machine", { count: auto.samples })}
            <br />
            {auto.tags
              .slice(0, 6)
              .map((t) => t.text)
              .join(" · ")}
            <br />
            {t("detail.scene", { scene: auto.scenes[0]?.text ?? "" })}
          </p>
        )}
        {entries.length > 0 && (
          <h3 className="match-heading">
            {t(word ? "detail.closestLabels" : "detail.closestVideos")}{" "}
            <small>
              ({db.local
                ? t(word ? "lab.sharedFiles" : space === "pixel" ? "detail.colourSimilarity" : "lab.colourTags")
                : space === "pixel" && !word
                  ? t("detail.colourSimilarity")
                  : <MetricTerm metric="cosineSimilarity">{t("detail.cosineSimilarity")}</MetricTerm>})
            </small>
          </h3>
        )}
        {entries.map((entry) => {
          const r = index[kind].get(
            entry.sourceId === id ? entry.targetId : entry.sourceId,
          );
          return (
            <a key={r.id} className={word ? "match" : "match match-video"} href={link(kind, r)}
              aria-label={word ? undefined : r.title || r.id}
              onClick={(event) => onOpen(event, kind, r)}>
              {!word && <img src={r.thumbnailPath} alt="" />}
              {word && <LiveWord word={r.text} code={r.categoryCode} language={r.language} settings={settings} />}
              <i className="similarity-rank" aria-hidden="true">
                <b style={{left: `${(entry.similarity + 1) * 50}%`}} />
              </i>
              <small>{entry.similarity.toFixed(3)}</small>
            </a>
          );
        })}
      </motion.div>
    </motion.article>
  );
}
