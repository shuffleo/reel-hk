import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Film, ImagePlus, Download, Play, ArrowUpRight } from "lucide-react";
import { makeLocalCollection } from "./local-dataset";
import { useI18n } from "./i18n";
import DatasetShelf from "./DatasetShelf";
import { labRequest } from "./dataset-api";

const modelKeys = ["ram", "dino", "places"];
const modelNames = {
  ram: "RAM++",
  dino: "Grounding DINO",
  places: "Places365",
};
const accepted = ".jpg,.jpeg,.png,.webp,.mp4,.m4v,.mov,.mkv,.webm";
const mib = 1024 * 1024;
const localLimits = { files: 40, fileBytes: 100 * mib, datasetBytes: 300 * mib };

function saveFile(content, type, name) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function tableExport(report) {
  const escape = (value) => {
    const text = String(value ?? "");
    return (
      '"' +
      (/^[\s]*[=+@-]/.test(text) ? "'" : "") +
      text.replaceAll('"', '""') +
      '"'
    );
  };
  return (
    "\ufeff" +
    [
      [
        "File",
        "Frames",
        "RAM++ tags",
        "Detected objects",
        "Top Places365 scene",
        "Error",
      ],
      ...report.files.map((file) => [
        file.name,
        file.frames?.length,
        file.tags?.map((tag) => tag.text).join(" | "),
        file.detectedObjects?.join(" | "),
        file.scenes?.[0]?.text,
        file.error,
      ]),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\r\n")
  );
}

export default function DatasetLab({ taxonomy, open, ownerToken, setOwnerToken }) {
  const { t, language } = useI18n();
  const [capabilities, setCapabilities] = useState(undefined);
  const [selected, setSelected] = useState([]);
  const [files, setFiles] = useState([]);
  const [metadata, setMetadata] = useState([]);
  const [tokenInput, setTokenInput] = useState("");
  const [savedId, setSavedId] = useState(null);
  const request = (path, init) => labRequest(path, init, ownerToken);
  const [reportMatchesFiles, setReportMatchesFiles] = useState(false);
  const [options, setOptions] = useState({
    frames: 4,
    terms: "",
    threshold: 0.35,
    text: 0.25,
  });
  const [progress, setProgress] = useState(null);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const busy = Boolean(progress) || libraryBusy;
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);
  const [drop, setDrop] = useState(false);
  const controller = useRef(null);

  useEffect(() => {
    if (window.location.protocol === "file:") {
      setCapabilities(null);
      return;
    }
    const cancel = new AbortController();
    request("", { signal: cancel.signal })
      .then((data) => {
        setCapabilities(data);
        setSelected(data.available);
      })
      .catch(() => {
        if (!cancel.signal.aborted) setCapabilities(null);
      });
    return () => {
      cancel.abort();
      controller.current?.abort();
    };
  }, []);

  function choose(list) {
    if (busy) return;
    const items = [...list];
    if (
      items.some(
        (file) =>
          !accepted
            .split(",")
            .includes("." + file.name.split(".").at(-1).toLowerCase()),
      )
    ) {
      setError(t("lab.formats"));
      return;
    }
    const limits = capabilities?.limits ?? localLimits;
    if (
      !items.length ||
      items.length > limits.files ||
      items.some((file) => file.size > limits.fileBytes || file.size < 1) ||
      items.reduce((sum, file) => sum + file.size, 0) > limits.datasetBytes
    ) {
      setError(t("lab.limits"));
      return;
    }
    setSavedId(null);
    setFiles(items);
    setMetadata(items.map(() => ({ source: "Human", group: "E", terms: "" })));
    setReport(null);
    setReportMatchesFiles(false);
    setError(null);
  }

  async function run(sample) {
    if (busy || controller.current || !selected.length) return;
    const terms = options.terms
      .split(/[\n,]+/)
      .map((term) => term.trim())
      .filter(Boolean);
    if (
      selected.includes("dino") &&
      !selected.includes("ram") &&
      !terms.length
    ) {
      setError(t("lab.needTerms"));
      return;
    }
    const aborter = new AbortController();
    const { signal } = aborter;
    controller.current = aborter;
    setError(null);
    setReport(null);
    setProgress({
      state: sample ? "queued" : "uploading",
      completed: 0,
      total: sample ? 2 : files.length,
    });
    let path;
    try {
      const { id } = await request("/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sample,
          dataset_id: sample ? null : savedId,
          models: selected,
          frames: options.frames,
          threshold: options.threshold,
          text_threshold: options.text,
          terms,
          files: sample || savedId ? [] : files.map(({ name, size }) => ({ name, size })),
        }),
        signal,
      });
      path = "/jobs/" + id;
      if (!sample && !savedId) {
        for (const [index, file] of files.entries()) {
          await request(path + "/files/" + index, {
            method: "PUT",
            body: file,
            signal,
          });
          setProgress({
            state: "uploading",
            completed: index + 1,
            total: files.length,
          });
        }
      }
      await request(path + "/run", { method: "POST", signal });
      for (;;) {
        const status = await request(path, { signal });
        setProgress(status);
        if (status.state === "failed") throw new Error("failed");
        if (status.state === "complete") break;
        await new Promise((resolve) => setTimeout(resolve, 850));
      }
      setReport(await request(path + "/report", { signal }));
      setReportMatchesFiles(!sample);
    } catch (reason) {
      if (!signal.aborted)
        setError(
          reason.message === "invalid" ? t("lab.invalid") : t("lab.failed"),
        );
    } finally {
      if (path)
        request(path, { method: "DELETE", keepalive: true }).catch(() => {});
      if (!signal.aborted) setProgress(null);
      controller.current = null;
    }
  }

  async function explore() {
    if (busy || controller.current || !taxonomy || !files.length) return;
    const aborter = new AbortController();
    controller.current = aborter;
    setError(null);
    const update = (completed) => setProgress({ state: "preparing", completed, total: files.length });
    update(0);
    try {
      const collection = await makeLocalCollection(
        files, metadata, taxonomy, reportMatchesFiles ? report : null, update, aborter.signal,
        savedId ? { idPrefix: "saved-" + savedId } : undefined,
      );
      if (!collection.videos) {
        collection.release();
        setError(t("lab.noDecodes"));
      } else open(collection);
    } catch {
      if (!aborter.signal.aborted) setError(t("lab.failed"));
    } finally {
      if (!aborter.signal.aborted) setProgress(null);
      controller.current = null;
    }
  }

  function loadSaved(stored, sourceFiles) {
    setFiles(sourceFiles);
    setMetadata(stored.files.map(({ source, group, terms }) => ({ source, group, terms })));
    setSavedId(stored.id);
    setReport(stored.report);
    setReportMatchesFiles(Boolean(stored.report));
    setError(null);
  }

  function editFile(index, key, value) {
    if (busy || savedId) return;
    setMetadata((current) => current.map((row, i) => i === index ? { ...row, [key]: value } : row));
  }

  const change = (key, value) =>
    setOptions((current) => ({ ...current, [key]: value }));
  return (
    <main className="dataset-lab">
      <div className="lab-inner">
        <a className="lab-back" href="#/">
          <ArrowLeft size={17} /> {t("brand.lockup", { name: t("brand.name"), region: t("brand.region") })}
        </a>
        <header className="lab-header">
          <h1>{t("lab.title")}</h1>
          <p>{t("lab.intro")}</p>
        </header>
        {capabilities === undefined && (
          <p role="status">{t("lab.connecting")}</p>
        )}
        {capabilities === null && (
          <div className="lab-notice">
            <strong>{t("lab.offline")}</strong>
            <p>{t("lab.offlineHelp")}</p>
          </div>
        )}
        {capabilities?.authRequired && <form className="lab-card shelf-row" onSubmit={event => {
          event.preventDefault();
          setOwnerToken(tokenInput.trim());
          setTokenInput("");
        }}>
          <label>{t("lab.ownerToken")} <input type="password" autoComplete="off" required
            value={tokenInput} onChange={event => setTokenInput(event.target.value)} disabled={busy} /></label>
          <button type="submit" disabled={busy}>{t("lab.connectLibrary")}</button>
        </form>}
        {capabilities?.library && <DatasetShelf token={ownerToken} files={files} metadata={metadata}
          activeId={savedId} busy={Boolean(progress)} onPending={setLibraryBusy} onSaved={setSavedId} onLoaded={loadSaved} />}
        {capabilities !== undefined && (
          <>
            <div className={"lab-workbench" + (!capabilities ? " local" : "")}>
              <section className="lab-card">
                <h2>{t("lab.dataset")}</h2>
                <label
                  className={"lab-drop" + (drop ? " over" : "")}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (!busy) setDrop(true);
                  }}
                  onDragLeave={() => setDrop(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDrop(false);
                    if (!busy) choose(event.dataTransfer.files);
                  }}
                >
                  <ImagePlus aria-hidden="true" size={24} />
                  <span>{t("lab.choose")}</span>
                  <small>{t("lab.limits")}</small>
                  <input
                    aria-label={t("lab.choose")}
                    disabled={busy}
                    type="file"
                    accept={accepted}
                    multiple
                    onChange={(event) => {
                      choose(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>
                {files.length > 0 && (
                  <ul className="lab-files">
                    {files.map((file, index) => (
                      <li key={index}>
                        <div className="lab-file-title">
                          <span>{file.name}</span>
                          <small>{(file.size / mib).toFixed(1)} MB</small>
                        </div>
                        {taxonomy && (
                          <div className="lab-file-fields">
                            <label>
                              {t("filter.source")}
                              <select disabled={!!savedId || busy} value={metadata[index].source}
                                onChange={(e) => editFile(index, "source", e.target.value)}>
                                <option value="Human">{t("filter.human")}</option>
                                <option value="AI">{t("filter.ai")}</option>
                              </select>
                            </label>
                            <label>
                              {t("lab.group")}
                              <select disabled={!!savedId || busy} value={metadata[index].group}
                                onChange={(e) => editFile(index, "group", e.target.value)}>
                                {Object.entries(taxonomy).map(([code, names]) => (
                                  <option key={code} value={code}>
                                    {code} · {language === "en" ? names.nameEn : names.nameZh}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="lab-file-labels">
                              {t("lab.keywords")}
                              <input maxLength={260} disabled={!!savedId || busy} value={metadata[index].terms}
                                onChange={(e) => editFile(index, "terms", e.target.value)} />
                            </label>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="lab-note">{t("lab.localHelp")}</p>
                <button type="button" className="lab-primary" disabled={busy || !files.length || !taxonomy} onClick={explore}>
                  <ArrowUpRight size={16} />{t("lab.explore")}
                </button>
                {capabilities?.sample && (
                  <button
                    type="button"
                    className="lab-secondary"
                    disabled={busy || !selected.length}
                    onClick={() => run(true)}
                  >
                    <Film size={16} />
                    {t("lab.sample")}
                  </button>
                )}
              </section>
              {capabilities && <section className="lab-card">
                <h2>{t("lab.models")}</h2>
                <p className="lab-note">{t("lab.privacy")}</p>
                <fieldset disabled={busy}>
                  <legend className="lab-sr">{t("lab.models")}</legend>
                  {modelKeys.map((key) => (
                    <label className="lab-model" key={key}>
                      <input
                        type="checkbox"
                        disabled={!capabilities.available.includes(key)}
                        checked={selected.includes(key)}
                        onChange={(event) =>
                          setSelected((value) =>
                            event.target.checked
                              ? [...value, key]
                              : value.filter((item) => item !== key),
                          )
                        }
                      />
                      <span>
                        <strong>{modelNames[key]}</strong>
                        <small>{t("lab.model." + key)}</small>
                      </span>
                      {!capabilities.available.includes(key) && (
                        <small>{t("lab.needsSetup")}</small>
                      )}
                    </label>
                  ))}
                  <label className="lab-field">
                    <span>{t("lab.frames")}</span>
                    <select
                      value={options.frames}
                      onChange={(e) => change("frames", Number(e.target.value))}
                    >
                      {[1, 2, 4, 6, 8, 12].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                  {selected.includes("dino") && (
                    <details
                      open={!selected.includes("ram") || undefined}
                      className="lab-advanced"
                    >
                      <summary>{t("lab.detection")}</summary>
                      <label>
                        {t("lab.terms")}
                        <textarea
                          rows={2}
                          value={options.terms}
                          maxLength={920}
                          placeholder="bicycle, shop sign, building"
                          onChange={(event) =>
                            change("terms", event.target.value)
                          }
                        />
                      </label>
                      {[
                        ["threshold", "lab.box"],
                        ["text", "lab.text"],
                      ].map(([key, label]) => (
                        <label className="lab-field" key={key}>
                          <span>
                            {t(label)}{" "}
                            <output>{options[key].toFixed(2)}</output>
                          </span>
                          <input
                            type="range"
                            min=".05"
                            max=".95"
                            step=".01"
                            value={options[key]}
                            onChange={(e) =>
                              change(key, Number(e.target.value))
                            }
                          />
                        </label>
                      ))}
                    </details>
                  )}
                </fieldset>
                <button
                  type="button"
                  className="lab-primary"
                  disabled={busy || !files.length || !selected.length}
                  onClick={() => run(false)}
                >
                  <Play size={16} />
                  {t("lab.run")}
                </button>
              </section>}
            </div>
            {progress && (
              <div className="lab-notice" role="status">
                {t("lab." + progress.state)} · {progress.completed}/
                {progress.total}
                <progress max={progress.total} value={progress.completed} />
              </div>
            )}
          </>
        )}
        {error && (
          <p className="lab-notice" role="alert">
            {error}
          </p>
        )}
        {report && (
          <section className="lab-results">
            <header>
              <h2>{t("lab.results")}</h2>
              <div className="lab-actions">
                <button
                  type="button"
                  className="lab-secondary"
                  onClick={() =>
                    saveFile(
                      JSON.stringify(report, null, 2),
                      "application/json",
                      "reel-report.json",
                    )
                  }
                >
                  <Download size={16} /> JSON
                </button>
                <button
                  type="button"
                  className="lab-secondary"
                  onClick={() =>
                    saveFile(
                      tableExport(report),
                      "text/csv;charset=utf-8",
                      "reel-summary.csv",
                    )
                  }
                >
                  <Download size={16} /> CSV
                </button>
              </div>
            </header>
            {report.files.map((file, index) => (
              <article className="lab-card lab-result" key={index}>
                <h3>{file.name}</h3>
                {file.error ? (
                  <p>{t("lab.fileError")}</p>
                ) : (
                  <>
                    <p className="lab-note">
                      {t("lab.frameCount", { count: file.frames.length })}
                    </p>
                    {file.tags.length > 0 && (
                      <p>
                        <strong>{t("lab.tags")}</strong>{" "}
                        {file.tags
                          .slice(0, 12)
                          .map((tag) => tag.text)
                          .join(" · ")}
                      </p>
                    )}
                    {file.detectedObjects.length > 0 && (
                      <p>
                        <strong>{t("lab.objects")}</strong>{" "}
                        {file.detectedObjects.join(" · ")}
                      </p>
                    )}
                    {file.scenes.length > 0 && (
                      <p>
                        <strong>{t("lab.scenes")}</strong>{" "}
                        {file.scenes
                          .map((scene) => scene.text.replaceAll("_", " "))
                          .join(" · ")}
                      </p>
                    )}
                    <details>
                      <summary>{t("lab.evidence")}</summary>
                      <ol>
                        {file.frames.map((frame, i) => (
                          <li key={i}>
                            {frame.seekSeconds === null
                              ? t("lab.still")
                              : frame.seekSeconds.toFixed(2) + " s"}{" "}
                            · {frame.width} × {frame.height} ·{" "}
                            {t("lab.boxCount", {
                              count: frame.grounding.length,
                            })}
                          </li>
                        ))}
                      </ol>
                    </details>
                  </>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
