import React, { useMemo } from "react";
import { axisFeature } from "./axis-features";
import MetricTerm from "./MetricTerm";
import { useI18n } from "./i18n";

const measures = ["IP_BrtMed", "IP_SatMed", "IP_EdgeDen", "IP_LocCon"];

function Distribution({ label, value, samples, language, note }) {
  if (!Number.isFinite(value) || samples.length < 2) return null;
  const min = Math.min(value, ...samples);
  const max = Math.max(value, ...samples);
  const offset = x => min === max ? .5 : (x - min) / (max - min);
  const counts = Array(21).fill(0);
  let below = 0, tied = 0;
  for (const sample of samples) {
    counts[Math.min(counts.length - 1, Math.floor(offset(sample) * counts.length))]++;
    if (sample < value) below++;
    if (sample === value) tied++;
  }
  const peak = Math.max(...counts, 1);
  const x = 4 + offset(value) * 172;
  const points = counts.map((n, i) => `${4 + i * 8.6},${29 - 24 * n / peak}`).join(" ");
  const fmt = new Intl.NumberFormat(language, { maximumFractionDigits: 3 });
  const percentile = new Intl.NumberFormat(language, {style:"percent"}).format((below + tied * .5) / samples.length);
  return (
    <figure className="record-distribution">
      <figcaption>{label}<strong>{fmt.format(value)}</strong></figcaption>
      <svg viewBox="0 0 180 34" aria-hidden="true">
        <path d={`M4,29 L${points.replaceAll(" ", " L")} L176,29 Z`} fill="currentColor" opacity=".19" />
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1" opacity=".5" />
        <line x1={x} x2={x} y1="2" y2="31" stroke="currentColor" />
        <circle cx={x} cy="29" r="2.4" fill="currentColor" />
      </svg>
      <div className="record-distribution-scale"><span>{fmt.format(min)}</span><span>{note(percentile)}</span><span>{fmt.format(max)}</span></div>
    </figure>
  );
}

function HueRing({ degrees, label, subtext }) {
  const angle = (degrees % 360 + 360) % 360;
  const radius = 38;
  const rad = angle * Math.PI / 180;
  return (
    <figure className="hue-reading">
      <div className="hue-ring" aria-hidden="true">
        <i style={{left: (50 + Math.sin(rad) * radius) + "%", top: (50 - Math.cos(rad) * radius) + "%"}} />
      </div>
      <figcaption>{label} <strong>{Math.round(angle)}°</strong><small>{subtext}</small></figcaption>
    </figure>
  );
}

export default function DetailStats({ item, db }) {
  const { t, language } = useI18n();
  const features = useMemo(() => item.pixelFeatures ? measures.map(key => [
    key, item.pixelFeatures[key], db.videos.map(row => row.pixelFeatures?.[key]).filter(Number.isFinite),
  ]) : [], [item, db.videos]);
  const hue = item.pixelFeatures?.IP_HueMean;
  const ranking = score => t("detail.percentileRank", {score});
  return (
    <section className="record-stats" aria-label={t("detail.distribution")}>
      <h3>{t("detail.distribution")}</h3>
      <p>{t("detail.distributionHint")}</p>
      <div className="record-stat-grid">
        {Number.isFinite(hue) && <HueRing degrees={hue}
          label={t("axis.hue")} subtext={t("detail.hueHint")} />}
        {features.map(([key, value, samples]) => (
          <Distribution key={key} label={<MetricTerm metric={key} local={db.local}>{axisFeature(key, t).label}</MetricTerm>} value={value} samples={samples}
            note={ranking} language={language} />
        ))}
      </div>
    </section>
  );
}
