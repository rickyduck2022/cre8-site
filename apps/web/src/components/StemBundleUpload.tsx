import { useId, useRef, useState, type FormEvent } from "react";
import { Button, Dropzone, Modal, PrivateDeliveryField, ProgressBar, packSize, privateDeliveryValid, type Buddy, type ConversationRecipient, type DubPack, type PrivateDeliverySelection } from "@craft/ui";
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
  onSaved: () => void;
  onClose: () => void;
  initialFiles?: File[];
};
const megabyte = 1024 * 1024;
const isZip = (file: File) => /\.zip$/i.test(file.name);
const accept = ".wav,.mp3,.ogg,.m4a,.aac,.flac,.webm,.zip";

export function StemBundleUpload({ buddies, groups, initialRecipient = "", onSend, onCreateGroup, onSaved, onClose, conversation, initialFiles }: Props) {
  const formId = useId();
  const [files, setFiles] = useState<File[]>(() => initialFiles ?? []);
  const [title, setTitle] = useState(() => initialFiles?.[0]?.name.replace(/\.[^.]+$/, "").slice(0, 100) ?? "");
  const [note, setNote] = useState("");
  const [existingGroup, setExistingGroup] = useState<string | null | undefined>(initialRecipient.startsWith("group:") ? initialRecipient : null);
  const [delivery, setDelivery] = useState<PrivateDeliverySelection>(initialRecipient && !initialRecipient.startsWith("group:")
    ? { mode: "individual", buddyIds: [initialRecipient] } : { mode: "none" });
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<DubPack | null>(null);
  const staged = useRef(new Map<File, { uploadId: string; durationSeconds?: number }>());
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
              (loaded) => setProgress(Math.round((completed + Math.min(file.size, loaded)) * 100 / total)));
            entry = { uploadId, durationSeconds };
            staged.current.set(file, entry);
          }
          uploads.push(entry);
          completed += file.size;
          setProgress(Math.round(completed * 100 / total));
        }
        const details = { title: title.trim(), note: note.trim(), files: uploads };
        const key = JSON.stringify(details);
        if (finalization.current?.key !== key) finalization.current = { key, id: crypto.randomUUID() };
        ({ pack } = await packRequest<{ pack: DubPack }>("/api/stems-presets", "POST", { ...details, requestId: finalization.current.id }));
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
      onClose();
    } catch (failure) {
      setError(pack ? delivered.current.size
        ? `Bundle saved; sent to ${delivered.current.size}. Retry the remaining deliveries without uploading again.`
        : "Saved privately, not sent. Retry sending without uploading again."
        : failure instanceof Error ? failure.message : "Could not save your bundle.");
    } finally { busy.current = false; setPending(false); }
  }

  return <Modal isOpen title="Upload Stems/Presets" presentation="modal" className="pack-editor" closeDisabled={pending} onClose={() => void close()}>
    <form id={formId} className="pack-editor__form" onSubmit={(event) => void submit(event)}>
      <p className="pack-notice"><strong>Private only.</strong> Save for yourself or send one bundle to a friend or group.</p>
      <fieldset className="pack-fields" disabled={pending || Boolean(saved)}>
        <legend className="sr-only">Bundle details</legend>
        <Dropzone label="Drop audio stems or preset ZIPs to add them" hint="Or drag files here · up to 50 files, 100 MB each, 500 MB total"
          status={pending ? "uploading" : saved ? "complete" : "idle"}
          accept={accept.split(",")} maxFiles={50} maxSizeBytes={100 * megabyte}
          onFiles={(added) => {
            if (!added.length) return;
            const next = [...files, ...added];
            if (added.some((file) => !file.size)) { setError("Choose non-empty supported audio files or preset ZIPs."); return; }
            if (next.reduce((sum, file) => sum + file.size, 0) > 500 * megabyte) {
              setError("Choose up to 50 files, 100 MB each and 500 MB total."); return;
            }
            setFiles(next); setError("");
            if (!title) setTitle(added[0].name.replace(/\.[^.]+$/, "").slice(0, 100) || "Stems/Presets");
          }}
          showError={false} onIssues={(issues) => setError(issues.map((issue) => issue.message).join(" "))}>
          <label>Audio stems and preset ZIPs<input type="file" multiple accept={accept} onChange={(event) => {
            const added = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (!added.length) return;
            const next = [...files, ...added];
            if (added.some((file) => !file.size || !accept.split(",").some((ext) => file.name.toLowerCase().endsWith(ext)))) {
              setError("Choose non-empty supported audio files or preset ZIPs."); return;
            }
            if (next.length > 50 || added.some((file) => file.size > 100 * megabyte) || next.reduce((sum, file) => sum + file.size, 0) > 500 * megabyte) {
              setError("Choose up to 50 files, 100 MB each and 500 MB total."); return;
            }
            setFiles(next); setError("");
            if (!title) setTitle(added[0].name.replace(/\.[^.]+$/, "").slice(0, 100) || "Stems/Presets");
          }} /></label>
        </Dropzone>
        <p>Up to 50 files, 100 MB per file and 500 MB total.</p>
        {files.length > 0 && <ul className="stems-upload__files" aria-label="Selected files">{files.map((file, index) => <li key={index}>
          <div><strong>{file.name}</strong><small>{isZip(file) ? "Preset ZIP" : "Audio stem"} · {packSize(file.size)}</small></div>
          <Button size="small" variant="tertiary" aria-label={`Remove ${file.name}`} onClick={async () => {
            if (busy.current) return;
            busy.current = true; setPending(true); setError("");
            try { await discard(file); setFiles((current) => current.filter((entry) => entry !== file)); }
            catch (failure) { setError(failure instanceof Error ? failure.message : "Could not remove the file."); }
            finally { busy.current = false; setPending(false); }
          }}>Remove</Button>
        </li>)}</ul>}
        <label>Bundle name<input required maxLength={100} value={title} onChange={(event) => setTitle(event.currentTarget.value)} /></label>
        <label>Usage note (optional)<textarea maxLength={4000} value={note} onChange={(event) => setNote(event.currentTarget.value)} /></label>
      </fieldset>
      <PrivateDeliveryField value={delivery} onChange={setDelivery} buddies={buddies} title={title} disabled={pending || Boolean(saved)}
        conversation={conversation} bundleGroups={{ options: groups, selected: existingGroup, onSelect: setExistingGroup }} />
      {conversation && !deliveryValid && <p role="alert">This conversation is no longer available. Close this upload and choose an available conversation.</p>}
      {pending && !saved && <ProgressBar value={progress} label="Uploading bundle" />}
      {error && <p role="alert">{error}</p>}
      <div className="pack-actions">
        <Button actionDomain="stems-presets" type="submit" loading={pending} disabled={pending || (Boolean(conversation) && !deliveryValid) || (!saved && (!files.length || !title.trim() || !deliveryValid))}>
          {saved ? "Retry sending" : conversation || existingGroup !== null || delivery.mode !== "none" ? "Upload and send" : "Save privately"}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => void close()}>{saved ? "Done" : "Cancel"}</Button>
      </div>
    </form>
  </Modal>;
}
