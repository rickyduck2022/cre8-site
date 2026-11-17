import type { FormEvent } from "react";
import { useId, useState } from "react";
import { Button } from "../../atoms/Button/Button";
import { ModalFooter } from "../ModalFooter/ModalFooter";
import { UploadProgress } from "../UploadProgress/UploadProgress";
import { TagSelector } from "../TagSelector/TagSelector";
import { FriendPicker } from "../FriendPicker/FriendPicker";
import { PrivateDeliveryField, privateDeliveryValid } from "../PrivateDeliveryField/PrivateDeliveryField";
import type { UploadProgressState } from "../notificationTypes";
import type { Buddy, Dub, PrivateDeliverySelection } from "../../types/domain";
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
  aListApproved?: boolean;
  buddies?: Buddy[];
  aListMembers?: Buddy[];
  initialBuddyIds?: string[];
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
  aListApproved = false,
  buddies = [],
  aListMembers = [],
  initialBuddyIds = [],
}: DubUploadFormProps) {
  const isEditing = Boolean(initialDub);
  const [mediaKind, setMediaKind] = useState<"dub" | "vocal">(initialDub?.mediaKind === "vocal" ? "vocal" : initialMediaKind);
  const noun = initialDub?.mediaKind === "sample" ? "sample" : mediaKind;
  const formId = `dub-upload-form-${useId()}`;
  const [tags, setTags] = useState<string[]>(initialDub?.tags ?? [initialDub?.genre ?? ""].filter(Boolean));
  const [fileError, setFileError] = useState("");
  const [title, setTitle] = useState(initialDub?.title ?? "");
  const submission = useAsyncSubmission(`The ${noun} could not be ${isEditing ? "saved" : "shared"}. Check the notification and try again.`);
  const isSubmitting = submission.pending;
  const [distribution, setDistribution] = useState<"worldwide" | "private" | "alist">("worldwide");
  const [aListPublic, setAListPublic] = useState(initialDub?.aListPublic === true);
  const [buddyIds, setBuddyIds] = useState<string[]>(initialBuddyIds);
  const [privateDelivery, setPrivateDelivery] = useState<PrivateDeliverySelection>(initialBuddyIds.length ? { mode: "individual", buddyIds: initialBuddyIds } : { mode: "none" });
  const effectiveDistribution = isEditing ? initialDub?.distribution : distribution;
  const restrictedAList = effectiveDistribution === "alist" && !aListPublic;
  const eligibleRecipients = restrictedAList ? aListMembers : buddies;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    if (!isEditing && distribution === "private" && !privateDeliveryValid(privateDelivery)) {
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
      ...(initialDub?.mediaKind !== "sample" && (!isEditing || mediaKind !== (initialDub?.mediaKind === "vocal" ? "vocal" : "dub")) ? { mediaKind } : {}),
      title: String(formData.get("title") ?? ""),
      artistId: String(formData.get("artistId") ?? ""),
      tags,
      bpm: bpmValue ? Number(bpmValue) : undefined,
      message: String(formData.get("message") ?? ""),
      distribution: isEditing ? initialDub?.distribution : distribution,
      aListPublic: effectiveDistribution === "alist" ? aListPublic : undefined,
      buddyIds: isEditing ? buddyIds.filter((id) => eligibleRecipients.some((buddy) => buddy.id === id))
        : distribution === "private" ? (privateDelivery.mode === "individual" ? privateDelivery.buddyIds : []) : undefined,
      privateDelivery: !isEditing && distribution === "private" ? privateDelivery : undefined,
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
      setAListPublic(false);
      setBuddyIds([]);
      setPrivateDelivery({ mode: "none" });
      setTitle(initialDub?.title ?? "");
      setFileError("");
    }
  }

  return (
    <>
    <form aria-busy={isSubmitting} className="dub-upload-form" id={formId} onSubmit={submit}>
      <fieldset className="dub-upload-form__fields" disabled={isSubmitting}>
        {lockMediaKind && mediaKind === "vocal" && <p>Adding a vocal does not grant others reuse rights. Use a Vocal Pack to include usage licence terms.</p>}
        {!lockMediaKind && initialDub?.mediaKind !== "sample" && <label className="dub-upload-form__field">
          <span>Media type</span>
          <select aria-label="Media type" value={mediaKind} onChange={(event) => {
            if (event.currentTarget.value === "dub" || event.currentTarget.value === "vocal") setMediaKind(event.currentTarget.value);
          }}><option value="dub">Dub</option><option value="vocal">Vocal</option></select>
          <small>Published pack membership can classify a file as a Sample or Vocal. Vocal classification takes priority. Download access does not grant reuse rights.</small>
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
        {!isEditing && (
          <label className="dub-upload-form__field">
            <span>Distribution</span>
            <select aria-label="Distribution" aria-describedby={!aListApproved ? `${formId}-alist-help` : undefined} value={distribution} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "worldwide" || value === "private" || value === "alist") setDistribution(value);
            }} name="distribution">
              <option value="worldwide">Worldwide - visible to all members</option>
              <option value="private">Private - share with selected friends</option>
              <option value="alist" disabled={!aListApproved}>A-List</option>
            </select>
            {!aListApproved && <small id={`${formId}-alist-help`}>A-List approval is required for exclusive uploads.</small>}
          </label>
        )}
        {!isEditing && distribution === "private" && (
          <PrivateDeliveryField buddies={buddies} title={title}
            value={privateDelivery} onChange={setPrivateDelivery} disabled={isSubmitting} />
        )}
        {isEditing && <p>Distribution: {initialDub?.distribution === "alist" ? "A-List" : initialDub?.distribution === "private" ? "Private" : "Worldwide"} (cannot be changed after upload)</p>}
        {effectiveDistribution === "alist" && (
          <label className="dub-upload-form__public">
            <input checked={aListPublic} onChange={(event) => { setAListPublic(event.currentTarget.checked); setBuddyIds([]); }} type="checkbox" />
            <span><strong>Public</strong><small>Allow everyone to discover and play this A-List {noun}. Turn off to restrict access to approved A-List members; previously downloaded files cannot be recalled.</small></span>
          </label>
        )}
        {isEditing && (
          <div className="dub-upload-form__private-friends">
            <p>Optional: send the saved track to friends in Messenger. Changes create a new version; friends marked Shared received the current version.</p>
            {initialDub?.distribution === "private" && <p>Sending grants private access. Unsend does not revoke access or recall downloaded files.</p>}
            {restrictedAList && <p>Only approved A-List members can receive this dub. Sending to a non-friend adds them to your Friend List.</p>}
            <FriendPicker buddies={eligibleRecipients} label={restrictedAList ? "A-List members" : "friends"} sharedIds={restrictedAList ? buddies.filter((buddy) => buddy.userId && initialDub?.sharedBuddyIds?.includes(buddy.id)).map((buddy) => `member:${buddy.userId}`) : initialDub?.sharedBuddyIds} selectedIds={buddyIds} onChange={setBuddyIds} />
          </div>
        )}
        <div className="dub-upload-form__row">
          <TagSelector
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
        <label className="dub-upload-form__field">
          <span>
            {isEditing ? "Replace audio" : "Audio file"}
            <small>{isEditing ? initialDub?.audioFileName ?? "Optional · up to 100 MB" : "Up to 100 MB"}</small>
          </span>
          <input
            accept="audio/*,.wav"
            name="audioFile"
            onChange={() => setFileError("")}
            required={!isEditing}
            type="file"
          />
        </label>
        {fileError && (
          <span className="dub-upload-form__error" role="alert">
            {fileError}
          </span>
        )}
        <label className="dub-upload-form__field">
          <span>{isEditing ? "Replace artwork" : "Track artwork"} <small>Optional · up to 10 MB</small></span>
          <input
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            name="artworkFile"
            type="file"
          />
        </label>
        <label className="dub-upload-form__field">
          <span>Message</span>
          <textarea defaultValue={initialDub?.message} maxLength={400} name="message" rows={3} />
        </label>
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
      <Button disabled={isSubmitting || (!isEditing && distribution === "private" && !privateDeliveryValid(privateDelivery))} form={formId} loading={isSubmitting} type="submit">
        {isSubmitting ? `${isEditing ? "Saving" : lockMediaKind ? "Adding" : "Sharing"} ${noun}` : (isEditing ? "Save changes" : lockMediaKind ? `Add ${mediaKind === "vocal" ? "Vocal" : "Dub"}` : `Share ${noun}`)}
      </Button>
    </ModalFooter>
    </>
  );
}
