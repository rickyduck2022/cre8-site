import { AudioLines, ChevronDown, Settings2, Trash, Users } from "@craft/icons";
import { DownloadPreference, ModalFooter, ReleaseReview, useReleaseArtwork } from "@craft/ui";
﻿import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, DragHandle, Dropzone, FileName, NowPlaying, ProgressBar, SearchField, SortableList, TrackArtwork, PrivateDeliveryField, ReleaseAudienceField, AUDIO_ACCEPT, IMAGE_ACCEPT, MAX_ARTWORK_BYTES, MAX_AUDIO_BYTES, privateDeliverySummary, privateDeliveryValid, splitFileName, useReportTutorialActivity, type ArtistOption, type UploadResult, type Buddy, type ConversationRecipient, type Dub, type OnPrivatePublished, type PrivateDeliverySelection } from "@craft/ui";
import { uploadFile } from "../services/uploadFile";
import { readAudioDurationSeconds } from "../services/readAudioDuration";
import { canAddDubToPack, packAudience, packDraftSaveError, packFileCount, packRequest, packSize, packTypeLabel, type Pack, type PackDetails } from "../services/packs";
import { PackTrackFields, packTrackMetadata, type PackTrackValues } from "./PackTrackFields";
import "./AListApplication.css";
import { useModeChangeGuard } from "@craft/ui";

interface Props {
  pack: Pack;
  dubs: Dub[];
  artists: ArtistOption[];
  onSaved: (pack: Pack) => void;
  onClose: () => void;
  onCommunityChange: () => Promise<void>;
  creating?: boolean;
  onActivity?: (result: UploadResult) => void;
  onBusyChange?: (busy: boolean) => void;
  onEditorHeadingChange?: (heading: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
  buddies?: Buddy[];
  onPrivatePublished?: OnPrivatePublished;
  conversation?: ConversationRecipient;
  initialFiles?: File[];
}
interface UploadRow extends PackTrackValues {
  allowDownloads?: boolean;
  id: number;
  file: File;
  progress: number;
  state: "waiting" | "uploading" | "done" | "failed";
  error?: string;
}

export function PackEditor({ pack: initial, dubs, artists, onSaved, onClose, onCommunityChange, creating = false, onActivity, onBusyChange, onDirtyChange, onEditorHeadingChange, buddies = [], onPrivatePublished, conversation, initialFiles }: Props) {
  const [sessionId] = useState(() => crypto.randomUUID());
  const reportActivity = useReportTutorialActivity();
  const formId = useId();
  const bundle = Boolean(initial.presets);
  const [pack, setPack] = useState(initial);
  const [details, setDetails] = useState<PackDetails>({
    title: initial.title, description: initial.description, kind: initial.kind,
    distribution: conversation ? "private" : initial.distribution, aListPublic: conversation ? false : initial.aListPublic, licence: initial.licence,
  });
  const [allowDownloads, setAllowDownloads] = useState(initial.allowDownloads !== false);
  const [selectedIds, setSelectedIds] = useState(initial.items.map(({ dub }) => dub.id));
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [pending, setPending] = useState(false);
  useModeChangeGuard(true, pending, onClose);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [artwork, setArtwork] = useState<File | null>(null);
  const artworkPreview = useReleaseArtwork(artwork);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [itemDirty, setItemDirty] = useState(false);
  const [refreshNeeded, setRefreshNeeded] = useState<Pack | null>(null);
  const [delivery, setDelivery] = useState<PrivateDeliverySelection>({ mode: "none" });
  const pendingDelivery = useRef<PrivateDeliverySelection | null>(null);
  const busy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const artworkUpload = useRef<{ file: File; id: string } | null>(null);
  const licenceInput = useRef<HTMLTextAreaElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const nextRow = useRef(0);
  const uploadIds = useRef(new Map<number, string>());
  const initialFilesApplied = useRef(false);
  const allDubs = new Map([...pack.items.map(({ dub }) => dub), ...dubs].map((dub) => [dub.id, dub]));
  const label = details.kind === "vocal" ? "vocals" : details.kind === "stems-presets" ? "samples" : "tracks";
  const published = pack.status === "published";
  const stemsPresetsAudienceLocked = (published && pack.distribution !== "private")
    || (!published && pack.items.length > 0 && pack.distribution !== "private");
  const pendingRows = rows.filter((row) => row.state !== "done");
  const restrictedTrack = selectedIds.some((id) => allDubs.get(id)?.allowDownloads === false)
    || pendingRows.some((row) => row.allowDownloads === false);
  const cover = artworkPreview || pack.artworkUrl || allDubs.get(selectedIds[0])?.artworkUrl;
  const addedMembers = selectedIds.some((id) => !pack.items.some(({ dub }) => dub.id === id));
  const needsConfirmation = published && pack.distribution === "private" && Boolean(pack.grants?.length) && addedMembers;
  const stagedBytes = rows.reduce((sum, row) => sum + row.file.size, 0);
  const audienceText = conversation ? `Private to ${conversation.name}`
    : details.kind === "stems-presets" ? "Private only" : packAudience(details);
  function incompatible(id: string) {
    const dub = allDubs.get(id);
    const retainedVocal = details.kind === "stems-presets" && pack.kind === "stems-presets"
      && pack.items.some((item) => item.dub.id === id && item.dub.mediaKind === "vocal" && item.dub.distribution !== "private");
    return Boolean(dub && !retainedVocal && !canAddDubToPack(details, dub));
  }
  const matchingDubs = dubs.filter((dub) => `${dub.title} ${dub.artist} ${dub.genre}`.toLowerCase().includes(query.trim().toLowerCase()));
  const detailsChanged = (Object.keys(details) as (keyof PackDetails)[]).some((key) => details[key] !== pack[key]);
  const orderChanged = selectedIds.length !== pack.items.length || selectedIds.some((id, index) => id !== pack.items[index]?.dub.id);
  const hasChanges = allowDownloads !== (pack.allowDownloads !== false) || detailsChanged || orderChanged || Boolean(artwork) || itemDirty || pendingRows.length > 0;
  useEffect(() => { onBusyChange?.(pending); }, [pending, onBusyChange]);
  useEffect(() => {
    const action = conversation ? "Send" : creating ? "Add" : "Edit";
    onEditorHeadingChange?.(bundle ? "Edit Stems/Presets" : `${action} ${packTypeLabel(details.kind)}`);
  }, [bundle, conversation, creating, details.kind, onEditorHeadingChange]);
  useEffect(() => { onDirtyChange?.(hasChanges); }, [hasChanges, onDirtyChange]);
  useEffect(() => () => { onBusyChange?.(false); onDirtyChange?.(false); }, [onBusyChange, onDirtyChange]);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (!hasChanges && !pending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges, pending]);

  function change<K extends keyof PackDetails>(key: K, value: PackDetails[K]) {
    setDetails((current) => key === "kind" && value === "stems-presets"
      ? { ...current, kind: "stems-presets", distribution: "private", aListPublic: false }
      : { ...current, [key]: value });
    setSaved("");
  }
  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true); setError(""); setSaved("");
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The pack could not be saved."); }
    finally { busy.current = false; setPending(false); }
  }
  async function save(nextIds = selectedIds) {
    if (bundle) {
      if (!details.title.trim()) throw new Error("Provide a bundle name.");
      const { pack: updated } = await packRequest<{ pack: Pack }>(`/api/packs/${pack.id}`, "PATCH", {
        title: details.title.trim(), licence: details.licence, allowDownloads,
      });
      setPack(updated);
      return updated;
    }
    const draftError = packDraftSaveError(details, nextIds);
    if (draftError) throw new Error(draftError);
    if (published && !nextIds.length) throw new Error("A published pack must keep at least one file.");
    if (published && details.kind !== "dub" && !details.licence.trim()) throw new Error("Provide usage licence terms for this Sample or Vocal Pack.");
    if (needsConfirmation && !confirmed) throw new Error("Confirm access for existing recipients before adding files.");
    for (const id of nextIds) {
      const dub = allDubs.get(id);
      if (dub && incompatible(id)) throw new Error(`"${dub.title}" has an incompatible media type or audience. Dub Packs accept dubs; Stems/Presets bundles accept stems and vocals; Vocal Packs accept only vocals.`);
    }
    let artworkUploadId: string | undefined;
    if (artwork) {
      if (artworkUpload.current?.file !== artwork) {
        artworkUpload.current = { file: artwork, id: (await uploadFile(artwork, "artwork", () => {})).uploadId };
      }
      artworkUploadId = artworkUpload.current.id;
    }
    const { pack: updated } = await packRequest<{ pack: Pack }>(`/api/packs/${pack.id}`, "PATCH", {
      ...details, allowDownloads, ...(conversation ? { kind: initial.kind, distribution: "private", aListPublic: false } : {}), dubIds: nextIds, confirmNewAccess: confirmed, artworkUploadId,
    });
    setPack(updated); setSelectedIds(updated.items.map(({ dub }) => dub.id));
    setDetails({ title: updated.title, description: updated.description, kind: updated.kind,
      distribution: updated.distribution, aListPublic: updated.aListPublic, licence: updated.licence });
    setArtwork(null); artworkUpload.current = null; setConfirmed(false);
    setSaved(published ? "Changes saved." : "Draft saved.");
    return updated;
  }
  async function finish(updated: Pack) {
    try { await onCommunityChange(); }
    catch {
      setRefreshNeeded(updated);
      throw new Error("Your pack was saved, but the community could not be refreshed. Retry refresh without saving again.");
    }
    setRefreshNeeded(null);
    if (pendingDelivery.current) {
      const selectedDelivery = pendingDelivery.current;
      pendingDelivery.current = null;
      await onPrivatePublished?.({ kind: "pack", id: updated.id, title: updated.title }, selectedDelivery);
    }
    reportActivity({ type: "pack-saved", subjectId: updated.id });
    onSaved(updated);
  }
  function addFiles(files: FileList | File[] | null) {
    if (!files) return;
    const selected = [...files];
    const identities = new Set(rows.map(({ file }) => `${file.name}:${file.size}:${file.lastModified}`));
    for (const file of selected) {
      const identity = `${file.name}:${file.size}:${file.lastModified}`;
      if (identities.has(identity)) {
        setError(`${file.name} is already in this upload selection. Choose each file once.`);
        return;
      }
      identities.add(identity);
    }
    if (selected.length + rows.filter((row) => row.state !== "done").length + selectedIds.length > 50) {
      setError("A pack can contain up to 50 files. Remove some files before adding more."); return;
    }
    setRows((current) => [...current, ...selected.map((file): UploadRow => ({
      id: nextRow.current++, file, title: file.name.replace(/\.[^.]+$/, "").slice(0, 100),
      bpm: "", key: "", tags: "", artistId: artists[0]?.id ?? "",
      progress: 0, state: "waiting",
    }))]);
    setSaved("");
  }
  useEffect(() => {
    if (!creating || !initialFiles?.length || initialFilesApplied.current) return;
    initialFilesApplied.current = true;
    addFiles(initialFiles);
    // The seed is consumed once for this newly-created pack only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creating, initialFiles]);
  function updateRow(id: number, patch: Partial<UploadRow>) {
    const row = rows.find(item => item.id === id);
    if (row && (patch.state || patch.progress !== undefined)) {
      onActivity?.({
        id: sessionId + "-" + id, domain: packTypeLabel(details.kind), destination: details.distribution,
        type: patch.state === "failed" ? "error" : "success",
        message: patch.error ? row.file.name + ": " + patch.error : row.file.name,
        progress: patch.state === "done" || patch.state === "failed" ? undefined : patch.progress ?? 0,
      });
    }
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row));
    setSaved("");
  }
  async function saveWithFiles() {
    await finish(pendingRows.length ? await uploadRows() : await save());
  }
  async function uploadRows(onlyId?: number) {
    const queue = pendingRows.filter(row => onlyId === undefined || row.id === onlyId);
    if (!details.title.trim()) throw new Error("Provide a pack title.");
    for (const row of queue) {
      try {
        packTrackMetadata(row);
        if (row.file.size > 100 * 1024 * 1024) throw new Error("Audio files must be 100 MB or smaller.");
      } catch (failure) {
        const message = failure instanceof Error ? failure.message : "Check the file details.";
        updateRow(row.id, { state: "failed", error: message });
        throw new Error(`${row.file.name}: ${message}`);
      }
    }
    if (published && pack.distribution === "private" && pack.grants?.length && !confirmed) {
      throw new Error("Confirm that existing recipients may access the new files before uploading.");
    }
    let updated = await save();
    const ids = updated.items.map(({ dub }) => dub.id);
    let failures = 0;
    for (const row of queue) {
      updateRow(row.id, { state: "uploading", error: "" });
      try {
        const metadata = packTrackMetadata(row);
        const durationSeconds = await readAudioDurationSeconds(row.file);
        let uploadId = uploadIds.current.get(row.id);
        if (!uploadId) {
          uploadId = (await uploadFile(row.file, "audio", (loaded, total) => updateRow(row.id, { progress: Math.round(loaded / total * 100) }))).uploadId;
          uploadIds.current.set(row.id, uploadId);
        }
        const response = await packRequest<{ pack: Pack }>(`/api/packs/${pack.id}/tracks`, "POST", {
          ...metadata, allowDownloads: row.allowDownloads, uploadId, durationSeconds, confirmNewAccess: confirmed,
        });
        updated = response.pack;
        uploadIds.current.delete(row.id);
        for (const { dub } of updated.items) if (!ids.includes(dub.id)) ids.push(dub.id);
        updateRow(row.id, { state: "done", progress: 100 });
        setPack(updated); setSelectedIds([...ids]);
      } catch (failure) {
        failures++;
        updateRow(row.id, { state: "failed", error: failure instanceof Error ? failure.message : "Upload failed. Retry this file." });
      }
    }
    let refreshError = "";
    try { await onCommunityChange(); }
    catch { refreshError = "Files were saved, but the community could not be refreshed. Reload the page to refresh the community."; }
    if (failures) throw new Error(`${failures} file upload${failures === 1 ? "" : "s"} failed. Successful files are saved; retry only failed files.${refreshError ? ` ${refreshError}` : ""}`);
    setSaved(onlyId === undefined ? "All files uploaded and saved." : "File uploaded and saved.");
    setEditingItem(null); setItemDirty(false);
    if (refreshError) throw new Error(refreshError);
    reportActivity({ type: "file-uploaded", subjectId: updated.id });
    return updated;
  }
  function close() {
    if (busy.current) return;
    if (!hasChanges) { onClose(); return; }
    if (window.confirm("Leave the editor? Unsaved edits and files not yet uploaded will be lost. Saved files remain in the pack.")) onClose();
  }
  async function publish(event: FormEvent) {
    event.preventDefault();
    if (refreshNeeded) return;
    if (!bundle && details.kind !== "dub" && !details.licence.trim()) {
      setError("Provide usage licence terms before publishing a Sample or Vocal Pack."); return;
    }
    if (!published && !(event.nativeEvent as SubmitEvent).submitter) return;
    if (itemDirty) { setError("Save or close the file details first."); return; }
    if (published) {
      if (!hasChanges || (!bundle && !selectedIds.length && !pendingRows.length) || (needsConfirmation && !confirmed)) return;
      await run(saveWithFiles);
      return;
    }
    await run(async () => {
      if (!selectedIds.length && !pendingRows.length) throw new Error("Add at least one file before publishing.");

      const selectedDelivery = details.distribution === "private" ? delivery : { mode: "none" as const };
      if (!privateDeliveryValid(selectedDelivery)) throw new Error("Choose recipients and a group name before publishing.");
      if (pendingRows.length) await uploadRows(); else await save();
      const { pack: updated } = await packRequest<{ pack: Pack }>(`/api/packs/${pack.id}/publish`, "POST");
      setPack(updated);
      pendingDelivery.current = selectedDelivery;
      await finish(updated);
    });
  }
  const confirmAccess = needsConfirmation || (pendingRows.length > 0 && published && pack.distribution === "private" && Boolean(pack.grants?.length));
  const reviewFiles = [
    ...selectedIds.map((id, index) => {
      const dub = allDubs.get(id);
      return { label: dub?.title || "Unavailable file", detail: [dub?.artist, dub?.duration, dub?.allowDownloads === false && "Downloads off"].filter(Boolean).join(" · "),
        target: bundle ? undefined : "saved-" + index };
    }),
    ...(pack.presets ?? []).map(file => ({ label: file.name, detail: "Preset ZIP · " + packSize(file.bytes) })),
    ...pendingRows.map(row => ({
      label: row.title.trim() || row.file.name, target: "queue-" + row.id, failed: row.state === "failed",
      detail: row.error || (row.state === "uploading" ? `Uploading · ${row.progress}%` : `Queued · ${packSize(row.file.size)}`),
    })),
  ];
  return (
    <section className="pack-editor" aria-label="Pack editor" aria-busy={pending}>
      {published && <p className="pack-notice">You are editing <strong>{pack.title}</strong>. Saved changes are immediately visible to members who can access this release. Its audience stays unchanged.</p>}
      <form id={formId} className="pack-editor__form form-controls" onKeyDown={(event) => { if (!published && event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "text") event.preventDefault(); }} onSubmit={(event) => void publish(event)}>
        <fieldset disabled={pending || Boolean(refreshNeeded)} className="pack-fields">
          <div className={`pack-editor__workspace media-kind--${details.kind}`}><div className="pack-editor__main">
            <section className="release-panel">
              <header className="pack-toolbar"><div><h2 ref={heading} tabIndex={-1}><Settings2 size={19} aria-hidden="true" />Release details</h2>
              <p className="pack-muted">{hasChanges ? "Unsaved changes" : published ? "Published release" : "Private draft"} · {packFileCount(details.kind, selectedIds.length)}</p></div>
              </header>
            {bundle ? <>
              <label>Bundle name<input data-review="title" required maxLength={100} value={details.title} onChange={(event) => change("title", event.currentTarget.value)} /></label>
              <label>Usage note (optional)<textarea maxLength={4000} value={details.licence} onChange={(event) => change("licence", event.currentTarget.value)} /></label>
              <DownloadPreference allowed={allowDownloads} onChange={setAllowDownloads} />
            </> : <>
            <div className="pack-field-grid">
            <label>Pack type<select value={details.kind} disabled={Boolean(conversation)} onChange={(event) => change("kind", event.currentTarget.value === "vocal" ? "vocal" : event.currentTarget.value === "stems-presets" ? "stems-presets" : "dub")}>
              <option value="dub">Dub Pack</option><option value="stems-presets" disabled={stemsPresetsAudienceLocked}>Stems/Presets</option><option value="vocal">Vocal Pack</option></select></label>
            <label>Pack title<input data-review="title" ref={titleInput} required maxLength={100} aria-invalid={Boolean(error && !details.title.trim()) || undefined} value={details.title} onChange={(event) => change("title", event.currentTarget.value)} /></label>
            </div>
            <p className="pack-muted">{details.kind === "dub" ? "Dub Packs accept dubs only." : details.kind === "vocal" ? "Vocal Packs accept vocals only." : "Private bundles accept stems and vocals."}</p>
            <label>Description<textarea maxLength={2000} value={details.description} onChange={(event) => change("description", event.currentTarget.value)} /></label>
            {details.kind !== "dub" && <label>Usage licence<textarea data-review="licence" ref={licenceInput} aria-label="Usage licence" aria-invalid={Boolean(error && !details.licence.trim())} maxLength={4000} value={details.licence} onChange={(event) => change("licence", event.currentTarget.value)}
              placeholder="Explain permitted uses, attribution and any restrictions." />
              <small>Required to publish. Download access alone does not grant reuse rights. Only license content you have permission to distribute.</small></label>}
            </>}
            </section>
            {bundle ? <section className="release-panel">
              <h2><AudioLines size={19} aria-hidden="true" />Files</h2>
              <ul>{[...pack.items.map(({ dub }) => dub.title), ...(pack.presets ?? []).map((file) => file.name)].map((name, i) => <li key={i}>{name}</li>)}</ul>
            </section> : <>
            <section className="release-panel" data-review="sharing">
              <h2><Users size={19} aria-hidden="true" />Sharing</h2>
            {conversation ? <PrivateDeliveryField value={delivery} onChange={setDelivery} buddies={buddies} title={details.title} pack conversation={conversation} />
              : details.kind === "stems-presets"
              ? <p className="pack-notice"><strong>Audience: Private only.</strong> Only you and people you explicitly share with can access this pack.</p>
              : <><ReleaseAudienceField disabled={published || pack.items.length > 0} value={details.distribution}
                onChange={(value) => change("distribution", value)} />
                <p className="pack-muted">{published ? "The audience is fixed for this published pack." : pack.items.length ? "Remove all saved files before changing the audience." : "Choose the audience before adding files. Existing dubs must match it."} Publishing never broadens a dub's permissions.</p></>}
            {!conversation && !published && details.distribution === "private" && onPrivatePublished && <PrivateDeliveryField value={delivery} onChange={setDelivery}
              buddies={buddies} title={details.title} pack disabled={pending} />}
            <DownloadPreference allowed={allowDownloads} onChange={setAllowDownloads} />
            {allowDownloads && restrictedTrack && <p className="pack-notice" role="status">A track has downloads off. The full ZIP will be unavailable.</p>}
            </section>
            <section className="release-panel" data-review="files">
            <h2><AudioLines size={19} aria-hidden="true" />Add {label}</h2><p className="pack-muted">Up to 50 files · 100 MB per file · 500 MB per pack. Successful uploads are saved individually.</p>
            {pendingRows.length > 0 && !needsConfirmation && published && pack.distribution === "private" && Boolean(pack.grants?.length) && <label className="pack-check">
              <input data-review="confirm" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} />
              Grant existing pack recipients access to files added in this session.</label>}
            {rows.length === 0 && !selectedIds.length ? (
              <Dropzone tone="audio" accent={details.kind}
                label="Drop audio files to add them"
                heading="Drop audio files here" touchHeading="Choose audio files"
                status={rows.some((row) => row.state === "uploading") ? "uploading" : rows.length > 0 && rows.every((row) => row.state === "done") ? "complete" : "idle"}
                accept={AUDIO_ACCEPT.split(",")} multiple maxFiles={50} maxSizeBytes={MAX_AUDIO_BYTES}
                inputLabel="Upload audio files" inputRef={audioInput}
                onFiles={(files) => addFiles(files)}
                showError={false} onIssues={(issues) => setError(issues.map((issue) => issue.message).join(" "))} />
            ) : (<>
              {rows.map((row) => {
                const { extension } = splitFileName(row.file.name);
                return <article className="pack-upload" data-review={`queue-${row.id}`} key={row.id} aria-label={`Upload ${row.file.name}`}>
                <FileName name={row.file.name} className="pack-upload__name" />
                <small className="pack-upload__meta">{extension ? `${extension.slice(1).toUpperCase()} · ` : ""}{packSize(row.file.size)}</small>
                <span role="status">{row.state === "uploading" ? `Uploading ${row.progress}%` : row.state === "done" ? "Uploaded" : row.state === "failed" ? "Failed" : "Ready to upload"}</span>
                {row.state === "uploading" && <ProgressBar label={`Uploading ${row.file.name}`} value={row.progress} />}
                {row.state !== "done" && <>
                  <details open={rows.length === 1 || row.state === "failed"}>
                    <summary>File details</summary>
                    <PackTrackFields values={row} artists={artists} sample={details.kind !== "dub"} onChange={(patch) => updateRow(row.id, patch)} />
                    <label className="pack-check"><input type="checkbox" checked={row.allowDownloads !== false}
                    onChange={(event) => updateRow(row.id, { allowDownloads: event.currentTarget.checked })} /> Allow track downloads</label>
                  </details>
                  <Button variant="tertiary" aria-label={`Remove ${row.file.name}`} onClick={() => { if (audioInput.current) audioInput.current.value = ""; uploadIds.current.delete(row.id); setRows((current) => current.filter((item) => item.id !== row.id)); setSaved(""); }}>Remove file</Button>
                </>}
                {row.error && <p role="alert">{row.error}</p>}
                {row.state === "failed" && <Button variant="secondary" size="small" disabled={itemDirty}
                  aria-label={`Retry ${row.file.name}`} onClick={() => void run(async () => { await uploadRows(row.id); })}>Retry file</Button>}
              </article>; })}
              <Dropzone tone="audio" compact accent={details.kind}
                label="Drop audio files to add them"
                browseLabel="Add more files"
                status={rows.some((row) => row.state === "uploading") ? "uploading" : rows.length > 0 && rows.every((row) => row.state === "done") ? "complete" : "idle"}
                accept={AUDIO_ACCEPT.split(",")} multiple maxFiles={50} maxSizeBytes={MAX_AUDIO_BYTES}
                inputLabel="Upload audio files" inputRef={audioInput}
                onFiles={(files) => addFiles(files)}
                showError={false} onIssues={(issues) => setError(issues.map((issue) => issue.message).join(" "))} />
            </>)}
            {pendingRows.length > 0 && <Button variant="secondary" disabled={itemDirty} onClick={() => void run(async () => { await uploadRows(); })}>Upload {pendingRows.length} queued {pendingRows.length === 1 ? "file" : "files"}</Button>}
            <details><summary>Choose existing uploads</summary>
            <SearchField aria-label="Search your uploads" placeholder="Search titles, artists or genres" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
            {!matchingDubs.length && <p className="pack-empty">{dubs.length ? "No uploads match your search." : "No existing uploads yet. Add audio files above to get started."}</p>}
            <div className="pack-picker">{matchingDubs.map((dub) => {
              const compatible = canAddDubToPack(details, dub);
              return <label className="pack-check" key={dub.id}><input type="checkbox" disabled={(!compatible && !selectedIds.includes(dub.id)) || (selectedIds.length >= 50 && !selectedIds.includes(dub.id))}
                checked={selectedIds.includes(dub.id)} onChange={(event) => { setSelectedIds(event.currentTarget.checked ? [...selectedIds, dub.id] : selectedIds.filter((id) => id !== dub.id)); setSaved(""); }} />
                <span>{dub.title}<small>{compatible ? dub.artist : "Incompatible media type or audience. Remove this file or choose a compatible pack type."}</small></span></label>;
            })}</div></details>
            {rows.length > 0 && <p role="status" className="pack-muted">{rows.length} {rows.length === 1 ? "file" : "files"} staged - {packSize(stagedBytes)} total.</p>}
            </section>
            <section className="release-panel" hidden={!selectedIds.length && (published || details.distribution !== "private" || !onPrivatePublished)}>
            <h2><AudioLines size={19} aria-hidden="true" />{packFileCount(details.kind, selectedIds.length)} · {packAudience(details)}</h2>
            {!published && details.distribution === "private" && onPrivatePublished && <p role="status">{conversation ? `Publish and send to ${conversation.name}.` : privateDeliverySummary(delivery)}</p>}
            {selectedIds.length > 0 && <p className="pack-muted">Drag tracks or use the arrow keys to reorder. File details apply everywhere the track appears.</p>}
            <SortableList items={selectedIds} ariaLabel="Pack files in playing order" className="pack-order" disabled={pending}
              getItemLabel={(id) => allDubs.get(id)?.title ?? "Unavailable file"}
              onReorder={(next) => { setSelectedIds(next); setSaved(""); }}
              renderItem={(id, controls) => {
                const dub = allDubs.get(id);
                return <>
                <div className="pack-order__track" data-review={`saved-${controls.index}`}>
                  <span className="pack-order__position" aria-hidden="true">{controls.index + 1}</span>
                  <DragHandle label={`Drag to reorder ${dub?.title ?? "unavailable file"}`} {...controls.dragHandleProps} />
                  {dub ? <NowPlaying artist={dub.artist} title={dub.title} artworkContent={<TrackArtwork dub={dub} />} isPlaying={false} /> : <strong>Unavailable file</strong>}
                </div>
                <div className="pack-toolbar pack-order__actions">
                  <Button size="small" variant="secondary" disabled={!controls.canMoveUp} aria-label={`Move ${dub?.title} up`} title="Move up" onClick={controls.moveUp}><ChevronDown className="pack-order__up" aria-hidden="true" size={16} /></Button>
                  <Button size="small" variant="secondary" disabled={!controls.canMoveDown} aria-label={`Move ${dub?.title} down`} title="Move down" onClick={controls.moveDown}><ChevronDown aria-hidden="true" size={16} /></Button>
                  <Button actionDomain={dub?.mediaKind ?? details.kind} size="small" variant={editingItem === id ? "tertiary" : "primary"} aria-expanded={editingItem === id} aria-label={`Edit details for ${dub?.title ?? "unavailable file"}`} onClick={() => {
                    if (itemDirty && !window.confirm("Discard unsaved file details? Your saved pack files will remain.")) return;
                    setEditingItem(editingItem === id ? null : id); setItemDirty(false);
                  }}>{editingItem === id ? "Close details" : "Edit details"}</Button>
                  <Button size="small" variant="tertiary" aria-label={`Remove ${dub?.title ?? "unavailable file"} from pack`} onClick={() => {
                    setSelectedIds(selectedIds.filter((item) => item !== id)); setSaved("");
                    if (editingItem === id) { setEditingItem(null); setItemDirty(false); }
                  }} title="Remove from pack"><Trash size={16} aria-hidden="true" /></Button>
                </div>
                {editingItem === id && dub && <PackItemEditor dub={dub} artists={artists} packId={pack.id} sample={details.kind !== "dub"} initialKey={pack.items.find((item) => item.dub.id === id)?.key}
                  onSave={(updated) => { setPack(updated); setEditingItem(null); setItemDirty(false); }} onDirty={() => setItemDirty(true)} onError={setError} onCommunityChange={onCommunityChange}
                  onBusyChange={(value) => { busy.current = value; setPending(value); }} />}
                </>;
              }} />
            {needsConfirmation && <label className="pack-check"><input data-review="confirm" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} />Grant existing pack recipients access to newly added files. Separate dub grants are unaffected.</label>}
            {selectedIds.length > 0 && <p>Removing a file from this pack does not delete the original upload. Removing private access cannot recall files already downloaded.</p>}
            </section>
            </>}
            </div>
            <ReleaseReview formId={formId} kind={details.kind} title={details.title}
              format={bundle ? "Stems/Presets" : packTypeLabel(details.kind)} editing={published} dirty={hasChanges}
              busy={pending} error={error} fixedAudience={bundle || Boolean(conversation)} audience={audienceText} checkLabel={conversation ? "Before sending" : undefined}
              delivery={conversation ? "Send in this conversation" : published ? "Audience locked after publishing"
                : details.distribution === "private" ? privateDeliverySummary(delivery) : undefined}
              downloads={!allowDownloads ? "Downloads off" : restrictedTrack ? "Individual files only" : "Downloads allowed"}
              warning={allowDownloads && restrictedTrack ? "A file has downloads off. The full ZIP is unavailable." : undefined}
              files={reviewFiles}
              fileInfo={[
                pack.totalBytes && !orderChanged ? packSize(pack.totalBytes) + " saved" : "",
                pendingRows.length ? `${pendingRows.length} queued · ${packSize(pendingRows.reduce((sum, row) => sum + row.file.size, 0))}` : "",
              ].filter(Boolean).join(" · ")}
              issues={[
                !details.title.trim() && { label: bundle ? "Name the bundle" : "Enter a pack title", target: "title" },
                !bundle && details.kind !== "dub" && !details.licence.trim() && { label: "Add a usage licence", target: "licence",
                  detail: published ? "Describe permitted uses and credit." : "Required to publish. You can still save a draft." },
                !bundle && !reviewFiles.length && { label: "Add files or choose existing uploads", target: "files" },
                !published && details.distribution === "private" && !privateDeliveryValid(delivery)
                  && { label: "Complete private delivery", target: "delivery" },
                confirmAccess && !confirmed && { label: "Confirm access for existing recipients", target: "confirm" },
                itemDirty && { label: "Save or close file details", target: "item" },
                ...selectedIds.map((id, index) => !bundle && incompatible(id) && {
                  label: allDubs.get(id)?.title || "Check track",
                  detail: "The file type or audience does not match this pack.", target: "saved-" + index,
                }),
                ...pendingRows.map(row => {
                  try { packTrackMetadata(row); }
                  catch (failure) { return { label: row.file.name, detail: failure instanceof Error ? failure.message : "Check file details", target: "queue-" + row.id }; }
                  return row.state === "failed" && { label: "Retry " + row.file.name, target: "queue-" + row.id };
                }),
              ]}
              artwork={!bundle && <section className="release-artwork" aria-label="Artwork">
                <h2>Artwork <small>Optional</small></h2>
                {cover && <img className="release-artwork__cover" src={cover} alt="" />}
                <Dropzone tone="audio" disabled={pending || Boolean(refreshNeeded)} compact accent={details.kind}
                  label="Drop pack artwork to use it"
                  browseLabel={cover ? "Replace artwork" : "Choose artwork"}
                  accept={IMAGE_ACCEPT.split(",")} maxSizeBytes={MAX_ARTWORK_BYTES} multiple={false}
                  inputLabel="Pack artwork"
                  onFiles={([file]) => { if (file) { setArtwork(file); setSaved(""); } }}
                  showError={false} onIssues={(issues) => setError(issues.map((issue) => issue.message).join(" "))} />
                {!artwork && <p className="pack-muted">{pack.artworkUrl ? "Current artwork kept unless replaced." : "Defaults to the first file’s artwork."}</p>}
              </section>}>
              <section className={`release-summary media-kind--${details.kind}`} aria-label="Release summary">
                <h2>Release summary{cover && <img src={cover} alt="Release artwork" />}</h2>
                <dl>
                  <div><dt>Downloads</dt><dd>{!allowDownloads ? "Off" : restrictedTrack ? "Individual files only" : "Allowed"}</dd></div>
                  <div><dt>Files</dt><dd>{selectedIds.length + (pack.presets?.length ?? 0)} saved{pendingRows.length > 0 && ` · ${pendingRows.length} queued`}</dd></div>
                  <div><dt>Title</dt><dd>{details.title.trim() || "Untitled"}</dd></div>
                  <div><dt>Format</dt><dd>{packTypeLabel(details.kind)}</dd></div>
                  <div><dt>Audience</dt><dd>{audienceText}</dd></div>
                  {!bundle && details.kind !== "dub" && <div><dt>Licence</dt><dd>{details.licence.trim() ? "Added" : "Required"}</dd></div>}
                  {!bundle && <div><dt>Artwork</dt><dd>{artwork ? artwork.name : pack.artworkUrl ? "Current artwork kept" : cover ? "First file" : "Not set"}</dd></div>}
                </dl>
              </section>
            </ReleaseReview>
          </div>
        </fieldset>
        {error && <p role="alert" className="pack-error">{error}</p>}
        {saved && <p role="status">{saved}</p>}
        {refreshNeeded && <Button variant="secondary" disabled={pending} onClick={() => void run(() => finish(refreshNeeded))}>Retry refresh</Button>}
        <ModalFooter className="pack-editor__footer">
          {itemDirty && <p className="pack-muted">Save or close the file details before saving this pack.</p>}
          <Button actionDomain={details.kind} variant="primary" loading={pending}
            disabled={pending || Boolean(refreshNeeded) || (published && !hasChanges) || itemDirty || (published && !bundle && !selectedIds.length && !pendingRows.length) || (needsConfirmation && !confirmed)}
            onClick={() => void run(saveWithFiles)}>Save {published ? "changes" : "draft"}</Button>
          <Button variant="tertiary" disabled={pending} onClick={close}>Cancel</Button>
          {!published && <Button actionDomain="general" form={formId} type="submit" disabled={pending || Boolean(refreshNeeded) || (needsConfirmation && !confirmed) || (details.distribution === "private" && !privateDeliveryValid(delivery))} loading={pending}>{conversation ? "Publish and send" : "Publish pack"}</Button>}
        </ModalFooter>
      </form>
    </section>
  );
}

function PackItemEditor({ dub, artists, packId, sample, initialKey, onSave, onDirty, onError, onCommunityChange, onBusyChange }: {
  dub: Dub; artists: ArtistOption[]; packId: string; sample: boolean; initialKey?: string; onSave: (pack: Pack) => void; onDirty: () => void; onError: (message: string) => void; onCommunityChange: () => Promise<void>; onBusyChange: (pending: boolean) => void;
}) {
  const [trackDownloads, setTrackDownloads] = useState(dub.allowDownloads !== false);
  const [values, setValues] = useState<PackTrackValues>({
    title: dub.title, bpm: String(dub.bpm || ""), key: initialKey ?? "",
    tags: dub.tags?.join(", ") ?? dub.genre, artistId: dub.artistId ?? artists[0]?.id ?? "",
  });
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  async function save() {
    if (busy.current) return;
    busy.current = true; setPending(true); onBusyChange(true); onError("");
    try {
      const result = await packRequest<{ pack: Pack }>(`/api/packs/${packId}/tracks/${dub.id}`, "PATCH", {
        ...packTrackMetadata(values), allowDownloads: trackDownloads, ...(!sample ? { key: initialKey ?? "" } : {}),
      });
      await onCommunityChange(); onSave(result.pack);
    } catch (failure) { onError(failure instanceof Error ? failure.message : "The file details could not be saved."); }
    finally { busy.current = false; setPending(false); onBusyChange(false); }
  }
  return <div className="pack-item-editor" data-review="item">
    <PackTrackFields values={values} artists={artists} sample={sample} editing onChange={(patch) => { setValues((current) => ({ ...current, ...patch })); onDirty(); }} />
    <label className="pack-check"><input type="checkbox" checked={trackDownloads} onChange={(event) => { setTrackDownloads(event.currentTarget.checked); onDirty(); }} /> Allow track downloads</label>
    <Button actionDomain={dub.mediaKind ?? "dub"} disabled={pending} loading={pending} onClick={() => void save()}>Save file details</Button></div>;
}
