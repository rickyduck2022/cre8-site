import { AudioLines, Settings2, Users } from "@craft/icons";
import { DownloadPreference, ModalFooter, ReleaseReview, privateDeliverySummary } from "@craft/ui";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, Dropzone, FileName, Modal, PrivateDeliveryField, ProgressBar, packSize, privateDeliveryValid, type UploadResult, type Buddy, type ConversationRecipient, type DubPack, type PrivateDeliverySelection } from "@craft/ui";
import { packRequest } from "../services/packs";
import { readAudioDurationSeconds } from "../services/readAudioDuration";
import { uploadFile } from "../services/uploadFile";

type Props = {
  buddies: Buddy[];
  groups: Array<{ id: string; name: string }>;
  initialRecipient?: string;
  conversation?: ConversationRecipient;
  onSend: (recipient: string, pack: DubPack, requestId: string) => Promise<boolean>;
  onCreateGroup: (name: string, userIds: string[], pack: DubPack, requestId: string) => Promise<string | null | undefined>;
  onActivity?: (result: UploadResult) => void;
  onSaved: () => void;
  onClose: () => void;
  initialFiles?: File[];
};
const megabyte = 1024 * 1024;
const isZip = (file: File) => /\.zip$/i.test(file.name);
const accept = ".wav,.mp3,.ogg,.m4a,.aac,.flac,.webm,.zip";

export function StemBundleUpload({ onActivity, buddies, groups, initialRecipient = "", onSend, onCreateGroup, onSaved, onClose, conversation, initialFiles }: Props) {
  const [activityId] = useState(() => crypto.randomUUID());
  const formId = useId();
  const [files, setFiles] = useState<File[]>(() => initialFiles ?? []);
  const [title, setTitle] = useState(() => initialFiles?.[0]?.name.replace(/\.[^.]+$/, "").slice(0, 100) ?? "");
  const [allowDownloads, setAllowDownloads] = useState(true);
  const [note, setNote] = useState("");
  const [existingGroup, setExistingGroup] = useState<string | null | undefined>(initialRecipient.startsWith("group:") ? initialRecipient : null);
  const [delivery, setDelivery] = useState<PrivateDeliverySelection>(initialRecipient && !initialRecipient.startsWith("group:")
    ? { mode: "individual", buddyIds: [initialRecipient] } : { mode: "none" });
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState(0);
  function reportProgress(value: number) {
    setProgress(value);
    onActivity?.({ id: activityId, domain: "Stems/Presets", destination: "Private", message: title.trim(), type: "success", progress: value });
  }
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<DubPack | null>(null);
  const staged = useRef(new Map<File, { uploadId: string; durationSeconds?: number }>());
  const stemInput = useRef<HTMLInputElement>(null);
  function addFiles(added: File[]) {
    if (!added.length) return;
    const next = [...files, ...added];
    if (added.some((file) => !file.size)) { setError("Choose non-empty supported audio files or preset ZIPs."); return; }
    if (next.length > 50 || next.reduce((sum, file) => sum + file.size, 0) > 500 * megabyte) {
      setError("Choose up to 50 files, 100 MB each and 500 MB total."); return;
    }
    setFiles(next); setError("");
    if (!title) setTitle(added[0].name.replace(/\.[^.]+$/, "").slice(0, 100) || "Stems/Presets");
  }
  const finalization = useRef<{ key: string; id: string } | null>(null);
  const deliveryId = useRef("");
  const delivered = useRef(new Set<string>());
  const invitees = useRef<string[] | null>(null);
  const busy = useRef(false);
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const deliveryValid = conversation ? conversation.id.startsWith("group:") ? groups.some(({ id }) => id === conversation.id) : buddies.some(({ id }) => id === conversation.id)
    : existingGroup !== null ? groups.some(({ id }) => id === existingGroup)
    : privateDeliveryValid(delivery) && (delivery.mode === "none" || delivery.buddyIds.every((id) => buddies.some((buddy) => buddy.id === id && buddy.userId)));

  async function discard(file: File) {
    const stagedFile = staged.current.get(file);
    if (!stagedFile) return;
    await packRequest(`/api/uploads/${encodeURIComponent(stagedFile.uploadId)}`, "DELETE");
    staged.current.delete(file);
  }

  const mounted = useRef(true);
  function releaseStagedFiles() {
    for (const file of staged.current.keys()) void discard(file).catch(() => undefined);
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!busy.current) releaseStagedFiles();
    };
  }, []);

  async function close() {
    if (busy.current) return;
    if (saved || !files.length) { onClose(); return; }
    if (!window.confirm("Discard this upload?")) return;
    busy.current = true;
    setPending(true);
    try { await Promise.all([...staged.current.keys()].map(discard)); onClose(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not discard staged files. Try again."); }
    finally { busy.current = false; setPending(false); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (conversation && !deliveryValid) { setError("This conversation is no longer available. Your bundle has not been sent."); return; }
    if (busy.current || (!saved && (!title.trim() || !files.length || !deliveryValid))) return;
    busy.current = true;
    setPending(true); setError("");
    let pack = saved;
    try {
      if (!pack) {
        if (!conversation && existingGroup === null && delivery.mode === "group") {
          invitees.current = delivery.buddyIds.flatMap((id) => buddies.find((buddy) => buddy.id === id)?.userId ?? []);
        }
        let completed = 0;
        const uploads = [];
        for (const file of files) {
          let entry = staged.current.get(file);
          if (!entry) {
            const durationSeconds = isZip(file) ? undefined : await readAudioDurationSeconds(file);
            const { uploadId } = await uploadFile(file, isZip(file) ? "preset" : "stem",
              (loaded) => reportProgress(Math.round((completed + Math.min(file.size, loaded)) * 100 / total)));
            entry = { uploadId, durationSeconds };
            staged.current.set(file, entry);
          }
          uploads.push(entry);
          completed += file.size;
          reportProgress(Math.round(completed * 100 / total));
        }
        const details = { allowDownloads, title: title.trim(), note: note.trim(), files: uploads };
        const key = JSON.stringify(details);
        if (finalization.current?.key !== key) finalization.current = { key, id: crypto.randomUUID() };
        ({ pack } = await packRequest<{ pack: DubPack }>("/api/stems-presets", "POST", { ...details, requestId: finalization.current.id }));
        staged.current.clear();
        setSaved(pack);
        onSaved();
      }
      deliveryId.current ||= crypto.randomUUID();
      if (!conversation && existingGroup === null && delivery.mode === "group") {
        if (!invitees.current || !await onCreateGroup(delivery.name.trim(), invitees.current, pack, deliveryId.current)) {
          throw new Error("Could not create the group.");
        }
      } else {
        const recipients = conversation ? [conversation.id] : existingGroup ? [existingGroup] : delivery.mode === "individual" ? delivery.buddyIds : [];
        for (const id of recipients) {
          if (delivered.current.has(id)) continue;
          if (await onSend(id, pack, `${deliveryId.current}:${id}`)) delivered.current.add(id);
        }
        if (delivered.current.size < recipients.length) throw new Error("Some messages could not be sent.");
      }
      onActivity?.({ id: activityId, domain: "Stems/Presets", destination: "Private", message: pack.title, type: "success" });
      onClose();
    } catch (failure) {
      const message = pack ? delivered.current.size
        ? `Bundle saved; sent to ${delivered.current.size}. Retry the remaining deliveries without uploading again.`
        : "Saved privately, not sent. Retry sending without uploading again."
        : failure instanceof Error ? failure.message : "Could not save your bundle.";
      setError(message);
      onActivity?.({ id: activityId, domain: "Stems/Presets", destination: "Private", message, type: "error", saved: Boolean(pack) });
    } finally {
      busy.current = false; setPending(false);
      if (!mounted.current) releaseStagedFiles();
    }
  }

  return <Modal isOpen title={conversation ? "Send Stems/Presets" : "Add Stems/Presets"} presentation="page" hidePageActions className="pack-editor" closeDisabled={pending} onClose={() => void close()}>
    <form id={formId} className="pack-editor__form form-controls" onSubmit={(event) => void submit(event)}>
      <p className="pack-notice"><strong>Private only.</strong> Save for yourself or send one bundle to a friend or group.</p>
      <div className="pack-editor__workspace media-kind--stems-presets"><div className="pack-editor__main">
      <fieldset className="pack-fields" disabled={pending || Boolean(saved)}>
        <legend className="sr-only">Bundle details</legend>
        <section className="release-panel" data-review="files">
          <h2><AudioLines size={19} aria-hidden="true" />Files</h2>
        {files.length === 0 ? (
          <Dropzone tone="audio" accent="stems-presets"
            label="Drop audio stems or preset ZIPs to add them"
            heading="Drop stems or preset ZIPs here" touchHeading="Choose stems or preset ZIPs"
            status={pending ? "uploading" : saved ? "complete" : "idle"}
            accept={accept.split(",")} multiple maxFiles={50} maxSizeBytes={100 * megabyte}
            totalLabel="500 MB combined"
            inputLabel="Audio stems and preset ZIPs" inputRef={stemInput}
            onFiles={addFiles}
            showError={false} onIssues={(issues) => setError(issues.map((issue) => issue.message).join(" "))} />
        ) : (<>
          <ul className="stems-upload__files" aria-label="Selected files">{files.map((file, index) => <li key={index} data-review={`file-${index}`}>
            <div><FileName name={file.name} /><small>{isZip(file) ? "Preset ZIP" : "Audio stem"} · {packSize(file.size)} · Ready</small></div>
            <Button size="small" variant="tertiary" aria-label={`Remove ${file.name}`} onClick={async () => {
              if (busy.current) return;
              busy.current = true; setPending(true); setError("");
              try { await discard(file); if (stemInput.current) stemInput.current.value = ""; setFiles((current) => current.filter((entry) => entry !== file)); }
              catch (failure) { setError(failure instanceof Error ? failure.message : "Could not remove the file."); }
              finally { busy.current = false; setPending(false); }
            }}>Remove</Button>
          </li>)}</ul>
          <Dropzone tone="audio" compact accent="stems-presets"
            label="Drop audio stems or preset ZIPs to add them"
            browseLabel="Add more files"
            status={pending ? "uploading" : saved ? "complete" : "idle"}
            accept={accept.split(",")} multiple maxFiles={50} maxSizeBytes={100 * megabyte}
            totalLabel="500 MB combined"
            inputLabel="Audio stems and preset ZIPs" inputRef={stemInput}
            onFiles={addFiles}
            showError={false} onIssues={(issues) => setError(issues.map((issue) => issue.message).join(" "))} />
        </>)}
        </section>
        <section className="release-panel">
          <h2><Settings2 size={19} aria-hidden="true" />Bundle details</h2>
        <label>Bundle name<input data-review="title" required maxLength={100} value={title} onChange={(event) => setTitle(event.currentTarget.value)} /></label>
        <label>Usage note (optional)<textarea maxLength={4000} value={note} onChange={(event) => setNote(event.currentTarget.value)} /></label>
        </section>
      </fieldset>
      <section className="release-panel" data-review="sharing">
              <h2><Users size={19} aria-hidden="true" />Sharing</h2>
        <fieldset className="pack-fields" disabled={pending || Boolean(saved)}><DownloadPreference allowed={allowDownloads} onChange={setAllowDownloads} /></fieldset>
      <PrivateDeliveryField value={delivery} onChange={setDelivery} buddies={buddies} title={title} disabled={pending || Boolean(saved)}
        conversation={conversation} bundleGroups={{ options: groups, selected: existingGroup, onSelect: setExistingGroup }} />
      </section>
      </div>
      <ReleaseReview kind="stems-presets" formId={formId} title={title} format="Stems/Presets"
        audience="Private only" fixedAudience={Boolean(conversation)} checkLabel={conversation || existingGroup || delivery.mode !== "none" ? "Before sending" : "Before saving"} busy={pending} error={error}
        delivery={conversation ? `Send to ${conversation.name}` : existingGroup
          ? `Send to ${groups.find(group => group.id === existingGroup)?.name ?? "selected group"}`
          : privateDeliverySummary(delivery)}
        downloads={allowDownloads ? "Downloads allowed" : "Downloads off"}
        issues={[
          !title.trim() && { label: "Name your bundle", target: "title" },
          !files.length && { label: "Add stems or preset ZIPs", target: "files" },
          !deliveryValid && { label: "Check the recipients", target: "delivery" },
        ]}
        fileInfo={`${packSize(total)} of 500 MB${pending ? " · " + progress + "%" : ""}`}
        files={files.map((file, index) => ({
          label: file.name, detail: `${isZip(file) ? "Preset ZIP" : "Audio stem"} · ${packSize(file.size)}`,
          target: `file-${index}`,
        }))}>
        <section className="release-summary media-kind--stems-presets" aria-label="Bundle summary">
        <h2>Bundle summary</h2>
        <dl>
          <div><dt>Downloads</dt><dd>{allowDownloads ? "Allowed" : "Off"}</dd></div>
          <div><dt>Name</dt><dd>{title.trim() || "Untitled bundle"}</dd></div>
          <div><dt>Files</dt><dd>{files.length ? `${files.length} ${files.length === 1 ? "file" : "files"}` : "No files yet"}</dd></div>
          <div><dt>Total size</dt><dd>{files.length ? `${packSize(total)} of 500 MB` : "-"}</dd></div>
        </dl>
      </section>
      </ReleaseReview>
      </div>
      {conversation && !deliveryValid && <p role="alert">This conversation is no longer available. Close this upload and choose an available conversation.</p>}
      {pending && !saved && <ProgressBar value={progress} label="Uploading bundle" />}
      {error && <p role="alert">{error}</p>}
      <ModalFooter className="pack-actions pack-editor__footer">
        <Button actionDomain="general" form={formId} type="submit" loading={pending} disabled={pending || (Boolean(conversation) && !deliveryValid) || (!saved && (!files.length || !title.trim() || !deliveryValid))}>
          {saved ? "Retry sending" : conversation || existingGroup !== null || delivery.mode !== "none" ? "Upload and send" : "Save privately"}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => void close()}>{saved ? "Done" : "Cancel"}</Button>
      </ModalFooter>
    </form>
  </Modal>;
}
