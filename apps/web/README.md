# Community frontend: private accounts

Registration uses `AccountRegistrationForm`: Display name, private email,
password/confirmation and an unchecked **I'm an artist** choice. Sign-in accepts
email or the existing username. Public **Edit profile** does not edit account
email or grant artist permissions.

The authenticated snapshot's `account` and `GET /api/account` return the separate
owner-only `AccountDetails` type. **Account settings** supports password-confirmed
email changes, verification resend and artist opt-in/out. Pending email changes
leave the current verified recovery address active until verification succeeds.
Existing artists keep server-granted upload access; without a verified recovery
email, a forgotten password cannot be recovered automatically.

All music-upload entry points use `account.canUpload === true`, never a profile
role or a missing-field fallback. This includes packs, Messenger, workspace and
tutorial upload actions. New artists must verify email first; existing content,
including draft packs/tracks, can prevent artist opt-out. Profile image editing,
listening and messaging remain independent.

Recovery requests and signed-out verification resend show generic acceptance,
not delivery confirmation. Errors (including unavailable mail service) remain
visible and retryable. Canonical email links use
`/#/reset-password?token=…` and `/#/verify-email?token=…`. The app captures tokens
only in memory, strips them with `replaceState`, and submits them in a POST body
only after explicit confirmation. Reloading a stripped link requires reopening
the email. Successful password reset clears the local session and requires
normal sign-in; it does not automatically log in. Shared dub/pack destinations
survive ordinary sign-in, signup and forgotten-password request navigation.

Focused validation (from the repository root):

```powershell
pnpm.cmd --filter @craft/ui build
pnpm.cmd --filter @craft/ui exec vitest run src/molecules/AccountRegistrationForm/AccountRegistrationForm.test.tsx src/molecules/AccountRecoveryForm/AccountRecoveryForm.test.tsx src/molecules/AccountSettingsForm/AccountSettingsForm.test.tsx src/AppAuth.test.tsx
pnpm.cmd --filter @craft/web build
```

Mail delivery and token persistence are API responsibilities. Frontend tests do
not prove real inbox delivery; no mail credentials belong in this app or stories.
