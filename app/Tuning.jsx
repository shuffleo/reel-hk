import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { choices } from "./toolbar-icons";
import { layouts, zoomBounds, engineMode, sizeKnobsFor } from "./state";
import { Pane } from "tweakpane";
import { VIEW_SETTING_RANGES } from "../site/assets/js/visualization-utils";
import { useI18n } from "./i18n";
import { letterMotionDefaults } from "../site/assets/js/letter-motion";

export default function Tuning({
  settings,
  onChange,
  engine,
  view,
  resetSettings,
}) {
  const [iconHost, setIconHost] = React.useState(null);
  const ref = useRef(null),
    live = useRef({});
  const { t } = useI18n();
  live.current = { settings, onChange, view, resetSettings };

  useEffect(() => {
    const state = { ...live.current.settings };
    const pane = new Pane({ container: ref.current, title: t("tune.title") });
    const folder = (name, expanded = false) =>
      pane.addFolder({ title: t("tune." + name), expanded });
    const range = (min, max, step) => ({ min, max, step });
    const add = (host, key, options = {}) =>
      host
        .addBinding(state, key, { label: t("tune." + key), ...options })
        .on("change", ({ value }) => live.current.onChange(key, value));
    const surface = folder("surface", true);
    add(surface, "blur", range(0, 48, 1));
    add(surface, "opacity", range(0.64, 0.97, 0.01));
    add(surface, "frost", range(0, 1, 0.01));
    add(surface, "tint", range(0, 1, 0.01));
    add(surface, "duration", range(0.18, 1.35, 0.01));
    add(surface, "layoutSeconds", range(0.12, 1.5, 0.01));

    const picker = folder("iconChoices");
    setIconHost(picker.element.lastElementChild);
    let refreshZoom;
    const limits = folder("zoomLimits");
    add(limits, "showBeamsView");
    for (const [type, modes] of Object.entries(layouts)) {
      const group = limits.addFolder({ title: t("type."+type), expanded: type === view.type });
      for (const mode of modes) {
        const key = type+"_"+mode;
        const update = event => {
          if (event.last && type === view.type && mode === view.mode) refreshZoom?.();
        };
        add(group,"min_"+key,{ ...range(10,100,1), label:t("mode."+mode)+" · "+t("tune.minimum") }).on("change",update);
        add(group,"max_"+key,{ ...range(100,1500,1), label:t("mode."+mode)+" · "+t("tune.maximum") }).on("change",update);
      }
    }
    const links = folder("links");
    add(links, "linkStyle", {
      options: {
        [t("tune.hairline")]: "hairline",
        [t("tune.slime")]: "slime",
        [t("tune.signal")]: "signal",
      },
    });
    add(links, "linkWidth", range(0.8, 6, 0.1));
    add(links, "linkSpeed", range(0, 2, 0.05));
    add(links, "linkOpacity", range(0.1, 0.8, 0.01));

    const labels = folder("labels");
    add(labels, "gooEnabled");
    add(labels, "gooAmount", range(0, 1, 0.01));
    add(labels, "goo", {
      options: {
        [t("tune.wiggle")]: "Wiggle",
        [t("tune.merge")]: "Soft merge",
        [t("tune.still")]: "Still",
      },
    });
    add(labels, "intensity", range(0, 2, 0.02));
    for (const key of Object.keys(letterMotionDefaults)) {
      add(labels, key, range(0, key === "letterVariety" ? 1 : 2, 0.02));
    }
    add(labels, "labelColors");
    add(labels, "trace", range(0, 0.9, 0.01));
    add(labels, "fieldDetail", range(12, 66, 1));
    add(labels, "fieldDrift", range(0, 1.7, 0.01));

    const performance = folder("performance");
    add(performance, "motionCurve", {
      options: { [t("tune.glide")]: "glide", [t("tune.spring")]: "spring", [t("tune.gather")]: "gather" },
    });
    add(performance, "retireSeconds", range(.18, .9, .02));
    add(performance, "inkStyle", {
      options: { [t("tune.gooInk")]: "goo", [t("tune.echoInk")]: "echo", [t("tune.prismInk")]: "prism" },
    });
    add(performance, "inkEnergy", range(0, 1, .02));
    add(performance, "fieldStyle", {
      options: { [t("tune.etch")]: "etch", [t("tune.scan")]: "scan", [t("tune.vortex")]: "vortex" },
    });

    const piles = folder("piles", view.mode === "beams");
    add(piles, "pileTheme", {
      options: {
        [t("tune.folder")]: "folder", [t("tune.labelTag")]: "tag", [t("beams.atlas")]: "atlas",
        [t("beams.loose")]: "loose", [t("beams.index")]: "index",
      },
    });
    add(piles, "folderColor", range(0, 1, 0.01));
    add(piles, "folderReveal", range(0, 1.2, 0.02));
    add(piles, "pileSpread", range(1, 2.6, 0.05));
    add(piles, "pileSeconds", range(0.2, 1.2, 0.01));
    add(piles, "pileStagger", range(0, 0.09, 0.002));
    add(piles, "videoTilt", range(0, 12, 0.5));

    const map = folder("map");
    add(map, "mapZoom", range(1, 2, 0.01));
    add(map, "mapEase", range(0.12, 1.4, 0.01));
    add(map, "floaters");
    add(map, "floatSeconds", range(3, 16, 0.1));
    add(map, "routeWidth", range(1, 5, 0.1));
    add(map, "pinStyle", {
      options: {
        [t("tune.pinGlow")]: "glow",
        [t("tune.pinCrosshair")]: "crosshair",
        [t("tune.pinSprout")]: "sprout",
        [t("tune.pinRegister")]: "register",
      },
    });

    const pending = new Map();
    let frame;
    function commitKnobs() {
      if (frame) cancelAnimationFrame(frame);
      frame = null;
      for (const [name, value] of pending) engine?.tune(name, value);
      pending.clear();
    }
    if (engine) {
      const cameraFolder = folder("camera");
      add(cameraFolder, "pixelLimit", range(1, 2.5, 0.25));
      add(cameraFolder, "orbitSpeed", range(0.02, 2, 0.01));
      const knobs = engine.getKnobs();
      const bind = (host, name, options = {}) =>
        host
          .addBinding(knobs, name, { label: t("tune." + name), ...options })
          .on("change", ({ value }) => {
            pending.set(name, value);
            if (!frame) frame = requestAnimationFrame(commitKnobs);
          });
      let zoomBinding;
      refreshZoom = () => {
        zoomBinding?.dispose();
        const { min, max } = zoomBounds(state, view);
        knobs.zoom = Math.max(min, Math.min(max, engine.getKnobs().zoom));
        if (min !== max) zoomBinding = bind(cameraFolder, "zoom", { ...range(min,max,1), index:2 });
        else zoomBinding = null;
      };
      refreshZoom();
      bind(cameraFolder, "panStep", range(0, 500, 1));
      bind(cameraFolder, "crosshair");
      cameraFolder
        .addButton({ title: t("tune.copyPose") })
        .on("click", async () => {
          const text = JSON.stringify(engine.pose());
          try {
            await navigator.clipboard.writeText(text);
          } catch {
            window.prompt(t("tune.copyPose"), text);
          }
        });

      const stored = engine.getViewKnobs?.() ?? {};
      const sizes = pane.addFolder({ title: t("tune.sizeSpacing") });
      for (const [type, modes] of Object.entries(layouts)) {
        const group = sizes.addFolder({
          title: t("type." + type),
          expanded: type === view.type,
        });
        for (const mode of modes) {
          const [representation, layoutName] = engineMode({ type, mode });
          const key = representation + "/" + layoutName;
          const viewKnobs = stored[key];
          if (!viewKnobs) continue;
          const viewFolder = group.addFolder({
            title: t("mode." + mode),
            expanded: type === view.type && mode === view.mode,
          });
          for (const name of sizeKnobsFor(type, mode)) {
            if (!Number.isFinite(viewKnobs[name])) continue;
            viewFolder
              .addBinding(viewKnobs, name, {
                label: t("tune." + name),
                ...VIEW_SETTING_RANGES[name],
              })
              .on("change", ({ value }) =>
                engine.tuneView(representation, layoutName, name, value),
              );
          }
        }
      }
      const layout = pane.addFolder({
        title: t("type." + view.type) + " · " + t("mode." + view.mode),
      });
      const sized = new Set(sizeKnobsFor(view.type, view.mode));
      for (const [name, limits] of Object.entries(VIEW_SETTING_RANGES)) {
        if (sized.has(name)) continue;
        if (Number.isFinite(knobs[name])) bind(layout, name, limits);
      }
    }
    pane.addButton({ title: t("tune.reset") }).on("click", () => {
      pending.clear();
      live.current.resetSettings();
    });
    pane.addButton({ title: t("tune.export") }).on("click", () => {
      commitKnobs();
      const output = {
        schemaVersion: 1,
        appearance: { ...live.current.settings },
        ...engine?.exportKnobs(),
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(output, null, 2)], {
          type: "application/json",
        }),
      );
      const download = document.createElement("a");
      download.href = url;
      download.download = "reel-settings.json";
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      pane.dispose();
    };
  }, [engine, view.type, view.mode, t]);
  return <aside className="tuning" aria-label={t("tune.title")} ref={ref}>
    {iconHost && createPortal(Object.entries(choices).map(([id,options]) => {
      const key = "icon_"+id;
      const label = t(id === "more" ? "action.more" : id in layouts ? "type."+id :
        /^[A-Z]/.test(id) ? "panel."+id : "mode."+id);
      return <div className="icon-options" key={id} role="group" aria-label={label}>
        <span>{label}</span>
        {Object.entries(options).map(([name,Icon]) =>
          <button key={name} type="button" title={name} aria-label={name}
            aria-pressed={settings[key]===name} onClick={()=>onChange(key,name)}>
            <Icon size={16} aria-hidden />
          </button>)}
      </div>;
    }),iconHost)}
  </aside>;
}
