import type { FormEvent } from "react";
import { useId, useState } from "react";
import { Button } from "../../atoms/Button/Button";
import { Checkbox } from "../../atoms/Checkbox/Checkbox";
import type { ArtistType } from "../../types/domain";
import { ArtistTypeSelector } from "../ArtistTypeSelector/ArtistTypeSelector";
import "../Molecules.css";

export interface AccountRegistrationValues {
  displayName: string;
  email: string;
  isArtist: boolean;
  artistType: ArtistType | null;
  password: string;
}

export interface AccountRegistrationFormProps {
  error?: string;
  isSubmitting?: boolean;
  onSubmit: (values: AccountRegistrationValues) => void;
  onSwitchToSignIn: () => void;
}

export function AccountRegistrationForm({
  error,
  isSubmitting = false,
  onSubmit,
  onSwitchToSignIn,
}: AccountRegistrationFormProps) {
  const [passwordError, setPasswordError] = useState("");
  const [isArtist, setIsArtist] = useState(false);
  const [artistType, setArtistType] = useState<ArtistType>("producer");
  const emailHintId = useId();
  const artistHintId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    if (password !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setPasswordError("");
    onSubmit({
      displayName: String(formData.get("displayName") ?? ""),
      email: String(formData.get("email") ?? "").trim(),
      isArtist,
      artistType: isArtist ? artistType : null,
      password,
    });
  }

  return (
    <form className="account-form" onSubmit={submit} aria-busy={isSubmitting}>
      <section aria-label="Artist access" className="account-form__artist" data-action-domain="general" data-selected={isArtist}>
        <label className="account-form__choice">
          <Checkbox aria-describedby={artistHintId} checked={isArtist} disabled={isSubmitting}
            name="isArtist" onChange={(event) => setIsArtist(event.target.checked)} />
          <strong>I'm an artist</strong>
        </label>
        <p id={artistHintId}>{isArtist ? "Upload music, listen and message immediately. Email verification is only needed for password recovery." : "Listen, discover and message. You can become an artist later in Account settings."}</p>
        {isArtist && <ArtistTypeSelector value={artistType} onChange={setArtistType} disabled={isSubmitting} />}
      </section>
      <label className="account-form__field">
        <span>Display name</span>
        <input autoComplete="name" disabled={isSubmitting} maxLength={60} name="displayName" required />
      </label>
      <label className="account-form__field">
        <span>Email</span>
        <input aria-describedby={emailHintId} autoComplete="email" disabled={isSubmitting} name="email" type="email" />
      </label>
      <small id={emailHintId}>Optional. Your email is private. Add and verify it to enable password recovery.</small>
      <label className="account-form__field">
        <span>Password</span>
        <input
          autoComplete="new-password"
          disabled={isSubmitting}
          maxLength={128}
          minLength={8}
          name="password"
          required
          type="password"
        />
      </label>
      <label className="account-form__field">
        <span>Confirm password</span>
        <input
          autoComplete="new-password"
          disabled={isSubmitting}
          maxLength={128}
          minLength={8}
          name="confirmPassword"
          required
          type="password"
        />
      </label>
      {(error || passwordError) && (
        <span className="account-form__error" role="alert">
          {passwordError || error}
        </span>
      )}
      <div className="account-form__actions">
        <Button
          disabled={isSubmitting}
          onClick={onSwitchToSignIn}
          type="button"
          variant="tertiary"
        >
          Back to sign in
        </Button>
        <Button loading={isSubmitting} type="submit">
          Create account
        </Button>
      </div>
    </form>
  );
}
