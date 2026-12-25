import React, { useState } from "react";
import { ArrowUpRight, FlaskConical, GitFork, Play } from "lucide-react";
import { Accordion } from "@lenso/ui";
import briefing from "../site/assets/images/workshop/start.jpg?inline";
import discussion from "../site/assets/images/workshop/return.jpg?inline";
import archiveCopy from "./locales/archive.json";
import { useI18n } from "./i18n";
import OrganiserLinks from "./OrganiserLinks";

const recaps = ["sWVHOj37WVY", "DZWtmCuVL5Y"];

function Recap({ id, title }) {
  const [play, setPlay] = useState(false);
  const [fallback, setFallback] = useState(location.protocol === "file:");
  return (
    <figure className="recap">
      <div className="recap-frame">
        {play ? <iframe
          title={title}
          src={"https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&playsinline=1"}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        /> : (
          <button onClick={() => setPlay(true)} aria-label={title}>
            <img alt="" loading="lazy" onError={() => setFallback(true)}
              src={fallback ? (id === recaps[0] ? briefing : discussion) : "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"} />
            <span><Play size={20} fill="currentColor" /></span>
          </button>
        )}
      </div>
      <figcaption><External href={"https://www.youtube.com/watch?v=" + id}>{title}</External></figcaption>
    </figure>
  );
}

const resources = [
  [
    "https://www.cultureisbeam.com/",
    null,
    null,
    "https://shop.mplus.org.hk/en/hong-kong-visual-culture%3A-the-mplus-guide-%28english-edition%29/9780500024966.html",
    "https://www.e-flux.com/journal/10/61362/in-defense-of-the-poor-image/",
  ],
  [
    null,
    "https://experiments.withgoogle.com/visualizing-high-dimensional-space",
    null,
    null,
  ],
];
function External({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight size={13} aria-hidden="true" />
    </a>
  );
}

export function Recordings() {
  const { language } = useI18n();
  const copy = archiveCopy[language] ?? archiveCopy.en;
  return <div className="recap-list" role="group" aria-label={copy.recapTitle}>
    {recaps.map((id, index) => <Recap key={id} id={id} title={copy.recaps[index]} />)}
  </div>;
}

export default function About({ landing = false }) {
  const { language, t } = useI18n();
  const copy = archiveCopy[language] ?? archiveCopy.en;
  return (
    <div className="about archive-about">
      <header>
        <p className="micro">20.07.2025 · <OrganiserLinks text="Mixed Initiative · Kongcept" /></p>
        <h2>
          {t("brand.name")}<span>{t("brand.region")}</span>
        </h2>
        <aside className="about-beta" aria-label={t("about.beta")}>
          <strong>{t("about.beta")}</strong>
          <p>{t("about.betaBody")}</p>
          <p>{t("about.contact")} <a href="mailto:shuffleo@gmail.com">shuffleo@gmail.com</a></p>
        </aside>
        <p>{copy.description}</p>
      </header>
      <section>
        <h3>{copy.activityTitle}</h3>
        {copy.activity.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <blockquote>{copy.question}</blockquote>
      </section>
      <section>
        <h3>{copy.archiveTitle}</h3>
        <dl className="archive-counts">
          {copy.counts.map(([count, label]) => (
            <div key={label}>
              <dt>{count}</dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
        <p>{copy.archive}</p>
        <p>
          <External href="https://lustrous-lebkuchen-48c12a.netlify.app/">
            {copy.original}
          </External>
        </p>
      </section>
      <section>
        <h3>{copy.recapTitle}</h3>
        <Recordings />
      </section>
      <section>
        <h3>{copy.faqTitle}</h3>
        <div className="archive-faq">
          <Accordion.Root variant="surface">
          {copy.faq.map(([question, answer], index) => (
            <Accordion.Item key={question} value={String(index)}>
              <Accordion.Heading>
                <Accordion.Trigger>{question}<Accordion.Indicator /></Accordion.Trigger>
              </Accordion.Heading>
              <Accordion.Panel><Accordion.Body>{answer}</Accordion.Body></Accordion.Panel>
            </Accordion.Item>
          ))}
          </Accordion.Root>
        </div>
      </section>
      <section className="archive-reading">
        <h3>{copy.readingTitle}</h3>
        {copy.reading.map(([title, items], group) => <div key={title}>
          <h4>{title}</h4>
          <ul>{items.map((item, i) => <li key={item}>
            {resources[group][i] ? <External href={resources[group][i]}>{item}</External> : item}
          </li>)}</ul>
        </div>)}
      </section>
      <footer>
        <a className="archive-lab-link" href="#/lab">
          <FlaskConical size={16} />
          {t("lab.title")}
          <ArrowUpRight size={14} />
        </a>
        {!landing && <a href="#/">{t("about.return")}</a>}
      </footer>
      <div className="about-credits">
        <a href="https://github.com/shuffleo/reel-hk" target="_blank" rel="noreferrer" aria-label={t("about.sourceCode")} title={t("about.sourceCode")}>
          <GitFork size={19} aria-hidden="true" />
        </a>
        <small><OrganiserLinks text={t("about.credits")} /></small>
      </div>
    </div>
  );
}
