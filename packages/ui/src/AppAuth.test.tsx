import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../../apps/web/src/app/App";
import type { AccountDetails } from "./types/domain";

const mocks = vi.hoisted(() => ({
  login: vi.fn(), register: vi.fn(), clearSession: vi.fn(), refreshAccount: vi.fn(), notify: vi.fn(),
  signedIn: false, memberId: "me", account: null as AccountDetails | null,
}));
vi.mock("../../../apps/web/src/hooks/useCommunity", () => ({
  useCommunity: () => ({
    loading: false,
    login: mocks.login,
    registerAccount: mocks.register,
    clearSession: mocks.clearSession,
    refreshAccount: mocks.refreshAccount,
    notify: mocks.notify,
    unreadCount: 0,
    notifications: [],
    activeNotifications: [],
    state: {
      member: mocks.signedIn ? { id: mocks.memberId, username: "amber", displayName: "Amber" } : null,
      account: mocks.account,
      dubs: [], packs: [], artists: [], conversations: [], sharedDubIds: new Set(), likedDubIds: new Set(), suggestedMembers: [], buddies: [],
    },
  }),
}));
vi.mock("../../../apps/web/src/hooks/useDubSearch", () => ({ useDubSearch: () => ({ results: [] }) }));
vi.mock("../../../apps/web/src/hooks/useMemberSearch", () => ({ useMemberSearch: () => ({ members: [], isSearching: false }) }));

beforeAll(() => {
  HTMLDialogElement.prototype.show = function () { this.open = true; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

beforeEach(() => {
  mocks.signedIn = false;
  mocks.memberId = "me";
  mocks.account = null;
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("authentication screens", () => {
  it.each(["producer", "vocalist"] as const)("starts %s signup onboarding before offering the original shared release", async (artistType) => {
    const target = artistType === "vocalist" ? "pack" : "dub";
    const href = target === "pack" ? "#pack?id=shared-artist" : "#share?dub=shared-artist";
    window.history.replaceState(null, "", `#sign-in?${target}=shared-artist`);
    const progress = { version: 1, desktop: { dismissed: false, completed: [] }, mobile: { dismissed: false, completed: [] } };
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.body && JSON.parse(String(options.body)).action === "dismiss") progress.desktop.dismissed = true;
      return new Response(JSON.stringify(progress));
    }));
    mocks.register.mockImplementation(async () => {
      mocks.signedIn = true;
      mocks.account = { email: null, pendingEmail: null, emailVerified: true, isArtist: true, artistType, canUpload: true, canOptOut: true };
      return "me";
    });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "I'm an artist" }));
    if (artistType === "vocalist") fireEvent.click(screen.getByRole("radio", { name: "Vocalist" }));
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Amber" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "long-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("heading", { name: artistType === "vocalist" ? "Vocals: explore the vault" : "Dubs: explore the vault" })).toBeVisible();
    expect(window.location.hash).toBe(artistType === "vocalist" ? "#vocals" : "#dubs");
    expect(screen.queryByRole("link", { name: "Open shared release" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Skip lesson" }));
    expect(await screen.findByRole("link", { name: "Open shared release" })).toHaveAttribute("href", href);
    expect(window.location.hash).not.toBe(href);
  });
  it.each([null, "amber@example.test"])("shows a dismissible recovery reminder with a working settings action (email=%s)", async (email) => {
    mocks.signedIn = true;
    mocks.account = { email, pendingEmail: null, emailVerified: false, isArtist: false, artistType: null, canUpload: false, canOptOut: true };
    mocks.refreshAccount.mockResolvedValue(mocks.account);
    render(<App />);
    const notice = screen.getByRole("note", { name: "recovery email reminder" });
    expect(notice).toHaveTextContent(email ? "Verify your email to enable password recovery." : "Add and verify a recovery email to protect your account.");
    expect(screen.getByRole("button", { name: "Dismiss recovery email reminder" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Account settings", exact: true }));
    expect(await screen.findByRole("dialog", { name: "Account settings" })).toBeVisible();
    expect(mocks.refreshAccount).toHaveBeenCalledOnce();
  });

  it("persists recovery reminder dismissal per account and hides it after verification", () => {
    mocks.signedIn = true;
    mocks.account = { email: null, pendingEmail: null, emailVerified: false, isArtist: false, artistType: null, canUpload: false, canOptOut: true };
    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss recovery email reminder" }));
    expect(screen.queryByRole("note", { name: "recovery email reminder" })).not.toBeInTheDocument();
    unmount();
    const { rerender } = render(<App />);
    expect(screen.queryByRole("note", { name: "recovery email reminder" })).not.toBeInTheDocument();
    mocks.memberId = "another-member";
    rerender(<App />);
    expect(screen.getByRole("note", { name: "recovery email reminder" })).toBeVisible();
    mocks.account = { ...mocks.account, email: "amber@example.test", emailVerified: true };
    rerender(<App />);
    expect(screen.queryByRole("note", { name: "recovery email reminder" })).not.toBeInTheDocument();
  });

  it("returns to the shared dub after successful sign-in but stays on failure", async () => {
    window.history.replaceState(null, "", "#sign-in?dub=shared-one");
    mocks.login.mockRejectedValueOnce(new Error("Incorrect password")).mockResolvedValueOnce(undefined);
    render(<App />);
    fireEvent.change(screen.getByLabelText("Email or username"), { target: { value: "amber" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByText("Incorrect password");
    expect(window.location.hash).toBe("#sign-in?dub=shared-one");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(window.location.hash).toBe("#share?dub=shared-one"));
  });

  it("returns to the shared dub after registration without email", async () => {
    window.history.replaceState(null, "", "#sign-in?dub=shared-two");
    mocks.register.mockResolvedValue(undefined);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Amber" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "long-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(mocks.register).toHaveBeenCalledWith({ displayName: "Amber", email: "", isArtist: false, artistType: null, password: "long-password" }));
    await waitFor(() => expect(window.location.hash).toBe("#share?dub=shared-two"));
  });

  it("keeps sign-in and registration flows working in the same full-screen shell", async () => {
    mocks.login.mockResolvedValue(undefined);
    mocks.register.mockResolvedValue(undefined);
    render(<App />);
    expect(screen.getByRole("main")).toHaveClass("app-login--auth");
    fireEvent.change(screen.getByLabelText("Email or username"), { target: { value: "amber" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(mocks.login).toHaveBeenCalledWith("amber", "password"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByRole("main")).toHaveClass("app-login--auth");
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Amber" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "amber@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "long-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(mocks.register).toHaveBeenCalledWith({ displayName: "Amber", email: "amber@example.test", isArtist: false, artistType: null, password: "long-password" }));
    expect(await screen.findByLabelText("Email or username")).toHaveValue("amber");
  });

  it("preserves shared-pack return through password-request navigation and email sign-in", async () => {
    window.history.replaceState(null, "", "#sign-in?pack=shared-pack");
    mocks.login.mockResolvedValue(undefined);
    const fetch = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetch);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "amber@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send email" }));
    expect(await screen.findByRole("status")).toHaveTextContent("If eligible");
    expect(fetch).toHaveBeenCalledWith("/api/forgot-password", expect.objectContaining({ method: "POST", cache: "no-store", body: JSON.stringify({ email: "amber@example.test" }) }));
    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    fireEvent.change(screen.getByLabelText("Email or username"), { target: { value: "amber@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(window.location.hash).toBe("#pack?id=shared-pack"));
  });

  it("resends verification while signed out without disclosing whether an account exists", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetch);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "member@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send email" }));
    expect(await screen.findByRole("status")).toHaveTextContent("If eligible");
    expect(fetch).toHaveBeenCalledWith("/api/account/verification", expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "member@example.test" }) }));
  });

  it.each([false, true])("captures verification links privately and waits for confirmation (signedIn=%s)", async (signedIn) => {
    mocks.signedIn = signedIn;
    window.history.replaceState(null, "", "/#/verify-email?token=abcdef1234");
    const fetch = vi.fn(async () => new Response(JSON.stringify({ status: "ok" })));
    vi.stubGlobal("fetch", fetch);
    render(<App />);
    expect(window.location.hash).toBe("#/verify-email");
    expect(fetch).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("abcdef1234");
    fireEvent.click(screen.getByRole("button", { name: "Verify email", exact: true }));
    expect(await screen.findByRole("status")).toHaveTextContent("Email verified");
    expect(fetch).toHaveBeenCalledWith("/api/account/verify", expect.objectContaining({ method: "POST", body: JSON.stringify({ token: "abcdef1234" }) }));
    expect(mocks.refreshAccount).toHaveBeenCalledTimes(signedIn ? 1 : 0);
  });

  it.each([false, true])("resets explicitly and clears the local session without auto-login (signedIn=%s)", async (signedIn) => {
    mocks.signedIn = signedIn;
    window.history.replaceState(null, "", "/#/reset-password?token=abcdef1234");
    const fetch = vi.fn(async () => new Response(JSON.stringify({ status: "ok" })));
    vi.stubGlobal("fetch", fetch);
    render(<App />);
    expect(window.location.hash).toBe("#/reset-password");
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "new-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset password", exact: true }));
    expect(await screen.findByRole("status")).toHaveTextContent("Password reset");
    expect(fetch).toHaveBeenCalledWith("/api/reset-password", expect.objectContaining({ method: "POST", body: JSON.stringify({ token: "abcdef1234", password: "new-password" }) }));
    expect(mocks.clearSession).toHaveBeenCalledOnce();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("uses a full-height borderless mobile surface and preserves the desktop card", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync(resolve("..", "..", "apps", "web", "src", "app", "App.css"), "utf8");
    document.head.append(style);
    try {
      const rules = Array.from(style.sheet?.cssRules ?? []);
      const desktop = rules.find((rule) => rule instanceof CSSStyleRule && rule.selectorText === ".app-login__card") as CSSStyleRule;
      const mobile = rules.find((rule) => rule instanceof CSSMediaRule && rule.conditionText === "(max-width: 760px)") as CSSMediaRule;
      const card = Array.from(mobile.cssRules).find((rule) => rule instanceof CSSStyleRule && rule.selectorText === ".app-login--auth .app-login__card") as CSSStyleRule;
      const shell = Array.from(mobile.cssRules).find((rule) => rule instanceof CSSStyleRule && rule.selectorText === ".app-login--auth") as CSSStyleRule;
      expect(desktop.style.getPropertyValue("max-width")).toBe("24rem");
      expect(desktop.style.getPropertyValue("border-radius")).toBe("1rem");
      expect(shell.style.getPropertyValue("min-height")).toBe("100dvh");
      expect(card.style.getPropertyValue("min-height")).toBe("100dvh");
      expect(card.style.getPropertyValue("border")).toBe("0");
      expect(card.style.getPropertyValue("border-radius")).toBe("0");
      expect(card.style.getPropertyValue("max-width")).toBe("none");
      expect(card.style.getPropertyValue("padding")).toContain("safe-area-inset-bottom");
    } finally {
      style.remove();
    }
  });
});
