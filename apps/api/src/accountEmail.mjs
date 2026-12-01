export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function validArtistType(value) {
  return value === "producer" || value === "vocalist";
}

export function accountArtistType(user) {
  if (user.artistType != null && !validArtistType(user.artistType)) throw new Error("Invalid stored artist type.");
  return user.artistType ?? (user.isArtist === true ? "producer" : null);
}

export function accountDetails(data, user) {
  return {
    email: user.email ?? null,
    pendingEmail: user.pendingEmail ?? null,
    emailVerified: Boolean(user.emailVerifiedAt),
    isArtist: user.isArtist === true,
    artistType: accountArtistType(user),
    canUpload: user.isArtist === true,
    canOptOut: !data.dubs.some((dub) => dub.uploaderId === user.id)
      && !data.packs.some((pack) => pack.ownerId === user.id),
  };
}

export function createAccountEmailService(env = process.env, sendRequest = fetch) {
  if (!env.RESEND_API_KEY || !env.ACCOUNT_EMAIL_FROM || !env.PUBLIC_APP_URL) return null;
  const origin = new URL(env.PUBLIC_APP_URL);
  if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password
    || origin.pathname !== "/" || origin.search || origin.hash
    || (env.NODE_ENV === "production" && origin.protocol !== "https:")) {
    throw new Error("PUBLIC_APP_URL must be a canonical origin (HTTPS in production).");
  }
  return {
    origin: origin.origin,
    async send({ to, purpose, url }) {
      const reset = purpose === "reset";
      const response = await sendRequest("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          from: env.ACCOUNT_EMAIL_FROM, to: [to],
          subject: reset ? "Reset your cre8 password" : "Verify your cre8 email",
          text: `${reset ? "Reset your password" : "Verify your email"}: ${url}\n\nThis single-use link expires in ${reset ? "30 minutes" : "24 hours"}. If you did not request it, ignore this email.`,
        }),
      });
      if (!response.ok) throw Object.assign(new Error("Account email provider rejected delivery."), { code: `MAIL_HTTP_${response.status}` });
    },
  };
}
