import { useRef, useState, type FormEvent } from "react";
import { Button } from "../../atoms/Button/Button";
import "../Molecules.css";

export type AccountRecoveryMode = "forgot-password" | "resend-verification" | "reset-password" | "verify-email";
export interface AccountRecoveryValues { email?: string; password?: string }
export interface AccountRecoveryFormProps {
  mode: AccountRecoveryMode;
  hasToken?: boolean;
  onSubmit: (values: AccountRecoveryValues) => Promise<unknown>;
  onBack: () => void;
  onRequestNew?: () => void;
}

export function AccountRecoveryForm({ mode, hasToken = false, onSubmit, onBack, onRequestNew }: AccountRecoveryFormProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [success, setSuccess] = useState(false);
  const busy = useRef(false);
  const requestEmail = mode === "forgot-password" || mode === "resend-verification";
  const unusable = !requestEmail && !hasToken;
  const title = mode === "forgot-password" ? "Forgot password?" : mode === "resend-verification" ? "Resend verification email" : mode === "reset-password" ? "Reset password" : "Verify email";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || unusable) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (mode === "reset-password" && password !== String(data.get("confirmPassword") ?? "")) {
      setError("Passwords do not match.");
      setLinkError(false);
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    setLinkError(false);
    setSuccess(false);
    try {
      await onSubmit(requestEmail ? { email: String(data.get("email") ?? "").trim() } : mode === "reset-password" ? { password } : {});
      form.reset();
      setSuccess(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request failed. Please try again.");
      setLinkError(!requestEmail);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <section className="account-form">
    <h1>{title}</h1>
    {unusable ? <p role="alert">This link is missing or unusable. Request a new email and open the newest link.</p>
      : <form className="account-form" aria-busy={pending} onSubmit={(event) => void submit(event)}>
        {requestEmail && <label className="account-form__field"><span>Email</span><input autoComplete="email" disabled={pending} name="email" required type="email" /></label>}
        {!success && mode === "reset-password" && <>
          <label className="account-form__field"><span>New password</span><input autoComplete="new-password" disabled={pending} maxLength={128} minLength={8} name="password" required type="password" /></label>
          <label className="account-form__field"><span>Confirm password</span><input autoComplete="new-password" disabled={pending} maxLength={128} minLength={8} name="confirmPassword" required type="password" /></label>
          <p>Resetting your password signs out all your sessions. Sign in again with your new password.</p>
        </>}
        {!success && mode === "verify-email" && <p>Confirm below to verify your email. Opening this link does not change your account.</p>}
        {(!success || requestEmail) && <Button loading={pending} type="submit">{requestEmail ? success ? "Send again" : "Send email" : title}</Button>}
      </form>}
    {error && <p className="account-form__error" role="alert">{error}{linkError && " If this link has expired or was already used, request a new email."}</p>}
    {success && <p role="status">{requestEmail ? "If eligible, an email will arrive shortly. Check your inbox and spam folder." : mode === "reset-password" ? "Password reset. Sign in with your new password." : "Email verified. You can continue to your account."}</p>}
    <Button disabled={pending} variant="tertiary" onClick={onBack}>{mode === "verify-email" && success ? "Continue to cre8" : "Back to sign in"}</Button>
    {!requestEmail && onRequestNew && <Button disabled={pending} variant="tertiary" onClick={onRequestNew}>Request a new {mode === "reset-password" ? "reset" : "verification"} email</Button>}
  </section>;
}
