import React, { useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ArrowDown, ArrowUpRight, Footprints, Globe } from "lucide-react";
import { GlassButton, ProgressCircle, Tooltip } from "@lenso/ui";
import map from "./map.webp";
import { Recordings } from "./About";
import OrganiserLinks from "./OrganiserLinks";
import journey from "./journey.json";
import pins from "./map-stops.json";
import journeyZh from "./locales/journey.zh-Hant.json";
import { useI18n } from "./i18n";
import { replayVideo } from "../site/assets/js/video-playback";
import {
  blendGeo,
  formatCoord,
  leftPrint,
  nearPin,
  rightPrint,
  sampleSteps,
  trailOpacity,
} from "./walk-map";
const snaps = [
  "pev0001",
  "phy0002",
  "pev0006",
  "pev0011",
  "pev0017",
  "pev0002",
];
const thumb = (id) => "assets/images/thumbnails/participants/" + id + ".jpg";
const workshop = (filename) => "assets/images/workshop/" + filename;
function smoothStep(start, end, value) {
  const t = gsap.utils.clamp(0, 1, (value - start) / (end - start));
  return t * t * (3 - 2 * t);
}
const floatPins = [0, 1, 2, 5, 6, 8];
const points = journey.flatMap((beat) =>
  [...beat.waypoints, beat.point].map(([x, y]) => [x * 16, y * 9]),
);
const pathD = points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
const footsteps = sampleSteps(journey);
const arcLength = points.reduce((distances, [x, y], i) => {
  const prev = points[i - 1];
  return [
    ...distances,
    (distances[i - 1] || 0) + (prev ? Math.hypot(x - prev[0], y - prev[1]) : 0),
  ];
}, []);
let pointIndex = -1;
const marks = journey.map(
  (beat) => arcLength[(pointIndex += beat.waypoints.length + 1)],
);
const recapFrom = journey.findIndex((beat) => beat.id === "return") + 1;
export default function Landing({
  start,
  about,
  switchLanguage,
  settings,
  reduced,
  stacked,
  busy,
  progress = 0,
  videos,
}) {
  const { language, t } = useI18n();
  const root = useRef();
  const [showRecaps, setShowRecaps] = useState(false);
  const [preview, setPreview] = useState(null);
  const [failed, setFailed] = useState(null);
  const pinStyle = settings.pinStyle || "glow";
  useLayoutEffect(() => {
    const read = root.current.querySelector(".story");
    const mapRegion = root.current.querySelector(".cartography");
    let touch, dragging;
    function wheelStory(event) {
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? read.clientHeight : 1;
      read.scrollTop += event.deltaY * unit;
    }
    function startTouch(event) {
      dragging = false;
      touch = event.touches.length === 1 ? event.touches[0].clientY : undefined;
    }
    function moveTouch(event) {
      if (touch === undefined || event.touches.length !== 1) return;
      const next = event.touches[0].clientY;
      if (!dragging && Math.abs(next - touch) < 6) return;
      dragging = true;
      event.preventDefault();
      read.scrollTop += touch - next;
      touch = next;
    }
    mapRegion.addEventListener("wheel", wheelStory, { passive: false });
    mapRegion.addEventListener("touchstart", startTouch, { passive: true });
    mapRegion.addEventListener("touchmove", moveTouch, { passive: false });
    return () => {
      mapRegion.removeEventListener("wheel", wheelStory);
      mapRegion.removeEventListener("touchstart", startTouch);
      mapRegion.removeEventListener("touchmove", moveTouch);
    };
  }, []);
  useLayoutEffect(() => {
    const scope = gsap.context(() => {

      const floats = gsap.utils.toArray(".snapshot");
      const clean = [];
      const floatTweens = [];
      floats.forEach((el) => {
        el.dataset.near = "false";
        el.style.opacity = "0";
      });
      if (settings.floaters && !reduced) floats.forEach((el, i) => {
        const phase = i * 2.39996;
        const duration = settings.floatSeconds * (.80 + .085 * i);
        const pose = { life: 0 };
        const place = gsap.quickSetter(el, "css");
        const tween = gsap.to(pose, {
          life: 1, duration, repeat: -1, repeatDelay: duration * .24, ease: "none",
          onUpdate() {
            if (el.dataset.near !== "true") return;
            const t = pose.life;
            const buoyancy = 1 - Math.pow(1 - t, 1.35);
            const sway = Math.sin(phase + t * 5.8) * (5 + t * 8)
              + Math.sin(phase * .7 + t * 12.3) * 2.6 * t;
            const visible = smoothStep(0, .18, t)
              * (1 - smoothStep(.61, 1, t));
            place({
              x: sway, y: 9 - (38 + i % 3 * 8) * buoyancy,
              rotation: Math.sin(t * 5.5 + phase) * 5 + Math.sin(t * 10 + phase) * 1.2,
              scale: .68 + buoyancy * .37,
              opacity: visible * .88,
            });
          },
        });
        tween.totalTime(duration * [.42, .77, .21, .57, 1.03, .32][i]);
        tween.pause();
        floatTweens[i] = tween;
        const pause = () => tween.pause();
        const resume = () => {
          if (el.dataset.near === "true" && !el.matches(":hover, :focus-visible")) tween.resume();
        };
        el.addEventListener("pointerenter", pause);
        el.addEventListener("pointerleave", resume);
        el.addEventListener("focus", pause);
        el.addEventListener("blur", resume);
        clean.push(() => {
          el.removeEventListener("pointerenter", pause);
          el.removeEventListener("pointerleave", resume);
          el.removeEventListener("focus", pause);
          el.removeEventListener("blur", resume);
        });
      });
      const dismiss = event => {
        if (!event.target.closest(".snapshot")) setPreview(null);
      };
      root.current.addEventListener("pointerdown", dismiss);
      const landing = root.current;
      const path = root.current.querySelector("path.track");
      const guide = root.current.querySelector(".route-guide");
      const layer = root.current.querySelector(".plane");
      const walker = root.current.querySelector(".walker");
      const coords = root.current.querySelector(".map-coords");
      const prints = [...root.current.querySelectorAll(".footstep")];
      const gait = root.current.querySelector(".footsteps");
      const read = root.current.querySelector(".story");
      const cue = read.querySelector(".route-heading");
      const chapters = [...read.querySelectorAll("[data-route-beat]")];
      const photos = chapters.flatMap(chapter => [...chapter.querySelectorAll(".walk-photo")]);
      const startControl = root.current.querySelector(".start");
      const startButton = startControl.querySelector("button");
      const ctaSlot = read.querySelector(".closing-cta-slot");
      const archive = ctaSlot.closest(".chapter");
      const caption = startButton.querySelector(".dataset-caption");
      const cta = { progress: 0 };
      const compactLabel = t("landing.dataset");
      const expandedLabel = t("landing.exploreDataset");
      const photoTimers = new Map();
      let centerPhotos = new Set();
      let startBox, endBox, captionWidths;
      function renderCTA() {
        const p = cta.progress;
        const mix = (a, b) => gsap.utils.interpolate(a, b, p);
        const x = (endBox.left - startBox.left) * p;
        const y = (endBox.top - startBox.top) * p;
        startControl.style.transform = `translate(${x}px, ${y}px)`;
        startControl.style.setProperty("--cta-width", `${mix(startBox.width, endBox.width)}px`);
        startControl.style.setProperty("--cta-height", `${mix(startBox.height, endBox.height)}px`);
        startControl.style.setProperty("--cta-size", `${mix(startBox.fontSize, endBox.fontSize)}px`);
        startControl.style.setProperty("--cta-label", smoothStep(.52, .78, p));
        if (captionWidths) startControl.style.setProperty("--cta-caption", `${gsap.utils.interpolate(...captionWidths, smoothStep(.25, .78, p))}em`);
        if (!busy) startButton.setAttribute("aria-label", p >= .65 ? expandedLabel : compactLabel);
      }
      const updateCTA = gsap.quickTo(cta, "progress", {
        duration: 0.65,
        ease: "power2.out",
        onUpdate: renderCTA,
      });
      const progress = { t: 0 };
      const markers = root.current.querySelectorAll(".pin");
      let activeMarker;
      let lastT = 0;
      let lastMove = 0;
      let direction = 1;
      let recapsOn = false;
      let gaitTimer;
      const home = { point: [50, 50], zoom: 1, bearing: 0, pitch: 0 };
      function render() {
        const t = progress.t;
        const i = Math.min(Math.floor(t), journey.length - 1),
          fraction = t - i;
        const from = i ? journey[i - 1] : home,
          to = journey[i];
        const blend = (a, b) => gsap.utils.interpolate(a, b, fraction);
        const hold = from.hold ?? 0;
        const step = Math.max(0, (fraction - hold) / (1 - hold));
        const distance = gsap.utils.interpolate(marks[i - 1] || 0, marks[i], step);
        const p = guide.getPointAtLength(distance);
        const target =
          i === 0
            ? [
                blend(home.point[0], to.point[0]),
                blend(home.point[1], to.point[1]),
              ]
            : [p.x / 16, p.y / 9];
        // Draw in the same 16:9 coordinates as the walker. A non-scaling
        // dashed stroke would measure the reveal in screen pixels at each zoom.
        const visited = points.filter((_, index) => arcLength[index] <= distance);
        path.setAttribute("d", "M" + visited.join(" L") + " L" + p.x + "," + p.y);
        walker.setAttribute("cx", p.x);
        walker.setAttribute("cy", p.y);
        walker.style.opacity = Math.min(1, t * 3);
        const geoTo = to.geo;
        const geoFrom = i ? from.geo : geoTo;
        const [lat, lng] = blendGeo(geoFrom, geoTo, i ? step : 1);
        if (coords) coords.textContent = formatCoord(lat, lng);
        let lead = -1;
        prints.forEach((print, index) => {
          const fade = trailOpacity(distance, footsteps[index].d);
          print.style.opacity = String(fade * 0.9);
          print.dataset.shown = fade > 0.02 ? "true" : "false";
          if (fade > 0.02) lead = index;
        });
        prints.forEach((print, index) => {
          print.dataset.lead = index === lead ? "true" : "false";
        });
        floats.forEach((el, index) => {
          const near = nearPin([p.x, p.y], pins[floatPins[index]]);
          const wasNear = el.dataset.near === "true";
          el.dataset.near = near ? "true" : "false";
          const tween = floatTweens[index];
          if (near) {
            if (reduced || !tween) el.style.opacity = "0.68";
            else if (!wasNear && !el.matches(":hover, :focus-visible")) tween.resume();
          } else {
            tween?.pause();
            el.style.opacity = "0";
            el.style.removeProperty("transform");
            if (wasNear) setPreview((current) => (current === snaps[index] ? null : current));
          }
        });
        const now = performance.now();
        const delta = t - lastT;
        if (Math.abs(delta) > 0.0008) {
          lastMove = now;
          direction = delta > 0 ? 1 : -1;
        }
        lastT = t;
        if (gait) {
          const moving = !reduced && now - lastMove < 160;
          gait.dataset.gait = moving ? (direction > 0 ? "walk" : "back") : "still";
          clearTimeout(gaitTimer);
          if (moving) gaitTimer = setTimeout(() => {
            if (gait) gait.dataset.gait = "still";
          }, 180);
        }
        const nextRecaps = !stacked && t >= recapFrom - 0.35;
        if (nextRecaps !== recapsOn) {
          recapsOn = nextRecaps;
          setShowRecaps(nextRecaps);
        }
        const nextMarker = markers[journey[Math.round(t) - 1]?.stop];
        if (activeMarker !== nextMarker) {
          activeMarker?.removeAttribute("aria-current");
          nextMarker?.setAttribute("aria-current", "location");
          activeMarker = nextMarker;
        }
        if (reduced) return;

        // Clamp in the rotated map's local axes so the corners always cover
        // the viewport. Only the camera writes a transform on this element.
        const angle = blend(from.bearing, to.bearing);
        const radians = angle * Math.PI / 180;
        const cos = Math.abs(Math.cos(radians));
        const sin = Math.abs(Math.sin(radians));
        const pitch = Math.cos(blend(from.pitch, to.pitch) * Math.PI / 180);
        const frame = layer.parentElement;
        const w = frame.clientWidth, h = frame.clientHeight;
        const width = layer.offsetWidth, height = layer.offsetHeight;
        if (!width || !height) return;
        const extentX = w * cos + h * sin;
        const extentY = h * cos + w * sin;
        const zoom = Math.max(
          1 + (blend(from.zoom, to.zoom) - 1) * (settings.mapZoom - 1) / .55,
          (extentX + 2) / width, (extentY + 2) / (height * pitch),
        );
        function shift(value, span, extent) {
          const slack = Math.max(0, (span - extent) / 2 - 1);
          return gsap.utils.clamp(-slack, slack, (.5 - value / 100) * span);
        }
        const x = shift(target[0], width * zoom, extentX);
        const y = shift(target[1], height * zoom * pitch, extentY);
        layer.style.transform = `rotate(${angle}deg) translate3d(${x}px,${y}px,0) scale(${zoom},${zoom * pitch})`;
      }
      const update = gsap.quickTo(progress, "t", {
        duration: settings.mapEase,
        ease: "power2.out",
        onUpdate: render,
      });
      let offsets = [];
      let revealAt = 0;
      let archiveTop = 0;
      let photoBands = [];
      function measure() {
        const top = read.getBoundingClientRect().top;
        revealAt = cue.getBoundingClientRect().bottom - top + read.scrollTop;
        archiveTop = archive.getBoundingClientRect().top - top + read.scrollTop;
        photoBands = photos.map(photo => {
          const box = photo.getBoundingClientRect();
          return [photo, box.top + box.height * .5 - top + read.scrollTop];
        });
        const anchors = new Map(chapters.map((chapter) => [
          chapter.dataset.routeBeat,
          chapter.getBoundingClientRect().top - top + read.scrollTop - read.clientHeight * 0.4,
        ]));
        offsets = [0, ...journey.map(({ id }) => anchors.get(id))];
        // A map-only stop still gets a scroll waypoint between its neighbours.
        for (let i = 1; i < offsets.length; i++) {
          if (offsets[i] !== undefined) continue;
          let next = i + 1;
          while (next < offsets.length && offsets[next] === undefined) next++;
          const previousDistance = marks[i - 2] ?? 0;
          const nextOffset = offsets[next] ?? read.scrollHeight - read.clientHeight;
          const span = (marks[next - 1] ?? marks.at(-1)) - previousDistance;
          const fraction = span > 0 ? (marks[i - 1] - previousDistance) / span : 0;
          offsets[i] = gsap.utils.interpolate(offsets[i - 1], nextOffset, fraction);
        }
        gsap.set(startControl, { clearProps: "transform,width,height,--cta-width,--cta-height,--cta-size,--cta-caption" });
        const rect = startButton.getBoundingClientRect();
        const slot = ctaSlot.getBoundingClientRect();
        startBox = {
          left: rect.left, top: rect.top, width: rect.width, height: rect.height,
          fontSize: parseFloat(getComputedStyle(startButton).fontSize),
        };
        captionWidths = busy ? null : [...caption.children].map(node =>
          node.getBoundingClientRect().width / startBox.fontSize);
        endBox = {
          left: slot.left,
          top: slot.top + read.scrollTop - (read.scrollHeight - read.clientHeight),
          width: slot.width, height: slot.height,
          fontSize: parseFloat(getComputedStyle(ctaSlot).fontSize),
        };
        gsap.set(startControl, { width: startBox.width, height: startBox.height });
        renderCTA();
      }
      function move() {
        if (!offsets.length) measure();
        const y = read.scrollTop;
        if (stacked) {
          // Use the full landing height so collapsing the map cannot move its own scroll threshold.
          const exit = smoothStep(archiveTop - landing.clientHeight * .28, archiveTop, y);
          landing.style.setProperty("--map-exit", exit.toFixed(4));
          layer.parentElement.inert = exit >= .9999;
        }
        const reveal = y >= revealAt;
        startControl.inert = !reveal;
        startControl.dataset.visible = String(reveal);
        const center = y + read.clientHeight * .5;
        const nextPhotos = new Set();
        for (const [photo, position] of photoBands) {
          if (Math.abs(position - center) > read.clientHeight * .18) continue;
          nextPhotos.add(photo);
          if (centerPhotos.has(photo)) continue;
          clearTimeout(photoTimers.get(photo));
          photo.dataset.inColor = "";
          photoTimers.set(photo, setTimeout(() => {
            delete photo.dataset.inColor;
            photoTimers.delete(photo);
          }, 1200));
        }
        centerPhotos = nextPhotos;
        const remaining = read.scrollHeight - read.clientHeight - y;
        const enlargement = 1 - smoothStep(0, read.clientHeight * 0.65, remaining);
        if (reduced) {
          cta.progress = Number(enlargement >= .95);
          renderCTA();
        } else updateCTA(enlargement);
        let i = offsets.findIndex((k) => k > y) - 1;
        if (i < 0) i = offsets.length - 2;
        const t =
          i +
          gsap.utils.clamp(
            0,
            1,
            (y - offsets[i]) / Math.max(1, offsets[i + 1] - offsets[i]),
          );
        if (reduced) {
          progress.t = t;
          render();
        } else update(t);
      }
      const resize = new ResizeObserver(() => {
        measure();
        move();
      });
      resize.observe(read);
      resize.observe(layer.parentElement);
      chapters.forEach((chapter) => resize.observe(chapter));
      render();
      move();
      read.addEventListener("scroll", move, { passive: true });
      return () => {
        clean.forEach(remove => remove());
        landing.removeEventListener("pointerdown", dismiss);
        activeMarker?.removeAttribute("aria-current");
        resize.disconnect();
        layer.style.removeProperty("transform");
        landing.style.removeProperty("--map-exit");
        if (stacked) layer.parentElement.inert = false;
        floats.forEach(el => {
          el.style.removeProperty("transform");
          el.style.removeProperty("opacity");
        });
        read.removeEventListener("scroll", move);
        photoTimers.forEach((timer, photo) => {
          clearTimeout(timer);
          delete photo.dataset.inColor;
        });
        gsap.set(startControl, { clearProps: "transform,width,height,--cta-width,--cta-height,--cta-size,--cta-label,--cta-caption" });
        clearTimeout(gaitTimer);
      };
    }, root);
    return () => scope.revert();
  }, [
    settings.floatSeconds,
    settings.floaters,
    settings.mapZoom,
    settings.mapEase,
    busy,
    language,
    reduced,
    stacked,
  ]);
  return (
    <main className="landing" ref={root}>
      <div className="story" tabIndex={0} aria-label={t("landing.story")}>
        <section className="opening">
          <div className="mast micro">
            <button className="landing-about" type="button" onClick={about}>
              {t("panel.About")}
            </button>
            <button
              className="landing-about landing-language"
              type="button"
              aria-label={t("action.language")}
              onClick={switchLanguage}
            >
              {language === "en" ? "繁體中文" : "English"}
            </button>
          </div>
          <div className="title">
            <h1>
              {t("brand.name")}<span lang="zh-Hant">{t("brand.region")}</span>
            </h1>
            <p>{t("landing.subtitle")}</p>
            <p><OrganiserLinks text={t("landing.intro")} /></p>
            <a className="landing-event" href="https://luma.com/27f132bt">
              <Globe size={16} aria-hidden="true" /> {t("landing.eventPage")}
            </a>
          </div>
          <h2 className="route-heading">
            <Footprints size={22} aria-hidden="true" />
            <span>{t("landing.routeTitle")}</span>
            <ArrowDown size={18} aria-hidden="true" />
          </h2>
        </section>
        {journey.filter((beat) => !beat.mapOnly).map((beat) => {
          const copy = language === "zh-Hant" ? journeyZh[beat.id] : beat;
          const photo = beat.photo === undefined ? beat.id + ".jpg" : beat.photo;
          return (
            <section className="chapter" key={beat.id} data-route-beat={beat.id}>
              {beat.id !== "archive" && (
                <div className="chapter-time micro">
                  <time>{beat.time}</time>
                  <span>{copy.address}</span>
                </div>
              )}
              <h2>{copy.title}</h2>
              {copy.paragraphs.map((text) => <p key={text}>{text}</p>)}
              {photo && <figure className="walk-photo">
                <img src={workshop(photo)} alt={t("landing.workshopPhoto." + beat.id)}
                  loading="lazy" decoding="async" />
              </figure>}
              {beat.id === "archive" && <>
                {stacked && <div className="landing-recaps closing-recaps"><Recordings /></div>}
                <div className="closing-cta-slot" aria-hidden="true" />
              </>}
            </section>
          );
        })}
      </div>
      <div className="cartography" role="region" aria-label={t("landing.map")} data-pin-style={pinStyle}>
        <div className="plane">
          <img className="map" src={map} alt="" />
          <svg
            className="journey"
            viewBox="0 0 1600 900"
            preserveAspectRatio="none"
          >
            <path
              d={pathD}
              className="route-guide"
              fill="none"
              stroke="#eee"
              strokeWidth={settings.routeWidth}
              vectorEffect="non-scaling-stroke"
              strokeDasharray="2 5"
            />
            <path
              className="track"
              d={pathD}
              fill="none"
              stroke="white"
              strokeWidth={settings.routeWidth}
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
            />
            <g className="footsteps" data-gait="still" style={{ "--print": settings.routeWidth }}>
              {footsteps.map((step, index) => (
                <g
                  className="footstep"
                  key={index}
                  data-shown="false"
                  data-lead="false"
                  data-side={step.side > 0 ? "right" : "left"}
                  transform={`translate(${step.x} ${step.y}) rotate(${step.angle}) scale(1.175)`}
                >
                  <path d={step.side > 0 ? rightPrint : leftPrint} />
                </g>
              ))}
            </g>
            <ellipse
              className="walker"
              rx="5"
              ry="5"
              fill="white"
              opacity="0"
            />
          </svg>
          {pins.map(({ point: [x, y], en, zh, color, side }, i) => {
            const id = snaps[floatPins.indexOf(i)];
            const clip = id && videos?.find(row => row.id === id);
            const name = language === "zh-Hant" ? zh : en;
            return (
              <span className="pin" key={en} data-side={side} data-stop={i}
                style={{ left: x + "%", top: y + "%", "--pin": color }}>
                <span className="map-label">{name}</span>
                {id && settings.floaters && (
                  <button type="button" className="snapshot" aria-label={t("landing.preview", {name})}
                    onPointerEnter={event => { if (event.pointerType !== "touch") setPreview(id); }}
                    onPointerLeave={event => { if (event.pointerType !== "touch") setPreview(null); }}
                    onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setPreview(id); }} onBlur={() => setPreview(null)}
                    onClick={event => { if (event.nativeEvent.pointerType === "touch") setPreview(value => value === id ? null : id); else setPreview(id); }}
                    data-preview={preview === id}
                    data-near={floatPins.indexOf(i) === 0 ? "true" : "false"}>
                    <img src={thumb(id)} alt="" />
                    {preview === id && clip?.videoPath && failed !== id && (
                      <video src={clip.videoPath} autoPlay muted playsInline
                        aria-hidden="true" onError={() => setFailed(id)}
                        onEnded={event => {
                          const video = event.currentTarget;
                          replayVideo(video).catch(() => {
                            if (video.isConnected) setFailed(id);
                          });
                        }} />
                    )}
                  </button>
                )}
              </span>
            );
          })}
        </div>
        <div className="map-top micro">
          <span className="map-coords" aria-label={t("landing.coords")}>
            {formatCoord(journey[0].geo[0], journey[0].geo[1])}
          </span>
        </div>
        {!stacked && showRecaps && <div className="landing-recaps map-recaps"><Recordings /></div>}
      </div>
      <div className="start" data-visible="false" inert>
        <Tooltip.Root toggleable disabled={!busy} delay={180}>
          <Tooltip.Trigger
            render={<GlassButton size="md" variant="default" />}
            aria-label={t(busy ? "landing.preparing" : "landing.dataset")}
            onClick={() => { if (!busy) start(); }}
          >
            <span className="dataset-caption" aria-hidden="true">
              <span>{t(busy ? "landing.preparing" : "landing.dataset")}</span>
              {!busy && <span>{t("landing.exploreDataset")}</span>}
            </span>
            {busy ? (
              <ProgressCircle.Root value={progress} aria-label={t("landing.preparing")} size="sm">
                <ProgressCircle.Track>
                  <ProgressCircle.TrackCircle />
                  <ProgressCircle.FillCircle />
                </ProgressCircle.Track>
              </ProgressCircle.Root>
            ) : <ArrowUpRight className="dataset-arrow" aria-hidden="true" />}
          </Tooltip.Trigger>
          <Tooltip.Content side="top" sideOffset={12} className="landing-progress-tip">
            <strong>{progress}%</strong> {t("landing.progressHelp")}
          </Tooltip.Content>
        </Tooltip.Root>
      </div>
    </main>
  );
}
