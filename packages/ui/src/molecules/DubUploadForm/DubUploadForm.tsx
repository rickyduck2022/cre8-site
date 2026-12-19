import type { FormEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../atoms/Button/Button";
import { Dropzone } from "../Dropzone/Dropzone";
import { FileName } from "../Dropzone/FileName";
import { assignFileToInput, AUDIO_ACCEPT, IMAGE_ACCEPT, MAX_ARTWORK_BYTES, MAX_AUDIO_BYTES, formatFileSize } from "../Dropzone/dropzoneFiles";
import { ModalFooter } from "../ModalFooter/ModalFooter";
import { UploadProgress } from "../UploadProgress/UploadProgress";
import { TagSelector } from "../TagSelector/TagSelector";
import { FriendPicker } from "../FriendPicker/FriendPicker";
import { PrivateDeliveryField, privateDeliveryValid } from "../PrivateDeliveryField/PrivateDeliveryField";
import { ReleaseAudienceField } from "../ReleaseAudienceField/ReleaseAudienceField";
import type { UploadProgressState } from "../notificationTypes";
import type { Buddy, ConversationRecipient, Dub, PrivateDeliverySelection } from "../../types/domain";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import "../Molecules.css";

export interface DubUploadFormValues {
  mediaKind?: "dub" | "vocal";
  title: string;
  artistId: string;
  tags: string[];
  bpm?: number;
  message: string;
  audioFile?: File;
  artworkFile?: File;
  distribution?: "worldwide" | "private" | "alist";
  aListPublic?: boolean;
  buddyIds?: string[];
  privateDelivery?: PrivateDeliverySelection;
}

export interface DubUploadFormProps {
  lockMediaKind?: boolean;
  initialMediaKind?: "dub" | "vocal";
  artists: Array<{ id: string; name: string }>;
  onSubmit: (values: DubUploadFormValues) => unknown | Promise<unknown>;
  onCancel: () => void;
  uploadProgress?: UploadProgressState | null;
  submissionError?: string;
  initialDub?: Dub;
  buddies?: Buddy[];
  aListMembers?: Buddy[];
  initialBuddyIds?: string[];
  conversation?: ConversationRecipient;
  initialAudioFile?: File;
}

export function DubUploadForm({
  artists,
  onCancel,
  onSubmit,
  uploadProgress = null,
  submissionError = "",
  initialDub,
  initialMediaKind = "dub",
  lockMediaKind = false,
  buddies = [],
  aListMembers = [],
  initialBuddyIds = [],
  conversation,
  initialAudioFile,
}: DubUploadFormProps) {
  const audioInput = useRef<HTMLInputElement>(null);
  const artworkInput = useRef<HTMLInputElement>(null);

  function acceptAudioFile(file: File) {
    assignFileToInput(audioInput.current, file);
    setAudioName(file.name);
    setAudioSize(file.size);
    setFileError("");
    if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 100));
  }

  const restoreAudioFocus = useRef(false);
  function removeAudio() {
    if (audioInput.current) audioInput.current.value = "";
    setAudioName("");
    setAudioSize(0);
    setFileError("");
    restoreAudioFocus.current = true;
  }
  useEffect(() => {
    if (restoreAudioFocus.current && !audioName) {
      restoreAudioFocus.current = false;
      audioInput.current?.focus();
    }
  });

  function replaceAudio() {
    audioInput.current?.click();
  }

  function previewArtwork(file: File | null) {
    if (artworkPreview) {
      try { URL.revokeObjectURL(artworkPreview); } catch { /* non-browser runtimes */ }
    }
    if (!file) { setArtworkPreview(null); return; }
    try { setArtworkPreview(URL.createObjectURL(file)); }
    catch { setArtworkPreview(null); }
  }

  useEffect(() => () => {
    if (artworkPreview) {
      try { URL.revokeObjectURL(artworkPreview); } catch { /* non-browser runtimes */ }
    }
    // The preview URL is released when it is replaced or the form unmounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialAudioFile) acceptAudioFile(initialAudioFile);
    // Seed once per dropped file; title state is read at drop time only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAudioFile]);
  const isEditing = Boolean(initialDub);
  const [mediaKind, setMediaKind] = useState<"dub" | "vocal">(initialDub?.mediaKind === "vocal" ? "vocal" : initialMediaKind);
  const noun = initialDub?.mediaKind === "stems-presets" ? "stems-presets" : mediaKind;
  const formId = `dub-upload-form-${useId()}`;
  const [tags, setTags] = useState<string[]>(initialDub?.tags ?? [initialDub?.genre ?? ""].filter(Boolean));
  const [fileError, setFileError] = useState("");
  const [audioName, setAudioName] = useState("");
  const [audioSize, setAudioSize] = useState(0);
  const [artworkName, setArtworkName] = useState("");
  const [artworkPreview, setArtworkPreview] = useState<string | null>(null);
  const [title, setTitle] = useState(initialDub?.title ?? "");
  const submission = useAsyncSubmission(`The ${noun} could not be ${isEditing ? "saved" : "shared"}. Check the notification and try again.`);
  const isSubmitting = submission.pending;
  const [distribution, setDistribution] = useState<"worldwide" | "private" | "alist">("worldwide");
  const [buddyIds, setBuddyIds] = useState<string[]>(initialBuddyIds);
  const [privateDelivery, setPrivateDelivery] = useState<PrivateDeliverySelection>(initialBuddyIds.length ? { mode: "individual", buddyIds: initialBuddyIds } : { mode: "none" });
  const effectiveDistribution = isEditing ? initialDub?.distribution : conversation ? "private" : distribution;
  const audienceLabel = conversation ? `Private to ${conversation.name}` : effectiveDistribution === "private" ? "Private" : effectiveDistribution === "alist" ? "A-List" : "Worldwide";
  const restrictedAList = effectiveDistribution === "alist";
  const eligibleRecipients = restrictedAList ? aListMembers : buddies;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    if (!isEditing && !conversation && distribution === "private" && !privateDeliveryValid(privateDelivery)) {
      setFileError("Choose recipients and a group name before publishing.");
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    const audioFile = formData.get("audioFile");
    const artworkFile = formData.get("artworkFile");
    const selectedAudioFile = audioFile instanceof File && audioFile.size > 0
      ? audioFile
      : undefined;
    if (!selectedAudioFile && !initialDub) {
      setFileError("Choose a WAV or audio file to upload.");
      return;
    }

    const bpmValue = String(formData.get("bpm") ?? "").trim();
    const saved = await submission.run(() => onSubmit({
      ...(initialDub?.mediaKind !== "stems-presets" && (!isEditing || mediaKind !== (initialDub?.mediaKind === "vocal" ? "vocal" : "dub")) ? { mediaKind } : {}),
      title: String(formData.get("title") ?? ""),
      artistId: String(formData.get("artistId") ?? ""),
      tags,
      bpm: bpmValue ? Number(bpmValue) : undefined,
      message: String(formData.get("message") ?? ""),
      distribution: effectiveDistribution,
      aListPublic: effectiveDistribution === "alist" ? false : undefined,
      buddyIds: conversation ? [] : isEditing ? buddyIds.filter((id) => eligibleRecipients.some((buddy) => buddy.id === id))
        : distribution === "private" ? (privateDelivery.mode === "individual" ? privateDelivery.buddyIds : []) : undefined,
      privateDelivery: !conversation && !isEditing && distribution === "private" ? privateDelivery : undefined,
      audioFile: selectedAudioFile,
      artworkFile:
        artworkFile instanceof File && artworkFile.size > 0
          ? artworkFile
          : undefined,
    }));
    if (saved) {
      form.reset();
      setTags([]);
      setDistribution("worldwide");
      setBuddyIds([]);
      setPrivateDelivery({ mode: "none" });
      setTitle(initialDub?.title ?? "");
      setAudioName("");
      setAudioSize(0);
      setArtworkName("");
      previewArtwork(null);
      setFileError("");
    }
  }

  return (
    <>
    <form aria-busy={isSubmitting} className="dub-upload-form" id={formId} onSubmit={submit}>
      <fieldset className="dub-upload-form__fields" disabled={isSubmitting}>
        <div className="dub-upload-form__workspace"><div className="dub-upload-form__main">
            <section className="dub-upload-form__section" aria-label="Audio">
              <h2>Audio</h2>
              {audioName ? (
                <div className="dub-upload-form__filerow">
                  <FileName name={audioName} className="dub-upload-form__filename" />
                  <small>{formatFileSize(audioSize)} · Ready</small>
                  <div className="dub-upload-form__filerow-actions">
                    <Button size="small" variant="secondary" onClick={replaceAudio}>Replace</Button>
                    <Button size="small" variant="tertiary" onClick={removeAudio}>Remove</Button>
                  </div>
                  <input
                    ref={audioInput}
                    accept={AUDIO_ACCEPT}
                    name="audioFile"
                    onChange={(event) => { const chosen = event.currentTarget.files?.[0]; if (chosen) { setAudioName(chosen.name); setAudioSize(chosen.size); } setFileError(""); }}
                    required={!isEditing}
                    type="file"
                    className="sr-only"
                    aria-label={isEditing ? "Replace audio" : "Audio file"}
                  />
                </div>
              ) : (
                <Dropzone tone="audio" accent={mediaKind === "vocal" ? "vocal" : "dub"}
                  label="Drop an audio file to upload it"
                  heading={mediaKind === "vocal" ? "Drop your vocal here" : "Drop your dub here"}
                  touchHeading={mediaKind === "vocal" ? "Choose your vocal" : "Choose your dub"}
                  accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES} multiple={false}
                  inputLabel={isEditing ? "Replace audio" : "Audio file"}
                  inputName="audioFile" inputRequired={!isEditing} inputRef={audioInput}
                  disabled={isSubmitting} disabledReason={isSubmitting ? (isEditing ? "Saving…" : "Sharing…") : undefined}
                  onFiles={([file]) => acceptAudioFile(file)}
                  showError={false} onIssues={(issues) => setFileError(issues.map((issue) => issue.message).join(" "))} />
              )}
              {fileError && (
                <span className="dub-upload-form__error" role="alert">
                  {fileError}
                </span>
              )}
            </section>
            <section className="dub-upload-form__section" aria-label="Track details">
              <h2>Track details</h2>
              {lockMediaKind && mediaKind === "vocal" && <p>Adding a vocal does not grant others reuse rights. Use a Vocal Pack to include usage licence terms.</p>}
              {!lockMediaKind && initialDub?.mediaKind !== "stems-presets" && <label className="dub-upload-form__field">
                <span>Media type</span>
                <select aria-label="Media type" value={mediaKind} onChange={(event) => {
                  if (event.currentTarget.value === "dub" || event.currentTarget.value === "vocal") setMediaKind(event.currentTarget.value);
                }}><option value="dub">Dub</option><option value="vocal">Vocal</option></select>
                <small>Published pack membership can classify a file as Stems/Presets or Vocal. Vocal classification takes priority. Download access does not grant reuse rights.</small>
              </label>}
              <label className="dub-upload-form__field">
                <span>Track title</span>
                <input autoFocus value={title} onChange={(event) => setTitle(event.currentTarget.value)} maxLength={100} name="title" required />
              </label>
              <label className="dub-upload-form__field">
                <span>Artist profile</span>
                <select defaultValue={initialDub?.artistId} name="artistId" required>
                  {artists.map((artist) => (
                    <option key={artist.id} value={artist.id}>
                      {artist.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="dub-upload-form__field">
                <span>Message <small>Optional</small></span>
                <textarea defaultValue={initialDub?.message} maxLength={400} name="message" rows={3} />
              </label>
            </section>
            <section className="dub-upload-form__section" aria-label="Sharing">
              <h2>Sharing</h2>
              {!isEditing && !conversation && (
                <ReleaseAudienceField className="dub-upload-form__field" value={distribution} onChange={setDistribution} />
              )}
              {!isEditing && effectiveDistribution === "private" && (
                <PrivateDeliveryField buddies={buddies} title={title}
                  value={privateDelivery} onChange={setPrivateDelivery} disabled={isSubmitting} conversation={conversation} />
              )}
              {isEditing && <p>Distribution: {initialDub?.distribution === "alist" ? "A-List" : initialDub?.distribution === "private" ? "Private" : "Worldwide"} (cannot be changed after upload)</p>}
              {isEditing && (
                <div className="dub-upload-form__private-friends">
                  <p>Optional: send the saved track to friends in Messenger. Changes create a new version; friends marked Shared received the current version.</p>
                  {initialDub?.distribution === "private" && <p>Sending grants private access. Unsend does not revoke access or recall downloaded files.</p>}
                  {restrictedAList && <p>Only approved A-List members can receive this dub. Sending to a non-friend adds them to your Friend List.</p>}
                  <FriendPicker buddies={eligibleRecipients} label={restrictedAList ? "A-List members" : "friends"} sharedIds={restrictedAList ? buddies.filter((buddy) => buddy.userId && initialDub?.sharedBuddyIds?.includes(buddy.id)).map((buddy) => `member:${buddy.userId}`) : initialDub?.sharedBuddyIds} selectedIds={buddyIds} onChange={setBuddyIds} />
                </div>
              )}
            </section>
            <section className="dub-upload-form__section" aria-label="Tags and tempo">
              <h2>Tags and tempo</h2>
              <div className="dub-upload-form__row">
                <TagSelector
                  actionDomain={noun}
                  label="Tags"
                  options={["Jump Up", "Rollers", "Dancefloor", "Jungle", "Liquid", "Neurofunk", "Vocal", "Deep", "Minimal", "Techstep", "Atmospheric", "Old School"]}
                  onChange={setTags}
                  value={tags}
                />
                <label className="dub-upload-form__field dub-upload-form__field--bpm">
                  <span>BPM</span>
                  <input
                    defaultValue={initialDub?.bpm || ""}
                    max="300"
                    min="1"
                    name="bpm"
                    placeholder="Optional"
                    type="number"
                  />
                </label>
              </div>
            </section>
            <section className="dub-upload-form__section" aria-label="Artwork">
              <h2>Artwork <small>Optional</small></h2>
              <Dropzone tone="audio" compact accent={mediaKind === "vocal" ? "vocal" : "dub"}
                label="Drop artwork to use it"
                browseLabel={isEditing ? "Replace artwork" : "Choose artwork"}
                accept={IMAGE_ACCEPT.split(",")} maxSizeBytes={MAX_ARTWORK_BYTES} multiple={false}
                inputLabel={isEditing ? "Replace artwork" : "Track artwork"}
                inputName="artworkFile" inputRef={artworkInput}
                disabled={isSubmitting} disabledReason={isSubmitting ? (isEditing ? "Saving…" : "Sharing…") : undefined}
                onFiles={([file]) => { assignFileToInput(artworkInput.current, file); if (file) { setArtworkName(file.name); previewArtwork(file); } }}
                showError={false} onIssues={(issues) => setFileError(issues.map((issue) => issue.message).join(" "))} />
              {artworkPreview && <img src={artworkPreview} alt="" className="dub-upload-form__artwork-preview" />}
            </section>
          </div>
            <aside className="dub-upload-form__aside"><section className="dub-upload-summary" aria-label="Release summary">
              <h2>Release summary</h2>
              <dl>
                <div><dt>Track</dt><dd>{title.trim() || "Untitled track"}</dd></div>
                <div><dt>Format</dt><dd>{noun === "vocal" ? "Vocal" : "Dub"}</dd></div>
                <div><dt>Audio</dt><dd>{audioName || "No file chosen yet"}</dd></div>
                <div><dt>Artwork</dt><dd>{artworkName || "Not set"}</dd></div>
                <div><dt>Audience</dt><dd>{audienceLabel}</dd></div>
              </dl>
            </section></aside>
        </div>
      </fieldset>
      {(submissionError || submission.error) && (
        <p className="dub-upload-form__error" role="alert">
          {submissionError || submission.error}
        </p>
      )}
    </form>
    <ModalFooter>
      {uploadProgress && <UploadProgress progress={uploadProgress} />}
      <Button disabled={isSubmitting} form={formId} onClick={onCancel} type="button" variant="secondary">
        Cancel
      </Button>
      <Button actionDomain={noun} disabled={isSubmitting || (!conversation && !isEditing && distribution === "private" && !privateDeliveryValid(privateDelivery))} form={formId} loading={isSubmitting} type="submit">
        {isSubmitting ? `${isEditing ? "Saving" : lockMediaKind ? "Adding" : "Sharing"} ${noun}` : conversation ? "Upload and send" : (isEditing ? "Save changes" : lockMediaKind ? `Add ${mediaKind === "vocal" ? "Vocal" : "Dub"}` : `Share ${noun}`)}
      </Button>
    </ModalFooter>
    </>
  );
}
