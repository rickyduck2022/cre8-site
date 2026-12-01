import { useEffect, useRef, useState, type FormEvent } from "react";
import { artistTypeDetails, type AccountDetails, type ArtistType } from "../../types/domain";
import { ArtistTypeSelector } from "../ArtistTypeSelector/ArtistTypeSelector";
import { Button } from "../../atoms/Button/Button";
import "../Molecules.css";

export type AccountUpdate = { email: string; password: string } | { isArtist: boolean; artistType?: ArtistType } | { artistType: ArtistType };

export interface AccountSettingsFormProps {
  account: AccountDetails;
  onUpdate: (values: AccountUpdate) => Promise<unknown>;
  onResend: () => Promise<unknown>;
  onBusyChange?: (busy: boolean) => void;
}

export function AccountSettingsForm({ account, onUpdate, onResend, onBusyChange }: AccountSettingsFormProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [artistType, setArtistType] = useState<ArtistType>(account.artistType ?? "producer");
  useEffect(() => setArtistType(account.artistType ?? "producer"), [account.artistType]);
  const busy = useRef(false);

  async function run(action: () => Promise<unknown>, success: string) {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    onBusyChange?.(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Account could not be updated. Try again.");
      return false;
    } finally {
      busy.current = false;
      setPending(false);
      onBusyChange?.(false);
    }
  }

  async function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values = { email: String(data.get("email") ?? "").trim(), password: String(data.get("password") ?? "") };
    if (await run(() => onUpdate(values), "Email change requested. Check your inbox to verify the new address.")) form.reset();
  }

  return <section className="account-form" aria-busy={pending}>
    <p>Your email and account preferences are private, separate from your public profile.</p>
    <div>
      <strong>Recovery email</strong>
      <p>{account.email ?? "No email added"} · {account.emailVerified ? "Verified" : "Not verified"}</p>
      {account.pendingEmail && <p>Awaiting verification: {account.pendingEmail}. Your current recovery address stays active until the new one is verified.</p>}
      {!account.emailVerified && <p>Without a verified email, you cannot recover a forgotten password.</p>}
      {(account.pendingEmail || (account.email && !account.emailVerified)) && <Button disabled={pending} variant="secondary" onClick={() => void run(onResend, "If eligible, a verification email will arrive shortly. Check your inbox and spam folder.")}>Resend verification email</Button>}
    </div>
    <form className="account-form" onSubmit={(event) => void changeEmail(event)}>
      <label className="account-form__field"><span>{account.email ? "New email" : "Email"}</span>
        <input autoComplete="email" disabled={pending} name="email" required type="email" />
      </label>
      <label className="account-form__field"><span>Current password</span>
        <input autoComplete="current-password" disabled={pending} name="password" required type="password" />
      </label>
      <Button disabled={pending} type="submit">Save email</Button>
    </form>
    <div className="account-form">
      <strong>Artist access</strong>
      <p>{account.canUpload ? "You can upload music." : "Become an artist to upload music. No email verification is required."}</p>
      <p>Your public role description does not change upload permission.</p>
      {account.isArtist && <>
        <ArtistTypeSelector value={artistType} onChange={setArtistType} disabled={pending} />
        <p>Saving your type also updates your public role. It recommends your next onboarding journey without restarting your current guide.</p>
        <Button disabled={pending || artistType === (account.artistType ?? "producer")}
          onClick={() => void run(() => onUpdate({ artistType }), `Artist type saved. Your public role is now ${artistTypeDetails[artistType].label}.`)}>
          Save artist type
        </Button>
      </>}
      {account.isArtist && !account.canOptOut && <p>You cannot stop being an artist while you own any tracks or packs, including drafts.</p>}
      <Button disabled={pending || (account.isArtist && !account.canOptOut)} variant="secondary"
        onClick={() => void run(() => onUpdate(account.isArtist ? { isArtist: false }
          : { isArtist: true, artistType: account.artistType ?? "producer" }), account.isArtist ? "Artist access turned off." : "Artist access enabled.")}>
        {account.isArtist ? "Stop being an artist" : "I'm an artist"}
      </Button>
    </div>
    {error && <p className="account-form__error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </section>;
}
