import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../../../apps/web/src/app/App";
import type { Dub, DubPack } from "./types/domain";
import type { WindowWorkspace } from "./organisms/Window/workspace";

const mocks = vi.hoisted(() => ({ community: vi.fn(), request: vi.fn() }));
vi.mock("../../../apps/web/src/hooks/useCommunity", () => ({ useCommunity: mocks.community }));
vi.mock("../../../apps/web/src/hooks/useDubSearch", () => ({ useDubSearch: () => ({ results: [] }) }));
vi.mock("../../../apps/web/src/hooks/useMemberSearch", () => ({ useMemberSearch: () => ({ members: [], isSearching: false }) }));
vi.mock("../../../apps/web/src/services/packs", async (original) => ({
  ...await original<typeof import("../../../apps/web/src/services/packs")>(), packRequest: mocks.request,
}));

const dub: Dub = { id: "one", title: "Night Drive", artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
  uploadedAt: "2026-01-01", bpm: 174, genre: "Jungle", duration: "03:00", likes: 0, downloads: 0, artwork: "",
  message: "", audioUrl: "/audio/one", distribution: "worldwide" };
const pack: DubPack = { id: "pack", title: "Night Sessions", description: "", kind: "dub", status: "published",
  distribution: "worldwide", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
  items: [{ dub }], totalBytes: 0, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt };
const snapshot: WindowWorkspace = { version: 1, mode: "simple", playerTrackId: null, dockWidths: {}, activeWorkspaceId: "", viewedWorkspaceId: "",
  windows: [{ id: "pack:pack", title: null, frame: { placement: "floating", position: { x: 90, y: 80 }, size: { width: 600, height: 480 } },
    restoreFrame: null, minimized: false, group: null, order: 0, dockOrder: 0 }] };
function community() {
  return {
    loading: false, unreadCount: 0, unreadNotificationCount: 0, notifications: [], activeNotifications: [], uploadResults: [],
    saveWindowWorkspace: vi.fn().mockResolvedValue(undefined), notify: vi.fn(), markConversationRead: vi.fn(),
    togglePlayback: vi.fn(), toggleSinglePlayback: vi.fn(), playPack: vi.fn(), activatePackQueue: vi.fn(() => true),
    refreshCommunity: vi.fn().mockResolvedValue(undefined),
    state: {
      member: { id: "user", username: "amber", displayName: "Amber", genre: "Jungle" },
      account: { canUpload: true, isArtist: true, emailVerified: true },
      dubs: [dub], packs: [pack], artists: [], nowPlayingId: null as string | null, queuePackId: null as string | null,
      isPlaying: false, currentTime: 42, duration: 180, volume: 0.8, shuffle: false, repeat: false,
      sharedDubIds: new Set<string>(), likedDubIds: new Set<string>(), buddies: [], suggestedMembers: [], conversations: [],
      windowWorkspace: null as WindowWorkspace | null,
    },
  };
}
beforeEach(() => {
  const bounds = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
    return this.classList.contains("workspace-stage") || this.classList.contains("workspace-root")
      ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : bounds.call(this);
  });
  HTMLDialogElement.prototype.show = function () { this.open = true; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    clear: () => { data.clear(); },
  });
  mocks.request.mockResolvedValue({ pack, packs: [pack] });
});
afterEach(() => {
  cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});
function enableExplorer() {
  fireEvent.click(screen.getByRole("button", { name: "Account menu for Amber" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Explorer", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Enable Explorer", exact: true }));
}
function selectSimple() {
  fireEvent.click(screen.getByRole("button", { name: "Workspaces", exact: true }));
  fireEvent.click(screen.getByText("Explorer settings"));
  fireEvent.click(screen.getByRole("button", { name: "Simple mode (off)", exact: true }));
}
it("starts without workspace UI and presents an ordinary upload dialog", () => {
  mocks.community.mockReturnValue(community());
  render(<App />);
  expect(screen.queryByRole("navigation", { name: "Window manager" })).not.toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Workspace Explorer" })).not.toBeInTheDocument();
  expect(screen.queryByRole("complementary", { name: "Workspace and player" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "+ Upload", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
  const upload = screen.getByRole("dialog", { name: "Add Dub", exact: true });
  expect(upload).toHaveClass("modal");
  expect(upload).not.toHaveClass("floating-window");
  expect(screen.queryByRole("button", { name: /Minimize Upload/ })).not.toBeInTheDocument();
});
it.each(["dub", "stems-presets", "vocal"] as const)("opens a %s in a normal detail dialog without autoplay or membership changes", async (kind) => {
  const data = community();
  data.state.dubs = [{ ...dub, mediaKind: kind }];
  data.state.packs = [];
  mocks.community.mockReturnValue(data);
  window.history.replaceState(null, "", `/#${kind === "vocal" ? "vocals" : kind === "stems-presets" ? "stems-presets-vault" : "dubs"}`);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: `Open ${kind === "stems-presets" ? "sample" : kind}: ${dub.title}`, exact: true }));
  const detail = screen.getByRole("dialog", { name: `${kind === "dub" ? "Track" : kind === "stems-presets" ? "Stems/Presets" : "Vocal"}: ${dub.title}` });
  expect(detail).toHaveClass("modal");
  expect(data.togglePlayback).not.toHaveBeenCalled();
  expect(data.toggleSinglePlayback).not.toHaveBeenCalled();
  await waitFor(() => expect(data.saveWindowWorkspace).toHaveBeenLastCalledWith("user", expect.objectContaining({ mode: "simple", windows: [] })));
});
it("opens a pack with playback and owned editing without leaving the community app", () => {
  const data = community();
  mocks.community.mockReturnValue(data);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /Open pack/ }));
  const detail = screen.getByRole("dialog", { name: pack.title, exact: true });
  expect(detail).toHaveClass("modal");
  expect(within(detail).getByRole("button", { name: "Edit pack", exact: true })).toBeVisible();
  expect(within(detail).getByRole("button", { name: "Download Pack" })).toBeVisible();
  expect(window.location.hash).not.toContain("#pack");
  expect(data.playPack).not.toHaveBeenCalled();
});
it("opens owned drafts in the native editor even though drafts are absent from the community snapshot", async () => {
  const data = community();
  data.state.packs = [];
  mocks.community.mockReturnValue(data);
  const draft = { ...pack, status: "draft" };
  mocks.request.mockResolvedValue({ pack: draft, packs: [draft] });
  window.history.replaceState(null, "", "/#all-uploads");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: /^Open pack: .+$/ }));
  const editor = await screen.findByRole("textbox", { name: "Pack title" });
  expect(editor).toHaveValue(pack.title);
  expect(screen.getByRole("dialog", { name: "Edit Dub Pack", exact: true })).toHaveClass("modal");
  expect(data.notify).not.toHaveBeenCalledWith("This pack is no longer available.", "error");
  expect(screen.queryByRole("navigation", { name: "Window manager" })).not.toBeInTheDocument();
});
it("removes pack details and reports when a refreshed snapshot removes access", () => {
  const data = community();
  mocks.community.mockReturnValue(data);
  const app = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /Open pack/ }));
  expect(screen.getByRole("dialog", { name: pack.title, exact: true })).toBeVisible();
  mocks.community.mockReturnValue({ ...data, state: { ...data.state, packs: [] } });
  app.rerender(<App />);
  expect(screen.queryByRole("dialog", { name: pack.title, exact: true })).not.toBeInTheDocument();
  expect(data.notify).toHaveBeenCalledWith("This pack is no longer available.", "error");
});
it.each(["file", "pack"])("opens a Messenger %s attachment without creating a companion conversation window", (attachment) => {
  const data = community();
  const friend = { id: "friend", username: "ben", displayName: "Ben", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] };
  mocks.community.mockReturnValue({ ...data, chatConnectionStatus: "connected", state: { ...data.state, buddies: [friend],
    conversations: [{ buddyId: friend.id, messages: [{ id: "message", sender: "them", sentAt: dub.uploadedAt,
      ...(attachment === "pack" ? { packId: pack.id } : { dubId: dub.id }) }] }] } });
  window.history.replaceState(null, "", "/#messenger?buddy=friend");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: attachment === "pack" ? `Open pack: ${pack.title}` : `Open dub: ${dub.title}`, exact: true }));
  const detail = screen.getByRole("dialog", { name: attachment === "pack" ? pack.title : `Track: ${dub.title}`, exact: true });
  expect(detail).toHaveClass("modal");
  fireEvent.click(within(detail).getByRole("button", { name: "Close", exact: true }));
  expect(screen.getByRole("textbox", { name: "Message Ben" })).toBeVisible();
  expect(window.location.hash).toBe("#messenger?buddy=friend");
  expect(document.querySelector(".conversation-window")).not.toBeInTheDocument();
});
it("uses the profile page and its native pack detail rather than creating profile windows", () => {
  mocks.community.mockReturnValue(community());
  window.history.replaceState(null, "", "/#profile?user=amber");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /Open pack/ }));
  expect(screen.getByRole("dialog", { name: pack.title, exact: true })).toHaveClass("modal");
  expect(document.querySelector(".profile-window")).not.toBeInTheDocument();
  expect(window.location.hash).toBe("#profile?user=amber");
});
it("blocks switching during an upload and keeps its feedback inline", async () => {
  const data = community();
  mocks.community.mockReturnValue({ ...data, uploadProgress: { phase: "uploading", fileName: "release.wav", progress: 50 } });
  render(<App />);
  expect(screen.queryByRole("region", { name: "Upload activity" })).not.toBeInTheDocument();
  // The toast portals into the top modal dialog, which jsdom cannot present;
  // query it there. Its on-screen presentation is covered by the toast tests.
  expect(await screen.findByRole("progressbar", { name: "Uploading release.wav", hidden: true })).toHaveAttribute("aria-valuenow", "50");
  expect(screen.getByText("50%")).toBeInTheDocument();
  enableExplorer();
  expect(data.notify).toHaveBeenCalledWith("Finish the current save or upload before switching modes.", "info");
  expect(screen.getByRole("dialog", { name: "Choose how you work" })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "Uploads", exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Window manager" })).not.toBeInTheDocument();
});
it("offers Explorer as an optional tutorial without enabling or requiring window actions", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    version: 1, desktop: { dismissed: true, completed: [] }, mobile: { dismissed: true, completed: [] },
  }))));
  mocks.community.mockReturnValue(community());
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Account menu for Amber" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Help & tutorials" }));
  const start = await screen.findByRole("button", { name: "Start Optional: Explorer" });
  await waitFor(() => expect(start).not.toBeDisabled());
  fireEvent.click(start);
  expect(screen.getByRole("button", { name: "Finish lesson" })).not.toBeDisabled();
  expect(screen.queryByText("Minimize a window")).not.toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Workspace Explorer" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Explore Explorer" }));
  expect(screen.getByRole("dialog", { name: "Choose how you work" })).toHaveClass("modal");
  fireEvent.click(screen.getByRole("button", { name: "Stay in Simple mode" }));
  expect(screen.queryByRole("navigation", { name: "Window manager" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Finish lesson" }));
  expect(await screen.findByRole("dialog", { name: "Help & tutorials" })).toBeVisible();
  expect(fetch).not.toHaveBeenCalledWith("/api/onboarding", expect.objectContaining({ body: expect.stringContaining('"lessonId":"workspace"') }));
});
it("suspends and resumes Explorer without changing its layout or losing the application", async () => {
  const data = community();
  data.state.windowWorkspace = snapshot;
  mocks.community.mockReturnValue(data);
  render(<App />);
  expect(screen.queryByRole("dialog", { name: "Dub Pack: Night Sessions" })).not.toBeInTheDocument();
  const header = screen.getByRole("button", { name: "+ Upload", exact: true });
  enableExplorer();
  expect(screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" })).toBeVisible();
  const original = screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" });
  selectSimple();
  expect(screen.queryByRole("dialog", { name: "Dub Pack: Night Sessions" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "+ Upload", exact: true })).toBe(header);
  await waitFor(() => expect(data.saveWindowWorkspace).toHaveBeenLastCalledWith("user", expect.objectContaining({
    mode: "simple", windows: [expect.objectContaining({ id: "pack:pack", frame: snapshot.windows[0].frame })],
  })));
  enableExplorer();
  expect(screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" })).toBe(original);
});
it("keeps an editor and its mode on cancellation, then closes it on confirmed switching", () => {
  const data = community();
  data.state.windowWorkspace = snapshot;
  mocks.community.mockReturnValue(data);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<App />);
  enableExplorer();
  fireEvent.click(screen.getByRole("button", { name: "+ Upload", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
  fireEvent.change(screen.getByLabelText("Track title", { exact: true }), { target: { value: "Keep my edit" } });
  selectSimple();
  expect(confirm).toHaveBeenCalled();
  expect(screen.getByLabelText("Track title", { exact: true })).toHaveValue("Keep my edit");
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Simple mode (off)", exact: true }));
  expect(screen.queryByRole("dialog", { name: "Upload", exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Window manager" })).not.toBeInTheDocument();
});
it.each(["editing", "sharing"])("confirms discarding inline pack %s before suspending Explorer", async (action) => {
  const data = community();
  data.state.windowWorkspace = snapshot;
  mocks.community.mockReturnValue(data);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<App />);
  enableExplorer();
  const detail = within(screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" }));
  fireEvent.click(detail.getByRole("button", { name: action === "editing" ? "Edit pack" : "Share pack", exact: true }));
  const field = await detail.findByRole(action === "editing" ? "textbox" : "searchbox", { name: action === "editing" ? "Pack title" : "Search friends" });
  fireEvent.change(field, { target: { value: "Keep my changes" } });
  selectSimple();
  expect(confirm).toHaveBeenCalled();
  expect(field).toHaveValue("Keep my changes");
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Simple mode (off)", exact: true }));
  expect(screen.queryByRole("navigation", { name: "Window manager" })).not.toBeInTheDocument();
  enableExplorer();
  expect(screen.queryByRole(action === "editing" ? "textbox" : "searchbox", { name: action === "editing" ? "Pack title" : "Search friends" })).not.toBeInTheDocument();
});
it.each([390, 1440])("keeps the player and expandable playlist outside the window system at %ipx", (width) => {
  vi.stubGlobal("innerWidth", width);
  const data = community();
  data.state.nowPlayingId = dub.id; data.state.queuePackId = pack.id;
  mocks.community.mockReturnValue(data);
  const placement = JSON.stringify({ minimized: { other: true }, placement: {}, position: "left-edge", opacity: 60 });
  localStorage.setItem("cre8:player-layout", placement);
  render(<App />);
  const player = within(screen.getByRole("contentinfo", { name: "Media and navigation" })).getByRole("region", { name: `Audio player: ${dub.title}` });
  expect(screen.queryByRole("button", { name: /Move audio player|Choose player position/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("complementary", { name: "Workspace and player" })).not.toBeInTheDocument();
  const playlist = within(player).getByRole("region", { name: "Current pack playlist" });
  fireEvent.click(within(playlist).getByRole("button", { name: /Dub Pack.*Night Sessions/ }));
  expect(within(playlist).getByRole("list")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Fullscreen audio player" }));
  expect(screen.getByRole("dialog", { name: "Now playing" })).toHaveClass("modal");
  fireEvent.click(screen.getByRole("button", { name: "Return player to footer" }));
  expect(screen.queryByRole("dialog", { name: "Now playing" })).not.toBeInTheDocument();
  expect(localStorage.getItem("cre8:player-layout")).toBe(placement);
});

