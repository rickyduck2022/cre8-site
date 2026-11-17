import type { AccountDetails, AccountUpdate } from "@craft/ui";

async function accountRequest<T>(path: string, method: "GET" | "POST" | "PATCH", values?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "content-type": "application/json" },
    ...(values === undefined ? {} : { body: JSON.stringify(values) }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error ?? `Request failed (${response.status}). Please try again.`);
  }
  if (response.status === 202 || response.status === 204) return undefined as T;
  return await response.json() as T;
}

export const getAccount = () => accountRequest<AccountDetails>("/api/account", "GET");
export const patchAccount = (values: AccountUpdate) => accountRequest<AccountDetails>("/api/account", "PATCH", values);
export const requestVerification = (email?: string) => accountRequest<void>("/api/account/verification", "POST", email === undefined ? {} : { email });
export const verifyAccountEmail = (token: string) => accountRequest<{ status: "ok" }>("/api/account/verify", "POST", { token });
export const requestPasswordReset = (email: string) => accountRequest<void>("/api/forgot-password", "POST", { email });
export const resetAccountPassword = (token: string, password: string) => accountRequest<{ status: "ok" }>("/api/reset-password", "POST", { token, password });
