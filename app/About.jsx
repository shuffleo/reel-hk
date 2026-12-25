import React, { useRef, useState } from "react";
import { ArrowUpRight, Footprints, Play } from "lucide-react";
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

const resources = {
  hkCulture: "https://hkupress.hku.hk/Hong-Kong-Style-Cultural-Studies",
  beam: "https://www.cultureisbeam.com/",
  berger: "https://www.penguin.co.uk/books/56465/ways-of-seeing-by-berger-john/9780141035796",
  baudrillard: "https://press.umich.edu/Books/S/Simulacra-and-Simulation",
  mplus: "https://shop.mplus.org.hk/en/hong-kong-visual-culture%3A-the-mplus-guide-%28english-edition%29/9780500024966.html",
  steyerl: "https://newleftreview.org/issues/ii140/articles/hito-steyerl-mean-images",
  adler: "https://www.youtube.com/watch?v=zpAeygE4d1A",
  google: "https://experiments.withgoogle.com/visualizing-high-dimensional-space",
  depthFirst: "https://www.youtube.com/watch?v=1pgiu--4W3I",
  salvaggio: "https://www.cyberneticforests.com/ai-images",
};
const classes = { 4: "ai-images-4-birds", 8: "ai-images-class-8", 13: "ai-images-13", 16: "ai-images-16" };
const trained = "Have I Been Trained?";
function External({ href, children }) {
  const tail = children.match(/[A-Za-z0-9’'?!.,-]+$|.$/u)?.[0] ?? children;
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children.slice(0, -tail.length)}
      <span className="external-link-tail">{tail}<ArrowUpRight size={13} aria-hidden="true" /></span>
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
  const beamTrigger = useRef(null);
  function showBeam(event) {
    event.preventDefault();
    const trigger = beamTrigger.current;
    if (trigger.getAttribute("aria-expanded") !== "true") trigger.click();
    trigger.focus({ preventScroll: true });
    trigger.scrollIntoView({ block: "start" });
  }
  const [intro, activityEnd] = copy.activity[0].split("BEAM(S)");
  const [archiveStart, archiveEnd] = copy.archive.split(trained);
  return (
    <div className="about archive-about">
      <header>
        <h2>
          {t("brand.name")}<span>{t("brand.region")}</span>
        </h2>
        <aside className="about-beta" aria-label={t("about.beta")}>
          <strong>{t("about.beta")}</strong>
          <p>{t("about.betaBody")}</p>
          <p>{t("about.contact")} <a href="mailto:shuffleo@gmail.com">shuffleo@gmail.com</a></p>
        </aside>
        <p>{copy.description} {intro}<a href="#about-beam-faq" onClick={showBeam}>BEAM(S)</a>{activityEnd}</p>
        <blockquote>{copy.question}</blockquote>
      </header>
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
        <p>{archiveStart}<External href="https://haveibeentrained.com/">{trained}</External>{archiveEnd}</p>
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
                <Accordion.Trigger ref={index === 0 ? beamTrigger : undefined} id={index === 0 ? "about-beam-faq" : undefined}>{question}<Accordion.Indicator /></Accordion.Trigger>
              </Accordion.Heading>
              <Accordion.Panel><Accordion.Body>{answer}</Accordion.Body></Accordion.Panel>
            </Accordion.Item>
          ))}
          </Accordion.Root>
        </div>
      </section>
      <section className="archive-reading">
        <h3>{copy.readingTitle}</h3>
        {copy.reading.map(([title, items]) => <div key={title}>
          <h4>{title}</h4>
          <ul>{items.map(([id, title]) => <li key={id}>
            <External href={resources[id]}>{title}</External>
            {id === "salvaggio" && <> · {Object.entries(classes).map(([number, slug]) =>
              <React.Fragment key={number}> <External href={`https://www.cyberneticforests.com/${slug}`}>{number}</External></React.Fragment>
            )}</>}
          </li>)}</ul>
        </div>)}
      </section>
      {!landing && <footer><a className="return-walk" href="#/"><Footprints size={18} aria-hidden="true" />{t("about.return")}</a></footer>}
      <div className="about-credits">
        <small><OrganiserLinks text={t("about.credits")} /></small>
      </div>
    </div>
  );
}
