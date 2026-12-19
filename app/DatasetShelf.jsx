import React, { useEffect, useRef, useState } from "react";
import { labFile, labRequest, jsonRequest } from "./dataset-api";
import { useI18n } from "./i18n";

export default function DatasetShelf({ token, files, metadata, activeId, busy, onPending, onSaved, onLoaded }) {
  const { t } = useI18n();
  const [saved, setSaved] = useState([]);
  const [publications, setPublications] = useState([]);
  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState(null);
  const [pending, setPending] = useState(false);
  function markPending(value) {
    setPending(value);
    onPending(value);
  }
  const [status, setStatus] = useState("");
  const operation = useRef(null);

  async function refresh(signal) {
    const [datasets, shared] = await Promise.all([
      labRequest("/datasets", { signal }, token),
      labRequest("/owner/publications", { signal }, token),
    ]);
    setSaved(datasets);
    setPublications(shared);
  }

  useEffect(() => {
    setSaved([]);
    setPublications([]);
    setDraft(null);
    setStatus("");
    if (!token) return;
    const controller = new AbortController();
    refresh(controller.signal).catch(() => {
      if (!controller.signal.aborted) setStatus(t("lab.libraryLocked"));
    });
    return () => {
      controller.abort();
      operation.current?.abort();
      operation.current = null;
      markPending(false);
    };
  }, [token, t]);

  async function perform(work) {
    if (operation.current || busy) return;
    const controller = new AbortController();
    operation.current = controller;
    markPending(true);
    setStatus("");
    try {
      await work(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error.message);
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        markPending(false);
      }
    }
  }

  function save(event) {
    event.preventDefault();
    perform(async signal => {
      const { id } = await labRequest("/datasets", jsonRequest("POST", {
        title, files: files.map((file, index) => ({ name: file.name, size: file.size, ...metadata[index] })),
      }, signal), token);
      const path = "/datasets/" + id;
      let completed = false;
      try {
        for (const [slot, file] of files.entries()) {
          setStatus(t("lab.saving", { current: slot + 1, total: files.length }));
          await labRequest(path + "/files/" + slot, { method: "PUT", body: file, signal }, token);
        }
        const stored = await labRequest(path + "/commit", { method: "POST", signal }, token);
        completed = true;
        onSaved(stored.id);
      } finally {
        if (!completed) labRequest(path, { method: "DELETE" }, token).catch(() => {});
      }
      setTitle("");
      setStatus(t("lab.saved"));
      await refresh(signal);
    });
  }

  function load(id) {
    perform(async signal => {
      const path = "/datasets/" + id;
      const stored = await labRequest(path, { signal }, token);
      const sourceFiles = [];
      for (const [slot, entry] of stored.files.entries()) {
        setStatus(t("lab.loadingSaved", { current: slot + 1, total: stored.files.length }));
        sourceFiles.push(await labFile(path + "/files/" + slot, entry.name, token, signal, ""));
      }
      onLoaded(stored, sourceFiles);
      setStatus(t("lab.loaded"));
    });
  }

  function preparePublication(id) {
    perform(async signal => {
      const stored = await labRequest("/datasets/" + id, { signal }, token);
      setDraft({
        id,
        title: stored.title,
        items: stored.files.map((file, slot) => ({
          slot, privateName: file.name, title: t("lab.publicItem", { number: slot + 1 }), terms: "", selected: false,
        })),
      });
    });
  }

  function editItem(slot, patch) {
    setDraft(current => ({
      ...current,
      items: current.items.map(item => item.slot === slot ? { ...item, ...patch } : item),
    }));
  }

  function publish(event) {
    event.preventDefault();
    if (!window.confirm(t("lab.publishConfirm"))) return;
    perform(async signal => {
      const items = draft.items.filter(item => item.selected)
        .map(({ slot, title: name, terms }) => ({ slot, title: name, terms }));
      setStatus(t("lab.publishing"));
      await labRequest("/datasets/" + draft.id + "/publications",
        jsonRequest("POST", { title: draft.title, items }, signal), token);
      setDraft(null);
      setStatus(t("lab.published"));
      await refresh(signal);
    });
  }

  function remove(path, prompt, after) {
    if (!window.confirm(t(prompt))) return;
    perform(async signal => {
      await labRequest(path, { method: "DELETE", signal }, token);
      after?.();
      await refresh(signal);
    });
  }

  const disabled = pending || busy || !token;
  return <section className="lab-card dataset-shelf" aria-label={t("lab.library")}>
    <h2>{t("lab.library")}</h2>
    <p>{t("lab.libraryHint")}</p>
    {!!files.length && !activeId && <form onSubmit={save} className="shelf-row">
      <label>{t("lab.datasetTitle")} <input required maxLength={100} type="text" value={title}
        onChange={event => setTitle(event.target.value)} disabled={disabled} /></label>
      <button type="submit" disabled={disabled}>{t("lab.saveDataset")}</button>
    </form>}
    {activeId && <p>{t("lab.savedActive")}</p>}
    <ul className="shelf-list">
      {saved.map(item => <li key={item.id} className="shelf-row">
        <strong>{item.title}</strong>
        {Boolean(item.ready) && <>
          <button type="button" disabled={disabled} onClick={() => load(item.id)}>{t("lab.reopen")}</button>
          <button type="button" disabled={disabled} onClick={() => preparePublication(item.id)}>{t("lab.preparePublication")}</button>
        </>}
        {!item.ready && <span>{t("lab.incomplete")}</span>}
        <button type="button" disabled={disabled || item.id === activeId}
          onClick={() => remove("/datasets/" + item.id, "lab.removeDatasetConfirm",
            () => setDraft(current => current?.id === item.id ? null : current))}>
          {t("lab.removeDataset")}
        </button>
      </li>)}
    </ul>
    {draft && <form className="publish-form" onSubmit={publish}>
      <label>{t("lab.publicTitle")} <input required maxLength={100} value={draft.title}
        disabled={disabled} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} /></label>
      <p>{t("lab.publicHint")}</p>
      {draft.items.map(item => <fieldset key={item.slot} disabled={disabled}>
        <label><input type="checkbox" checked={item.selected}
          onChange={event => editItem(item.slot, { selected: event.target.checked })} />
          {item.privateName}</label>
        {item.selected && <>
          <label>{t("lab.publicItemTitle")} <input required maxLength={100} value={item.title}
            onChange={event => editItem(item.slot, { title: event.target.value })} /></label>
          <label>{t("lab.publicTerms")} <input maxLength={500} value={item.terms}
            onChange={event => editItem(item.slot, { terms: event.target.value })} /></label>
        </>}
      </fieldset>)}
      <div className="shelf-row">
        <button type="submit" disabled={disabled || !draft.items.some(item => item.selected)}>{t("lab.publish")}</button>
        <button type="button" disabled={pending} onClick={() => setDraft(null)}>{t("lab.cancelPublication")}</button>
      </div>
    </form>}
    {publications.length > 0 && <>
      <h3>{t("lab.publications")}</h3>
      <ul className="shelf-list">{publications.map(item => <li key={item.id} className="shelf-row">
        <a href={"#/dataset/" + item.id}>{item.title}</a>
        <button type="button" disabled={disabled}
          onClick={() => remove("/owner/publications/" + item.id, "lab.unpublishConfirm")}>{t("lab.unpublish")}</button>
      </li>)}</ul>
    </>}
    {status && <p role="status">{status}</p>}
  </section>;
}
