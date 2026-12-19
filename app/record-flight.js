import { gsap } from "gsap";

export function detailHeroRect(target, fallbackAspect) {
  const box = (target.querySelector(".word") ?? target).getBoundingClientRect();
  if (target.tagName !== "VIDEO") return box;
  const aspect =
    target.videoWidth && target.videoHeight
      ? target.videoWidth / target.videoHeight
      : fallbackAspect;
  if (!(aspect > 0)) return box;
  const height = Math.min(box.height, box.width / aspect);
  const width = height * aspect;
  return {
    left: box.left + (box.width - width) / 2,
    top: box.top + (box.height - height) / 2,
    width,
    height,
  };
}

let flightIds = 0;

export function makeFlightGhost(target, poster, direction, origin) {
  let ghost;
  if (target.tagName === "VIDEO") {
    const video = origin?.tagName === "VIDEO" ? origin : direction === "return" ? target : null;
    if (video?.readyState >= 2 && video.videoWidth) {
      const frame = document.createElement("canvas");
      const scale = Math.min(
        1,
        960 / Math.max(video.videoWidth, video.videoHeight),
      );
      frame.width = Math.round(video.videoWidth * scale);
      frame.height = Math.round(video.videoHeight * scale);
      try {
        frame
          .getContext("2d")
          .drawImage(video, 0, 0, frame.width, frame.height);
        ghost = frame;
      } catch {}
    }
    if (!ghost) {
      ghost = document.createElement("img");
      ghost.src = poster;
      ghost.alt = "";
    }
  } else {
    const word = target.querySelector(".word");
    const style = getComputedStyle(word ?? target);
    ghost = document.createElement("span");
    if (word) {
      const clone = word.cloneNode(true);
      const filter = clone.querySelector("filter");
      if (filter) {
        filter.id += "-flight-" + (++flightIds);
        clone.querySelector(".glyphs").style.filter = "url(#" + filter.id + ")";
      }
      // Lock the clone to the measured hero before it leaves the size container.
      clone.style.fontSize = style.fontSize;
      clone.style.lineHeight = style.lineHeight;
      ghost.append(clone);
      const live = word.querySelectorAll(".glyph");
      const travelling = clone.querySelectorAll(".glyph");
      ghost.syncLetters = () => travelling.forEach((glyph, i) => {
        glyph.style.transform = live[i].style.transform;
      });
    } else ghost.textContent = target.textContent;
    Object.assign(ghost.style, {
      color: style.color,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      letterSpacing: style.letterSpacing,
    });
  }
  ghost.className = "record-flight";
  ghost.dataset.direction = direction;
  ghost.setAttribute("aria-hidden", "true");
  return ghost;
}

// If a visitor dismisses the record mid-flight, reverse from the position
// already visible on screen. No jump to the detail view's final layout.
const entries = new WeakMap();

// Pin the pressed frame above the stage before the route and backdrop change.
export function pinStageRecord(from) {
  if (!from?.surface) return;
  const still = from.surface;
  showOverlay(still, from);
  still.className = "record-flight pinned-record";
  const timeout = setTimeout(() => still.remove(), 650);
  from.unpin = () => { clearTimeout(timeout); still.remove(); };
}

function showOverlay(element, rect) {
  Object.assign(element.style, {
    left: rect.left + "px",
    top: rect.top + "px",
    width: rect.width + "px",
    height: rect.height + "px",
  });
  document.body.append(element);
}

function mergeLabelSurfaces(ghost, scenic, returning) {
  const carrier = document.createElement("span");
  carrier.className = "record-flight flight-label";
  carrier.dataset.direction = returning ? "return" : "enter";
  carrier.setAttribute("aria-hidden", "true");
  scenic.className = "scenic-glyph";
  scenic.removeAttribute("style");
  ghost.classList.remove("record-flight");
  ghost.classList.add("flight-word");
  carrier.append(scenic, ghost);
  carrier.syncLetters = ghost.syncLetters;
  carrier.blend = (progress) => {
    const mix = returning
      ? gsap.utils.clamp(0, 1, (progress - .56) / .39)
      : 1 - gsap.utils.clamp(0, 1, (progress - .42) / .52);
    scenic.style.opacity = mix;
    ghost.style.opacity = 1 - mix;
  };
  carrier.blend(0);
  return carrier;
}

export function flyIntoDetail(hero, poster, from, to, arrived) {
  let ghost = makeFlightGhost(hero, poster, "enter", from.element);
  from.unpin?.();
  if (from.surface) {
    if (hero.tagName === "VIDEO") {
      ghost = from.surface;
      ghost.className = "record-flight";
      ghost.dataset.direction = "enter";
      ghost.setAttribute("aria-hidden", "true");
    } else ghost = mergeLabelSurfaces(ghost, from.surface, false);
  }
  if (!from.stage) ghost.dataset.transfer = "related";
  hero.style.visibility = "hidden";
  const source = from.element;
  const visibility = source?.style.visibility;
  if (source) source.style.visibility = "hidden";
  const cancel = flyRecord(ghost, from, to, () => {
    entries.delete(hero);
    if (source) source.style.visibility = visibility;
    if (hero.dataset.returning !== "true") hero.style.visibility = "";
    arrived?.();
  }, {hero});
  entries.set(hero, { ghost, cancel });
  return cancel;
}

export function startReturn(ghost, from, to, finish) {
  if (ghost.tagName === "CANVAS" && to.surface) {
    // Blend the playing frame into the precise still that the GPU will reveal.
    const context = ghost.getContext("2d");
    const frame = document.createElement("canvas");
    frame.width = ghost.width;
    frame.height = ghost.height;
    frame.getContext("2d").drawImage(ghost, 0, 0);
    ghost.blend = progress => {
      if (progress <= .55) return;
      context.drawImage(frame, 0, 0);
      context.globalAlpha = gsap.utils.clamp(0, 1, (progress - .55) / .4);
      context.drawImage(to.surface, 0, 0, ghost.width, ghost.height);
      context.globalAlpha = 1;
    };
  }
  return flyRecord(
    to.surface && ghost.tagName === "SPAN" ? mergeLabelSurfaces(ghost, to.surface, true) : ghost,
    from, to, finish,
  );
}

export function interruptEntry(hero) {
  const entry = entries.get(hero);
  if (!entry) return null;
  const rect = entry.ghost.getBoundingClientRect();
  entry.cancel();
  return rect;
}

export function flyRecord(ghost, from, to, onFinish, {hero} = {}) {
  showOverlay(ghost, to);
  const finish = () => {
    if (!ghost.isConnected) return;
    if (hero) {
      hero.style.opacity = "";
      hero.style.visibility = "";
    }
    onFinish();
    ghost.remove();
  };
  let handoff;
  let timer;
  const video = hero?.tagName === "VIDEO" ? hero : null;
  function reveal() {
    if (handoff || !ghost.isConnected) return;
    clearTimeout(timer);
    video.removeEventListener("loadeddata", reveal);
    video.removeEventListener("error", reveal);
    handoff = gsap.to(ghost, {opacity: 0, duration: .14, onComplete: finish});
  }
  function land() {
    if (!video) return finish();
    // The incoming frame stays opaque until a decoded frame or poster is behind it.
    video.style.visibility = "";
    if (video.readyState >= 2 || video.error || !video.currentSrc) return reveal();
    video.addEventListener("loadeddata", reveal, {once:true});
    video.addEventListener("error", reveal, {once:true});
    timer = setTimeout(reveal, 450);
  }
  const tween = gsap.fromTo(
    ghost,
    {
      x: from.left - to.left,
      y: from.top - to.top,
      scaleX: from.width / to.width,
      scaleY: from.height / to.height,
    },
    {
      x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.58, ease: "power3.inOut",
      onUpdate() {
        ghost.syncLetters?.();
        const progress = this.progress();
        ghost.blend?.(progress);
      },
      onComplete: land,
    },
  );
  return () => {
    clearTimeout(timer);
    video?.removeEventListener("loadeddata", reveal);
    video?.removeEventListener("error", reveal);
    handoff?.kill();
    tween.kill();
    finish();
  };
}
