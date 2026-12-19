import type { FormEvent } from "react";
import { useId, useRef, useState } from "react";
import { Button } from "../../atoms/Button/Button";
import { Dropzone } from "../Dropzone/Dropzone";
import { assignFileToInput, IMAGE_ACCEPT, MAX_ARTWORK_BYTES } from "../Dropzone/dropzoneFiles";
import { ModalFooter } from "../ModalFooter/ModalFooter";
import { TagSelector } from "../TagSelector/TagSelector";
import "../Molecules.css";

export interface EditableProfile {
  displayName: string;
  bio: string;
  genre: string;
  role: string;
  avatarUrl?: string;
  bannerUrl?: string;
  links?: Array<{ label: string; url: string }>;
  avatarFile?: File;
  bannerFile?: File;
}

export interface EditProfileFormProps {
  profile: EditableProfile;
  onCancel: () => void;
  onSubmit: (profile: EditableProfile) => void;
  isSubmitting?: boolean;
  submissionError?: string;
}

export function EditProfileForm({ onCancel, onSubmit, profile, isSubmitting = false, submissionError = "" }: EditProfileFormProps) {
  const formId = `edit-profile-form-${useId()}`;
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const linkLabels = [...new Set(["SoundCloud", "Spotify", "YouTube", "Bandcamp", "Other website / custom link", ...(profile.links ?? []).map((link) => link.label)])];
  const genreOptions = [...new Set(["Drum & Bass", "Jungle", ...profile.genre.split(",").map((item) => item.trim()).filter(Boolean)])];
  const [genres, setGenres] = useState(profile.genre.split(",").map((item) => item.trim()).filter(Boolean));
  const [links, setLinks] = useState(linkLabels.map((label) => ({
    label,
    url: profile.links?.find((link) => link.label === label)?.url ?? "",
  })));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    const formData = new FormData(event.currentTarget);
    onSubmit({
      displayName: String(formData.get("displayName") ?? "").trim(),
      role: String(formData.get("role") ?? "").trim(),
      genre: genres.join(", "),
      bio: String(formData.get("bio") ?? "").trim(),
      avatarFile: formData.get("avatarFile") instanceof File && (formData.get("avatarFile") as File).size ? formData.get("avatarFile") as File : undefined,
      bannerFile: formData.get("bannerFile") instanceof File && (formData.get("bannerFile") as File).size ? formData.get("bannerFile") as File : undefined,
      links: links.filter((link) => link.url.trim()),
    });
  }

  return (
    <>
    <form aria-busy={isSubmitting} className="edit-profile-form" id={formId} onSubmit={submit}>
      <fieldset className="edit-profile-form__fields" disabled={isSubmitting}>
      <label className="edit-profile-form__field">
        <span>Display name</span>
        <input autoFocus maxLength={100} name="displayName" required defaultValue={profile.displayName} />
      </label>
      <label className="edit-profile-form__field">
        <span>Role</span>
        <input maxLength={100} name="role" defaultValue={profile.role} />
      </label>
      <TagSelector label="Genres" options={genreOptions} onChange={setGenres} value={genres} />
      <Dropzone label="Drop a profile picture here" hint="JPG, PNG or WebP · max 2 MB" accept={IMAGE_ACCEPT.split(",")} maxSizeBytes={2 * 1024 * 1024} multiple={false}
        disabled={isSubmitting} onFiles={([file]) => assignFileToInput(avatarInput.current, file)}>
        <label className="edit-profile-form__field"><span>Profile picture <small>JPG, PNG or WebP · max 2 MB</small></span>
          <input ref={avatarInput} accept={IMAGE_ACCEPT} name="avatarFile" type="file" /></label>
      </Dropzone>
      <Dropzone label="Drop a cover banner here" hint="JPG, PNG or WebP · max 10 MB" accept={IMAGE_ACCEPT.split(",")} maxSizeBytes={MAX_ARTWORK_BYTES} multiple={false}
        disabled={isSubmitting} onFiles={([file]) => assignFileToInput(bannerInput.current, file)}>
        <label className="edit-profile-form__field"><span>Cover banner <small>JPG, PNG or WebP · max 10 MB</small></span>
          <input ref={bannerInput} accept={IMAGE_ACCEPT} name="bannerFile" type="file" /></label>
      </Dropzone>
      <label className="edit-profile-form__field">
        <span>About me</span>
        <textarea maxLength={500} name="bio" rows={4} defaultValue={profile.bio} />
      </label>
      <fieldset className="edit-profile-form__links">
        <legend>Links</legend>
        {links.map((link, index) => (
          <label className="edit-profile-form__field" key={link.label}>
            <span>{link.label}</span>
            <input
              maxLength={300}
              onChange={(event) => {
                const url = event.currentTarget.value;
                setLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, url } : item));
              }}
              placeholder="https://"
              type="url"
              value={link.url}
            />
          </label>
        ))}
      </fieldset>
      </fieldset>
      {submissionError && <p className="edit-profile-form__error" role="alert">{submissionError}</p>}
    </form>
    <ModalFooter>
      <Button disabled={isSubmitting} form={formId} onClick={onCancel} type="button" variant="secondary">Cancel</Button>
      <Button disabled={isSubmitting} loading={isSubmitting} form={formId} type="submit">{isSubmitting ? "Saving profile" : "Save profile"}</Button>
    </ModalFooter>
    </>
  );
}
