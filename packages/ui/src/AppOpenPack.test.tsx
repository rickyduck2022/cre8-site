import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { AccountDetails, Dub, DubPack, GroupConversation } from "./types/domain";
import type { WindowWorkspace } from "./organisms/Window/Window";
import type { DubUploadFormValues } from "./molecules/DubUploadForm/DubUploadForm";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { App } from "../../../apps/web/src/app/App";
import { useAudioPlayback } from "../../../apps/web/src/hooks/useAudioPlayback";

const mocks = vi.hoisted(() => ({ community: vi.fn(), request: vi.fn() }));

vi.mock("../../../apps/web/src/hooks/useCommunity", () => ({ useCommunity: mocks.community }));
vi.mock("../../../apps/web/src/hooks/useDubSearch", () => ({ useDubSearch: () => ({ results: [] }) }));
vi.mock("../../../apps/web/src/hooks/useMemberSearch", () => ({ useMemberSearch: () => ({ members: [], isSearching: false }) }));
vi.mock("../../../apps/web/src/services/packs", async (original) => ({
  ...await original<typeof import("../../../apps/web/src/services/packs")>(),
  packRequest: mocks.request,
}));

const dub: Dub = {
  id: "one", title: "Night Drive", artist: "Amber", uploader: "amber",
  uploaderDisplayName: "Amber", uploadedAt: "2026-01-01", bpm: 174,
  genre: "Jungle", duration: "03:00", likes: 0, downloads: 0,
  artwork: "whitelabel", message: "", audioUrl: "/audio/one", distribution: "worldwide",
};

const pack: DubPack = { id: "pack", title: "Night Sessions", description: "", kind: "dub", status: "published",
  distribution: "worldwide", aListPublic: false, licence: "Original works", ownerUsername: "amber", ownerDisplayName: "Amber",
  items: [{ dub }, { dub: { ...dub, id: "two", title: "Closing" } }], totalBytes: 0, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt };

beforeAll(() => {
  HTMLDialogElement.prototype.show = function () { this.open = true; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

beforeEach(() => {
  mocks.request.mockResolvedValue({ packs: [] });
  const bounds = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
    return this.classList.contains("workspace-stage") || this.classList.contains("workspace-root")
      ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : bounds.call(this);
  });
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    clear: () => { data.clear(); },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

function community(nowPlayingId: string | null, queuePackId?: string) {
  const account: AccountDetails = { email: "amber@example.test", pendingEmail: null, emailVerified: true, isArtist: true, artistType: "producer", canUpload: true, canOptOut: false };
  return {
    loading: false,
    unreadCount: 0,
    notifications: [],
    activeNotifications: [],
    playPack: vi.fn(),
    refreshCommunity: vi.fn().mockResolvedValue(undefined),
    togglePlayback: vi.fn(),
    activatePackQueue: vi.fn(() => true),
    downloadDub: vi.fn(),
    state: {
      member: { id: "user", username: "amber", displayName: "Amber", genre: "Jungle" },
      account,
      dubs: [dub], packs: [pack], nowPlayingId, queuePackId, isPlaying: false, currentTime: 42, duration: 180,
      sharedDubIds: new Set(), likedDubIds: new Set(), buddies: [], suggestedMembers: [], conversations: [],
      artists: [],
      windowWorkspace: { version: 1, mode: "explorer", windows: [], dockWidths: {}, playerTrackId: null } as WindowWorkspace,
    },
  };
}

it.each([
  [false, "header"],
  [false, "file"],
  [false, "pack"],
] as const)("redirects blocked music creation to private Account settings (artist=%s, entry=%s)", async (isArtist, entry) => {
  const data = community(null);
  data.state.account = { email: "amber@example.test", pendingEmail: null, emailVerified: false, isArtist, artistType: null, canUpload: false, canOptOut: true };
  const notify = vi.fn();
  const refreshAccount = vi.fn(async () => data.state.account);
  mocks.community.mockReturnValue({ ...data, notify, refreshAccount, updateAccount: vi.fn() });
  window.history.replaceState(null, "", entry === "header" ? "/#dubs" : "/#my-dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: entry === "header" ? "+ Upload" : entry === "file" ? "Add Dub" : "Add Pack", exact: true }));
  expect(screen.getByRole("dialog", { name: "Account settings" })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "Upload", exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Add Dub", exact: true })).not.toBeInTheDocument();
  expect(screen.getByText(/Become an artist to upload/)).toBeVisible();
  expect(refreshAccount).toHaveBeenCalledOnce();
  expect(notify).toHaveBeenCalledWith(expect.stringMatching(/Account settings/), "info");
});

it.each([null, "amber@example.test"])("allows opted-in artist uploads without email verification (email=%s)", (email) => {
  const data = community(null);
  data.state.account = { ...data.state.account, email, emailVerified: false };
  mocks.community.mockReturnValue(data);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "+ Upload", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
  expect(screen.getByRole("dialog", { name: "Add Dub", exact: true })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "Account settings" })).not.toBeInTheDocument();
});

it("redirects blocked Messenger uploads to Account settings without opening an upload form", () => {
  const data = community(null);
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] };
  mocks.community.mockReturnValue({ ...data, notify: vi.fn(), refreshAccount: vi.fn(async () => data.state.account), state: {
    ...data.state, account: { ...data.state.account, isArtist: false, canUpload: false }, buddies: [buddy],
    conversations: [{ buddyId: "friend", messages: [] }],
  } });
  window.history.replaceState(null, "", "/#messenger?buddy=friend");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Share media" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Dubs" }));
  fireEvent.click(screen.getByRole("button", { name: "Upload New", exact: true }));
  expect(screen.getByRole("dialog", { name: "Account settings" })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "Add Dub", exact: true })).not.toBeInTheDocument();
});

it.each([
  ["dub", "friend"], ["vocal", "friend"], ["dub", "group:studio"], ["vocal", "group:studio"],
] as const)("uploads a private %s to %s and retries that captured conversation without uploading again", async (kind, recipient) => {
  const privateDub = { ...dub, mediaKind: kind, distribution: "private" as const };
  const add = vi.fn(async (_values: DubUploadFormValues) => privateDub);
  const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "", role: "", bio: "", groups: [] };
  const group: GroupConversation = { id: "studio", name: "Studio", creatorId: "user", archived: false, unread: 0, invitations: [],
    members: [{ userId: "user", username: "amber", displayName: "Amber" }], messages: [] };
  const data = community(null);
  mocks.community.mockReturnValue({ ...data, addDub: add, sendMessage: send, markConversationRead: vi.fn(), notify: vi.fn(), state: {
    ...data.state, buddies: [buddy], groupConversations: [group], conversations: [{ buddyId: buddy.id, messages: [] }],
  } });
  const file = new File(["audio"], "release.wav", { type: "audio/wav" });
  vi.stubGlobal("FormData", class {
    get(name: string) { return ({ title: dub.title, artistId: "artist", audioFile: file } as Record<string, unknown>)[name] ?? ""; }
  });
  window.history.replaceState(null, "", recipient.startsWith("group:") ? "/#messenger?group=studio" : "/#messenger?buddy=friend");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Share media" }));
  fireEvent.click(screen.getByRole("menuitem", { name: kind === "vocal" ? "Vocals" : "Dubs" }));
  fireEvent.click(screen.getByRole("button", { name: "Upload New" }));
  const upload = screen.getByRole("dialog", { name: kind === "vocal" ? "Send Vocal" : "Send Dub", exact: true });
  expect(within(upload).getByText(/will be sent automatically to/)).toHaveTextContent(recipient.startsWith("group:") ? "Studio" : "Ben");
  expect(within(upload).queryByRole("combobox", { name: "Distribution" })).not.toBeInTheDocument();
  fireEvent.submit(within(upload).getByLabelText("Track title").closest("form")!);
  const result = await screen.findByRole("region", { name: `Delivery for ${dub.title}` });
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ distribution: "private", mediaKind: kind, buddyIds: [] }));
  expect(add.mock.lastCall?.[0].privateDelivery).toBeUndefined();
  fireEvent.click(await within(result).findByRole("button", { name: "Retry delivery" }));
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[0][0]).toBe(recipient);
  expect(send.mock.calls[0][2]).toBe(dub.id);
  expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
  expect(add).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("region", { name: `Delivery for ${dub.title}` })).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "+ Upload", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
  const normal = screen.getByRole("dialog", { name: "Add Dub", exact: true });
  expect(within(normal).getByRole("combobox", { name: "Distribution" })).toHaveValue("worldwide");
});

it.each([["dub", "friend"], ["vocal", "group:studio"]] as const)("publishes a private %s pack and automatically sends it to %s", async (kind, recipient) => {
  const file = { ...dub, mediaKind: kind, distribution: "private" as const };
  const draft = { ...pack, kind, status: "draft" as const, distribution: "private" as const, items: [] };
  const withFiles = { ...draft, items: [{ dub: file }] };
  mocks.request.mockImplementation(async (path: string, method: string) => method === "GET" ? { packs: [] }
    : { pack: path.endsWith("/publish") ? { ...withFiles, status: "published" } : method === "PATCH" ? withFiles : draft });
  const data = community(null), send = vi.fn(async () => true);
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "", role: "", bio: "", groups: [] };
  const group: GroupConversation = { id: "studio", name: "Studio", creatorId: "user", archived: false, unread: 0, invitations: [],
    members: [{ userId: "user", username: "amber", displayName: "Amber" }], messages: [] };
  mocks.community.mockReturnValue({ ...data, sendMessage: send, markConversationRead: vi.fn(), notify: vi.fn(), state: {
    ...data.state, dubs: [file], buddies: [buddy], groupConversations: [group], conversations: [{ buddyId: buddy.id, messages: [] }],
  } });
  window.history.replaceState(null, "", recipient.startsWith("group:") ? "/#messenger?group=studio" : "/#messenger?buddy=friend");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Share media" }));
  fireEvent.click(screen.getByRole("menuitem", { name: kind === "dub" ? "Dubs" : "Vocals" }));
  fireEvent.click(screen.getByRole("tab", { name: "Packs", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Upload New" }));
  const title = kind === "vocal" ? "Send Vocal Pack" : "Send Dub Pack";
  const upload = screen.getByRole("dialog", { name: title, exact: true });
  expect(await within(upload).findByLabelText("Pack type")).toBeDisabled();
  expect(mocks.request).toHaveBeenCalledWith("/api/packs", "POST", expect.objectContaining({ kind, distribution: "private" }));
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(within(upload).getByText("Choose existing uploads"));
  fireEvent.click(within(upload).getByRole("checkbox", { name: /Night Drive/ }));
  expect(within(upload).getByRole("heading", { name: "Release details" })).toBeVisible();
  fireEvent.click(within(upload).getByRole("button", { name: "Publish and send" }));
  await waitFor(() => expect(send).toHaveBeenCalledOnce());
  expect(send).toHaveBeenCalledWith(recipient, expect.any(String), undefined, pack.id, true, expect.any(String));
  expect(screen.queryByRole("dialog", { name: title, exact: true })).not.toBeInTheDocument();
});

it.each(["dub", "stems-presets", "vocal"] as const)("opens a standalone %s card in a reusable workspace window without autoplay", async (kind) => {
  const data = community(null);
  const track = { ...dub, mediaKind: kind };
  const save = vi.fn().mockResolvedValue(undefined);
  mocks.community.mockReturnValue({ ...data, saveWindowWorkspace: save, state: {
    ...data.state, dubs: [track], packs: [],
  } });
  window.history.replaceState(null, "", kind === "vocal" ? "/#vocals" : kind === "stems-presets" ? "/#samples" : "/#dubs");
  render(<App />);
  const open = screen.getByRole("button", { name: `Open ${kind}: ${dub.title}`, exact: true });
  fireEvent.click(open);
  const title = `${kind === "vocal" ? "Vocal" : kind === "stems-presets" ? "Stems/Presets" : "Track"}: ${dub.title}`;
  const dialog = screen.getByRole("dialog", { name: title, exact: true });
  expect(dialog).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: `Minimize ${title}`, exact: true }));
  fireEvent.click(open);
  expect(screen.getAllByRole("dialog", { name: title, exact: true })).toHaveLength(1);
  expect(screen.getByRole("dialog", { name: title, exact: true })).toBe(dialog);
  fireEvent.click(within(dialog).getByRole("button", { name: `Minimize ${title}`, exact: true }));
  const manager = screen.getByRole("navigation", { name: "Window manager", exact: true });
  fireEvent.click(within(manager).getByRole("button", { name: `Window options for ${title}`, exact: true }));
  fireEvent.click(screen.getByRole("button", { name: `Close ${title}`, exact: true }));
  expect(screen.queryByRole("dialog", { name: title, exact: true })).not.toBeInTheDocument();
  fireEvent.click(open);
  expect(screen.getByRole("dialog", { name: title, exact: true })).toBeVisible();
  expect(data.togglePlayback).not.toHaveBeenCalled();
  expect(data.playPack).not.toHaveBeenCalled();
  await waitFor(() => expect(save).toHaveBeenLastCalledWith("user", expect.objectContaining({
    windows: [expect.objectContaining({ id: `track:${dub.id}` })], activeWorkspaceId: "",
  })));
});

it.each(["profile", "conversation"])("links a %s-first profile, chat and shared pack without duplicating windows", (first) => {
  const data = community(null);
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] };
  mocks.community.mockReturnValue({ ...data, chatConnectionStatus: "connected", state: { ...data.state, buddies: [buddy],
    conversations: [{ buddyId: "friend", messages: [{ id: "shared", sender: "them", text: "Shared", packId: pack.id, sentAt: "2026-11-11T12:00:00Z" }] }] } });
  window.history.replaceState(null, "", "/#messenger?buddy=friend");
  const app = render(<App />);
  if (first === "conversation") fireEvent.click(within(app.container).getByRole("button", { name: "Open conversation with Ben in a window" }));
  const source = first === "conversation" ? screen.getByRole("dialog", { name: "Chat: Ben" }) : app.container;
  fireEvent.click(within(source).getAllByRole("button", { name: "View Ben's profile" })[0]);
  const profile = screen.getByRole("dialog", { name: "Profile: Ben" });
  expect(window.location.hash).toBe("#messenger?buddy=friend");
  fireEvent.click(within(profile).getByRole("button", { name: "Message", exact: true }));
  const conversation = screen.getByRole("dialog", { name: "Chat: Ben" });
  expect(within(conversation).getByRole("tab", { name: "Profile: Ben" })).toBeVisible();
  fireEvent.click(within(conversation).getAllByRole("button", { name: "View Ben's profile" })[0]);
  expect(document.querySelectorAll(".profile-window")).toHaveLength(1);
  fireEvent.click(within(profile).getByRole("tab", { name: "Chat: Ben" }));
  fireEvent.click(within(conversation).getByRole("button", { name: /^Open pack: .+$/ }));
  const media = screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" });
  expect(within(media).getAllByRole("tab")).toHaveLength(3);
  expect(within(media).getByRole("tab", { name: "Profile: Ben" })).toBeVisible();
  expect(document.querySelectorAll(".conversation-window")).toHaveLength(1);
});

it("keeps profiles for different users out of each other's automatic groups", () => {
  const data = community(null);
  const people = ["Ben", "Chris"].map((displayName) => ({ id: displayName, username: displayName.toLowerCase(), displayName,
    presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] }));
  mocks.community.mockReturnValue({ ...data, state: { ...data.state, buddies: people } });
  window.history.replaceState(null, "", "/#buddies");
  const app = render(<App />);
  for (const name of ["Ben", "Chris"]) fireEvent.click(within(app.container).getByRole("button", { name: `View ${name}'s profile` }));
  const profile = screen.getByRole("dialog", { name: "Profile: Chris" });
  expect(within(profile).queryByRole("tab", { name: "Profile: Ben" })).not.toBeInTheDocument();
  expect(document.querySelectorAll(".profile-window")).toHaveLength(2);
});

it("restores a saved profile in its named conversation group", () => {
  const data = community(null);
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] };
  const frame = { placement: "floating" as const, position: "initial" as const, size: null };
  const workspace: WindowWorkspace = { version: 1, mode: "explorer", playerTrackId: null, dockWidths: {}, windows:
    ["conversation:friend", "profile:ben"].map((id, order) => ({
      id, title: null, group: "user:ben", groupTitle: "Ben's studio", order, dockOrder: order, minimized: true, frame, restoreFrame: null,
    })) };
  mocks.community.mockReturnValue({ ...data, state: { ...data.state, buddies: [buddy], windowWorkspace: workspace } });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Load previous workspace: Draft Workspace" }));
  const profile = screen.getByRole("dialog", { name: "Profile: Ben" });
  expect(within(profile).getByRole("heading", { name: "Ben", exact: true })).toBeVisible();
  expect(within(profile).getByRole("tab", { name: "Chat: Ben" })).toBeVisible();
});

it.each([
  ["explorer", "dubs", "dub"], ["simple", "dubs", "dub"],
  ["explorer", "shared-vocals", "vocal"], ["simple", "vocals", "vocal"],
  ["explorer", "my-stems-presets-vault", "stems-presets"], ["simple", "stems-presets", "stems-presets"],
] as const)("lets the global header picker choose an upload in %s mode on %s (%s)", (mode, section, kind) => {
  const data = community(null);
  mocks.community.mockReturnValue({ ...data, state: { ...data.state,
    library: [], windowWorkspace: { ...data.state.windowWorkspace, mode } } });
  window.history.replaceState(null, "", `/#${section}`);
  render(<App />);
  const action = screen.getByRole("button", { name: "+ Upload", exact: true });
  expect(action).toHaveAttribute("data-action-domain", "general");
  expect(action).toHaveClass("button--primary");
  fireEvent.click(action);
  fireEvent.click(screen.getByRole("button", { name: kind === "stems-presets" ? "Stems/Presets" : kind === "vocal" ? "Vocals" : "Dubs", exact: true }));
  if (kind === "stems-presets") {
    const bundle = screen.getByRole("dialog", { name: "Add Stems/Presets", exact: true });
    expect(within(bundle).getByLabelText("Audio stems and preset ZIPs")).toHaveAttribute("multiple");
    expect(within(bundle).getByRole("radio", { name: /Keep private/ })).toBeChecked();
    expect(screen.queryByRole("dialog", { name: "Upload", exact: true })).not.toBeInTheDocument();
  } else {
    const upload = screen.getByRole("dialog", { name: kind === "vocal" ? "Add Vocal" : "Add Dub", exact: true });
    expect(within(upload).queryByRole("combobox", { name: "Media type", exact: true })).not.toBeInTheDocument();
    expect(within(upload).queryByRole("combobox", { name: "Release format", exact: true })).not.toBeInTheDocument();
    expect(within(upload).getByRole("button", { name: kind === "vocal" ? "Add Vocal" : "Add Dub", exact: true }))
      .toHaveAttribute("data-action-domain", "general");
  }
  expect(mocks.request.mock.calls.some(([, method]) => method === "POST")).toBe(false);
});

it("updates the pack heading when the draft type changes", async () => {
  mocks.community.mockReturnValue(community(null));
  mocks.request.mockImplementation(async (_path: string, method: string) => method === "POST"
    ? { pack: { ...pack, kind: "vocal", status: "draft", items: [], title: "Untitled pack" } } : { packs: [] });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "+ Upload" }));
  fireEvent.click(screen.getByRole("button", { name: "Vocal Pack", exact: true }));
  const editor = await screen.findByRole("dialog", { name: "Add Vocal Pack" });
  const type = await within(editor).findByLabelText("Pack type");
  expect(type).toHaveValue("vocal");
  fireEvent.change(type, { target: { value: "dub" } });
  expect(editor).toHaveAccessibleName("Add Dub Pack");
});

it("lets the global Upload action choose media and release format with guarded type changes", async () => {
  mocks.community.mockReturnValue(community(null));
  mocks.request.mockImplementation(async (_path: string, method: string, body?: { kind?: string }) => method === "POST"
    ? { pack: { ...pack, kind: body?.kind ?? "dub", status: "draft", items: [], title: "Untitled pack" } } : { packs: [] });
  window.history.replaceState(null, "", "/#messenger");
  render(<App />);
  const action = screen.getByRole("button", { name: "+ Upload", exact: true });
  expect(action).toHaveAttribute("data-action-domain", "general");
  fireEvent.click(action);
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
  expect(screen.getByRole("dialog", { name: "Add Dub" })).toBeVisible();
  fireEvent.click(action);
  fireEvent.click(screen.getByRole("button", { name: "Vocals", exact: true }));
  const upload = screen.getByRole("dialog", { name: "Add Vocal" });
  expect(within(upload).getByRole("button", { name: "Add Vocal", exact: true })).toBeVisible();
  fireEvent.change(within(upload).getByLabelText("Track title"), { target: { value: "Keep vocal details" } });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(action);
  fireEvent.click(screen.getByRole("button", { name: "Vocal Pack", exact: true }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(upload).toHaveAccessibleName("Add Vocal");
  expect(within(upload).getByLabelText("Track title")).toHaveValue("Keep vocal details");
  confirm.mockReturnValue(true);
  fireEvent.click(action);
  fireEvent.click(screen.getByRole("button", { name: "Stems/Presets", exact: true }));
  const bundle = await screen.findByRole("dialog", { name: "Add Stems/Presets" });
  expect(within(bundle).getByLabelText("Audio stems and preset ZIPs")).toHaveAttribute("multiple");
  expect(within(bundle).getByRole("radio", { name: /Keep private/ })).toBeChecked();
  expect(within(bundle).getByText("Private only.")).toBeVisible();
  expect(within(bundle).queryByLabelText("Pack type")).not.toBeInTheDocument();
  expect(mocks.request.mock.calls.some(([, method]) => method === "POST")).toBe(false);
});

it.each([
  ["explorer", "group"], ["explorer", "individual"], ["explorer", "none"],
  ["simple", "group"], ["simple", "individual"], ["simple", "none"],
] as const)("keeps %s private upload %s delivery on the release result and retries without uploading again", async (appMode, mode) => {
  const friends = ["ben", "clara"].map((username) => ({ id: username, userId: `user-${username}`, username, displayName: username,
    presence: "online" as const, genre: "", role: "", bio: "", groups: [] }));
  const privateDub = { ...dub, distribution: "private" as const };
  const add = vi.fn(async () => privateDub);
  const send = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValue(true);
  const create = vi.fn().mockResolvedValueOnce(null).mockResolvedValue("created-group");
  const data = { ...community(null), addDub: add, sendMessage: send, createGroupConversation: create, notify: vi.fn(),
    state: { ...community(null).state, buddies: friends, groupConversations: [] as GroupConversation[],
      windowWorkspace: { ...community(null).state.windowWorkspace, mode: appMode } } };
  mocks.community.mockReturnValue(data);
  const file = new File(["audio"], "release.wav", { type: "audio/wav" });
  vi.stubGlobal("FormData", class {
    get(name: string) { return ({ title: dub.title, artistId: "artist", audioFile: file } as Record<string, unknown>)[name] ?? ""; }
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "+ Upload", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
  const upload = screen.getByRole("dialog", { name: "Add Dub", exact: true });
  fireEvent.change(within(upload).getByLabelText("Track title"), { target: { value: dub.title } });
  fireEvent.change(within(upload).getByRole("combobox", { name: "Distribution" }), { target: { value: "private" } });
  if (mode !== "none") {
    fireEvent.click(within(upload).getByRole("radio", { name: mode === "group" ? /Create group conversation/ : /Send individually/ }));
    fireEvent.click(within(upload).getByRole("checkbox", { name: "ben @ben" }));
    fireEvent.click(within(upload).getByRole("checkbox", { name: "clara @clara" }));
  }
  fireEvent.submit(within(upload).getByLabelText("Track title").closest("form")!);
  await waitFor(() => expect(add).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add Dub", exact: true })).not.toBeInTheDocument());
  expect(window.location.hash).toBe("#my-dubs");
  if (mode === "none") {
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    return;
  }
  const result = await screen.findByRole("region", { name: `Delivery for ${dub.title}` });
  fireEvent.click(await within(result).findByRole("button", { name: "Retry delivery" }));
  expect(await within(result).findByRole("button", { name: mode === "group" ? "Open conversation" : "Open Messenger" })).toBeVisible();
  expect(add).toHaveBeenCalledOnce();
  if (mode === "group") {
    expect(send).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0]).toEqual(create.mock.calls[1]);
    expect(create.mock.calls[0][2]).toEqual({ requestId: expect.any(String), initialShare: { dubId: dub.id, confirmAccess: true } });
  } else {
    expect(create).not.toHaveBeenCalled();
    expect(send.mock.calls.map(([id]) => id)).toEqual(["ben", "clara", "clara"]);
    expect(send.mock.calls[1]).toEqual(send.mock.calls[2]);
  }
});

it.each(["dub", "stems-presets", "vocal"] as const)("offers only Add media and Add Pack on the owned %s page", async (kind) => {
  const data = community(null);
  mocks.community.mockReturnValue(data);
  mocks.request.mockImplementation(async (_path: string, method: string) => method === "POST"
    ? { pack: { ...pack, kind, status: "draft", items: [], title: "Untitled pack" } } : { packs: [] });
  window.history.replaceState(null, "", kind === "stems-presets" ? "/#my-stems-presets" : kind === "vocal" ? "/#my-vocals" : "/#my-dubs");
  render(<App />);
  const noun = kind === "vocal" ? "Vocal" : kind === "stems-presets" ? "Stems/Presets" : "Dub";
  const actions = screen.getByRole("group", { name: `My Uploaded ${kind === "stems-presets" ? noun : `${noun}s`} actions` });
  const action = kind === "stems-presets" ? "Add Stems/Presets" : `Add ${noun}`;
  expect(within(actions).getAllByRole("button").map((button) => button.textContent)).toEqual([action, "Add Pack"]);
  fireEvent.click(within(actions).getByRole("button", { name: action, exact: true }));
  if (kind === "stems-presets") {
    expect(await screen.findByRole("dialog", { name: "Add Stems/Presets" })).toBeVisible();
    return;
  }
  if (kind !== "stems-presets") {
    const upload = screen.getByRole("dialog", { name: `Add ${noun}`, exact: true });
    expect(within(upload).queryByRole("group", { name: "Upload type" })).not.toBeInTheDocument();
    expect(within(upload).queryByRole("combobox", { name: "Media type" })).not.toBeInTheDocument();
    fireEvent.click(within(upload).getByRole("button", { name: "Cancel", exact: true }));
    fireEvent.click(within(actions).getByRole("button", { name: "Add Pack", exact: true }));
  }
  const upload = screen.getByRole("dialog", { name: `Add ${noun} Pack`, exact: true });
  expect(await within(upload).findByLabelText("Pack type")).toHaveValue(kind);
  expect(within(upload).queryByRole("group", { name: "Upload type" })).not.toBeInTheDocument();
  expect(mocks.request.mock.calls.filter(([, method]) => method === "POST")).toHaveLength(1);
  fireEvent.change(within(upload).getByLabelText("Pack title"), { target: { value: "Keep pack draft" } });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(within(upload).getByRole("button", { name: "Cancel" }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(upload).toBeVisible();
});

it("locks pack close until pack creation finishes without offering type-switch tabs", async () => {
  mocks.community.mockReturnValue(community(null));
  let finish: ((result: { pack: DubPack }) => void) | undefined;
  mocks.request.mockImplementation((_path: string, method: string) => method === "POST"
    ? new Promise<{ pack: DubPack }>((resolve) => { finish = resolve; }) : Promise.resolve({ packs: [] }));
  window.history.replaceState(null, "", "/#my-dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Add Pack", exact: true }));
  const upload = screen.getByRole("dialog", { name: "Add Dub Pack", exact: true });
  expect(within(upload).queryByRole("group", { name: "Upload type" })).not.toBeInTheDocument();
  expect(within(upload).queryByRole("button", { name: "Leave pack editor" })).not.toBeInTheDocument();
  fireEvent.keyDown(upload, { key: "Escape" });
  expect(upload).toBeVisible();
  await act(async () => { finish?.({ pack: { ...pack, status: "draft" } }); });
  expect(await within(upload).findByLabelText("Pack title")).toHaveValue(pack.title);
  expect(within(upload).queryByRole("button", { name: "Leave pack editor" })).not.toBeInTheDocument();
  const cancel = within(upload).getByRole("button", { name: "Cancel" });
  expect(cancel).toBeEnabled();
  fireEvent.click(cancel);
  expect(upload).not.toBeInTheDocument();
});

it.each(["dub", "stems-presets", "vocal"] as const)("groups a received %s pack with its conversation and reuses the group", (kind) => {
  const data = community(null);
  const sharedPack = { ...pack, kind };
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] };
  mocks.community.mockReturnValue({ ...data, chatConnectionStatus: "connected", state: { ...data.state, packs: [sharedPack], buddies: [buddy],
    conversations: [{ buddyId: "friend", messages: [{ id: "shared", sender: "them", text: "Shared", packId: pack.id, sentAt: "2026-11-11T12:00:00Z" }] }] } });
  window.history.replaceState(null, "", "/#messenger?buddy=friend");
  const app = render(<App />);
  fireEvent.click(within(app.container).getByRole("button", { name: kind === "stems-presets" ? /^Open bundle: .+$/ : /^Open pack: .+$/ }));
  const packWindow = screen.getByRole("dialog", { name: `${kind === "vocal" ? "Vocal" : kind === "stems-presets" ? "Stems/Presets" : "Dub"} Pack: Night Sessions` });
  expect(within(packWindow).getByRole("tab", { name: "Chat: Ben" })).toBeVisible();
  expect(within(packWindow).getAllByRole("tab")).toHaveLength(2);
  fireEvent.click(within(app.container).getByRole("button", { name: kind === "stems-presets" ? /^Open bundle: .+$/ : /^Open pack: .+$/ }));
  expect(document.querySelectorAll(".pack-window")).toHaveLength(1);
  expect(document.querySelectorAll(".conversation-window")).toHaveLength(1);
  const reopened = screen.getByRole("dialog", { name: `${kind === "vocal" ? "Vocal" : kind === "stems-presets" ? "Stems/Presets" : "Dub"} Pack: Night Sessions` });
  expect(within(reopened).getAllByRole("tab")).toHaveLength(2);
});

it("adds shared tracks to the existing conversation tab group", () => {
  const data = community(null);
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] };
  mocks.community.mockReturnValue({ ...data, chatConnectionStatus: "connected", state: { ...data.state, buddies: [buddy],
    conversations: [{ buddyId: "friend", messages: [{ id: "shared", sender: "them", text: "Shared", dubId: dub.id, sentAt: "2026-11-11T12:00:00Z" }] }] } });
  window.history.replaceState(null, "", "/#messenger?buddy=friend");
  const app = render(<App />);
  fireEvent.click(within(app.container).getByRole("button", { name: "Open conversation with Ben in a window" }));
  fireEvent.click(within(screen.getByRole("main")).getByRole("button", { name: `Open dub: ${dub.title}`, exact: true }));
  const track = screen.getByRole("dialog", { name: "Track: Night Drive" });
  expect(within(track).getByRole("tab", { name: "Chat: Ben" })).toBeVisible();
  expect(within(track).getByRole("region", { name: "Audio player: Night Drive" })).toBeVisible();
  expect(document.querySelectorAll(".conversation-window")).toHaveLength(1);
});

it("restores a group conversation window and removes it when membership disappears", () => {
  const data = community(null);
  const group = { id: "studio", name: "Studio group", creatorId: "user", archived: false, unread: 0, invitations: [],
    members: [{ userId: "user", username: "you", displayName: "You" }], messages: [], hasMoreMessages: false };
  const initial: WindowWorkspace = { version: 1, mode: "explorer", playerTrackId: null, dockWidths: {}, windows: [{
    id: "conversation:group:studio", title: null, frame: { placement: "floating", position: "initial", size: null },
    restoreFrame: null, minimized: false, group: null, order: 0, dockOrder: 0,
  }] };
  const save = vi.fn().mockResolvedValue(undefined);
  mocks.community.mockReturnValue({ ...data, saveWindowWorkspace: save, state: { ...data.state, windowWorkspace: initial, groupConversations: [group] } });
  window.history.replaceState(null, "", "/#messenger?group=studio");
  const app = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Load previous workspace: Draft Workspace" }));
  const groupWindow = screen.getByRole("dialog", { name: "Group: Studio group" });
  expect(within(groupWindow).getByRole("textbox", { name: "Message Studio group" })).toBeVisible();
  mocks.community.mockReturnValue({ ...data, saveWindowWorkspace: save, state: { ...data.state, windowWorkspace: initial, groupConversations: [] } });
  app.rerender(<App />);
  expect(screen.queryByRole("dialog", { name: "Group: Studio group" })).not.toBeInTheDocument();
});
it("restores an account's open, renamed and minimized pack after remount", async () => {
  const data = community(null);
  const workspace: WindowWorkspace = { version: 1, mode: "explorer", playerTrackId: null, dockWidths: { ":right": 430 }, windows: [{
    id: `pack:${pack.id}`, title: "Saved studio", frame: { placement: "right", position: "initial", size: null },
    restoreFrame: null, minimized: true, group: null, order: 0, dockOrder: 1,
  }] };
  const save = vi.fn().mockResolvedValue(undefined);
  mocks.community.mockReturnValue({ ...data, saveWindowWorkspace: save, state: { ...data.state, windowWorkspace: workspace } });
  let app = render(<App />);
  expect(screen.queryByRole("dialog", { name: "Saved studio" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load previous workspace: Draft Workspace" }));
  const dialog = screen.getByRole("dialog", { name: "Saved studio" });
  expect(dialog.style.width).toBe("430px");
  await waitFor(() => expect(save).toHaveBeenCalledWith("user", expect.objectContaining({
    windows: [expect.objectContaining({ title: "Saved studio", minimized: false })],
  })));
  const latest = save.mock.calls.at(-1)![1];
  app.unmount();
  mocks.community.mockReturnValue({ ...data, saveWindowWorkspace: save, state: { ...data.state, windowWorkspace: latest } });
  app = render(<App />);
  expect(screen.queryByRole("dialog", { name: "Saved studio" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load previous workspace: Draft Workspace" }));
  expect(screen.getByRole("dialog", { name: "Saved studio" })).not.toHaveClass("floating-window--minimized");
  expect(screen.getByRole("dialog", { name: "Saved studio" })).toHaveClass("floating-window--right");
});

it("preserves a saved pack workspace and starts Draft when an upload is opened without a loaded workspace", async () => {
  const data = community(null);
  const save = vi.fn().mockResolvedValue(undefined);
  const frame = { placement: "floating" as const, position: "initial" as const, size: null };
  const saved = (id: string, order: number) => ({ id, order, dockOrder: order, title: null, frame, restoreFrame: null, minimized: false, group: null });
  const value: WindowWorkspace = { version: 1, playerTrackId: null, dockWidths: {}, windows: [saved("workspace:studio", 0)],
    workspaces: [{ id: "studio", title: "Studio", saved: true, dependencies: [], layout: {
      version: 1, playerTrackId: null, dockWidths: {}, windows: [saved(`pack:${pack.id}`, 1)],
    } }] };
  mocks.community.mockReturnValue({ ...data, saveWindowWorkspace: save, state: { ...data.state, windowWorkspace: value } });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Load previous workspace: Studio" }));
  fireEvent.click(screen.getByRole("button", { name: "Workspaces", exact: true }));
  const explorer = await screen.findByRole("navigation", { name: "Workspace Explorer", exact: true });
  fireEvent.click(within(explorer).getByRole("button", { name: "Manage workspace: Studio" }));
  expect(screen.queryByRole("dialog", { name: `Dub Pack: ${pack.title}` })).not.toBeInTheDocument();
  fireEvent.click(within(explorer).getByText("Add content"));
  fireEvent.change(within(explorer).getByLabelText("Add dependency"), { target: { value: "action:upload" } });
  fireEvent.click(within(explorer).getByRole("button", { name: "Add dependency" }));
  expect(screen.getByRole("dialog", { name: "Add Dub" })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "Workspace: Studio" })).not.toBeInTheDocument();
  expect(data.togglePlayback).not.toHaveBeenCalled();
  await waitFor(() => expect(save).toHaveBeenLastCalledWith("user", expect.objectContaining({
    windows: [],
    activeWorkspaceId: "",
    workspaces: [expect.objectContaining({ id: "studio", layout: expect.objectContaining({ windows: [expect.objectContaining({ id: `pack:${pack.id}` })] }) })],
  })));
});

it("migrates a saved Player window to the docked global player without starting playback", () => {
  const data = community("one");
  const workspace: WindowWorkspace = { version: 1, playerTrackId: dub.id, dockWidths: {}, windows: [{
    id: "player", title: "Main deck", frame: { placement: "floating", position: { x: 120, y: 80 }, size: { width: 500, height: 400 } },
    restoreFrame: null, minimized: true, group: null, order: 0, dockOrder: 1,
  }] };
  mocks.community.mockReturnValue({ ...data, state: { ...data.state, windowWorkspace: workspace } });
  render(<App />);
  expect(screen.queryByRole("region", { name: "Minimized window: Main deck" })).not.toBeInTheDocument();
  expect(within(screen.getByRole("contentinfo", { name: "Media and navigation" }))
    .getByRole("region", { name: "Audio player: Night Drive" })).toBeVisible();
  expect(data.togglePlayback).not.toHaveBeenCalled();
});

it("mirrors pack-window playback globally even after focus leaves the window system", async () => {
  vi.stubGlobal("innerWidth", 1440);
  class TestAudio extends EventTarget {
    static current: TestAudio;
    dataset: Record<string, string> = {};
    volume = 0.7; loop = false; paused = true; currentTime = 0; duration = 180; readyState = 1; src = "";
    constructor() { super(); TestAudio.current = this; }
    play() { this.paused = false; this.dispatchEvent(new Event("play")); return Promise.resolve(); }
    pause() { this.paused = true; this.dispatchEvent(new Event("pause")); }
    removeAttribute() { this.src = ""; }
  }
  vi.stubGlobal("Audio", TestAudio);
  const tracks = pack.items.map(({ dub }) => dub);
  const data = community(null);
  mocks.community.mockImplementation(() => {
    const engine = useAudioPlayback(tracks, vi.fn(), "user", null);
    return { ...data, state: { ...data.state, dubs: tracks, ...engine.state }, mainPlayer: engine.mainPlayer,
      selectPlayerContext: engine.selectPlayerContext, activateWindowQueue: engine.activateWindowQueue,
      windowPlayback: { togglePlayback: engine.togglePlayback, seekPlayback: engine.seekPlayback, seekPlaybackProgress: engine.seekPlaybackProgress,
        playPack: engine.playQueue, playNextDub: engine.playNextDub, playPreviousDub: engine.playPreviousDub } };
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /^Open pack: .+$/ }));
  const window = screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" });
  fireEvent.click(within(window).getAllByRole("button", { name: "Play", exact: true })[0]);
  const sidebar = screen.getByRole("complementary", { name: "Workspace and player" });
  expect(sidebar).toContainElement(screen.getByRole("region", { name: "Current pack playlist" }));
  const globalPlayer = screen.getByRole("contentinfo", { name: "Media and navigation" }).querySelector<HTMLElement>(".app-player")!;
  const transport = globalPlayer.querySelector<HTMLElement>(":scope > .transport-controls")!;
  expect(globalPlayer).toHaveAttribute("aria-label", "Audio player: Night Drive");
  expect(within(transport).getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  fireEvent.pointerDown(screen.getAllByRole("link", { name: "cre8 home" })[0]);
  await waitFor(() => expect(globalPlayer).toHaveAttribute("aria-label", "Audio player: Night Drive"));
  expect(TestAudio.current.paused).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Show windows", exact: true }));
  fireEvent.click(within(window).getByRole("button", { name: "Close Add Dub Pack: Night Sessions" }));
  expect(globalPlayer).toHaveAttribute("aria-label", "Audio player: Night Drive");
  expect(TestAudio.current.paused).toBe(false);
  fireEvent.click(within(transport).getByRole("button", { name: "Pause", exact: true }));
  expect(TestAudio.current.paused).toBe(true);
});

it("pauses audible playback explicitly when switching workspaces instead of toggling pack and Player controls", () => {
  const data = community(dub.id, pack.id); const pausePlayback = vi.fn();
  const frame = { placement: "floating" as const, position: "initial" as const, size: null };
  const value: WindowWorkspace = { version: 1, mode: "explorer", explorerIntroduced: true, playerTrackId: null, dockWidths: {},
    windows: [{ id: `pack:${pack.id}`, title: null, frame, restoreFrame: null, minimized: false, group: null, order: 0, dockOrder: 0 }],
    workspaces: [{ id: "studio", title: "Studio", saved: true, dependencies: [], layout: { version: 1, playerTrackId: null, dockWidths: {}, windows: [] } }] };
  mocks.community.mockReturnValue({ ...data, pausePlayback, state: { ...data.state, isPlaying: true, windowWorkspace: value } });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Load previous workspace: Draft Workspace" }));
  expect(screen.getByRole("dialog", { name: `Dub Pack: ${pack.title}` })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Workspaces", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Open workspace: Studio" }));
  expect(pausePlayback).toHaveBeenCalledTimes(1);
  expect(data.togglePlayback).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog", { name: `Dub Pack: ${pack.title}` })).not.toBeInTheDocument();
});

it("keeps an available restored window active when the saved top window is unavailable", () => {
  vi.stubGlobal("innerWidth", 390);
  const data = community(null);
  const frame = { placement: "floating" as const, position: "initial" as const, size: null };
  const workspace: WindowWorkspace = { version: 1, mode: "explorer", playerTrackId: "deleted-track", dockWidths: {}, windows: [
    { id: `pack:${pack.id}`, title: null, frame, restoreFrame: null, minimized: false, group: null, order: 0, dockOrder: 1 },
    { id: "player", title: null, frame, restoreFrame: null, minimized: false, group: null, order: 1, dockOrder: 2 },
  ] };
  mocks.community.mockReturnValue({ ...data, state: { ...data.state, windowWorkspace: workspace } });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Load previous workspace: Draft Workspace" }));
  expect(screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" })).toHaveClass("floating-window--active");
  expect(screen.queryByRole("dialog", { name: "Player" })).not.toBeInTheDocument();
  expect(data.togglePlayback).not.toHaveBeenCalled();
});

it("opens a synchronized conversation window, keeps drafts on minimize and updates incoming messages", () => {
  const data = community(null);
  const buddy = { id: "friend", username: "ben", displayName: "Ben", presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] };
  const conversations = [{ buddyId: "friend", messages: [{ id: "hello", sender: "them" as const, text: "Hello", sentAt: "2026-11-11T12:00:00Z" }] }];
  mocks.community.mockReturnValue({ ...data, chatConnectionStatus: "connected", state: { ...data.state, buddies: [buddy], conversations } });
  window.history.replaceState(null, "", "/#messenger?buddy=friend");
  const app = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Open conversation with Ben in a window" }));
  const chat = screen.getByRole("dialog", { name: "Chat: Ben" });
  expect(within(chat).queryByRole("complementary", { name: "Conversations" })).not.toBeInTheDocument();
  fireEvent.change(within(chat).getByLabelText("Message Ben"), { target: { value: "Draft" } });
  fireEvent.click(within(chat).getByRole("button", { name: "Minimize Chat: Ben" }));
  fireEvent.click(screen.getByRole("button", { name: "Open conversation with Ben in a window" }));
  expect(screen.getAllByRole("dialog", { name: "Chat: Ben" })).toHaveLength(1);
  expect(within(chat).getByLabelText("Message Ben")).toHaveValue("Draft");
  const updated = [{ buddyId: "friend", messages: [...conversations[0].messages,
    { id: "incoming", sender: "them" as const, text: "New message", sentAt: "2026-11-11T12:01:00Z" }] }];
  mocks.community.mockReturnValue({ ...data, chatConnectionStatus: "connected", state: { ...data.state, buddies: [buddy], conversations: updated } });
  app.rerender(<App />);
  expect(within(chat).getByText("New message")).toBeVisible();
  expect(screen.getAllByText("New message").length).toBeGreaterThan(1);
  fireEvent.click(within(chat).getByRole("button", { name: "Close Chat: Ben" }));
  expect(screen.queryByRole("dialog", { name: "Chat: Ben" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Message Ben")).toBeVisible();
});

it.each(["dub", "stems-presets", "vocal"] as const)("deletes an owned %s pack only after confirmation and closes its window", async (kind) => {
  const data = community(null);
  const owned = { ...pack, kind };
  data.state.packs = [owned];
  data.state.dubs = pack.items.map(({ dub: item }) => ({ ...item, mediaKind: kind }));
  mocks.community.mockReturnValue(data);
  mocks.request.mockResolvedValue(undefined);
  window.history.replaceState(null, "", kind === "vocal" ? "/#vocals" : kind === "stems-presets" ? "/#samples" : "/#dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: kind === "stems-presets" ? /^Open bundle: .+$/ : /^Open pack: .+$/ }));
  expect(document.querySelectorAll(".pack-window")).toHaveLength(1);
  const card = within(screen.getByRole("region", { name: "Community uploads" }));
  fireEvent.click(card.getByRole("button", { name: "More actions for Night Sessions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Delete pack" }));
  expect(mocks.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm delete pack" }));
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "DELETE"));
  await waitFor(() => expect(document.querySelectorAll(".pack-window")).toHaveLength(0));
  expect(data.refreshCommunity).toHaveBeenCalledOnce();
  expect(data.playPack).not.toHaveBeenCalled();
});

it.each(["dub", "stems-presets", "vocal"] as const)("opens the existing %s pack editor from an owned release card", async (kind) => {
  const owned = { ...pack, kind, items: pack.items.map(({ dub: item }) => ({ dub: { ...item, mediaKind: kind } })) };
  const data = community(null);
  data.state.dubs = owned.items.map(({ dub: item }) => item);
  data.state.packs = [owned];
  mocks.community.mockReturnValue(data);
  mocks.request.mockImplementation(async (path: string) => path === "/api/packs/pack" ? { pack: owned } : { packs: [owned] });
  window.history.replaceState(null, "", kind === "vocal" ? "/#vocals" : kind === "stems-presets" ? "/#samples" : "/#dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "More actions for Night Sessions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
  expect(await screen.findByLabelText("Pack title")).toHaveValue(pack.title);
  expect(screen.getByLabelText("Pack type")).toHaveValue(kind);
  expect(window.location.hash).toBe(kind === "vocal" ? "#vocals" : kind === "stems-presets" ? "#samples" : "#dubs");
  const label = kind === "vocal" ? "Vocal Pack" : kind === "stems-presets" ? "Stems/Presets" : "Dub Pack";
  expect(screen.getByRole("dialog", { name: `Edit ${kind === "stems-presets" ? "Stems/Presets Bundle" : label}`, exact: true })).toContainElement(screen.getByLabelText("Pack title"));
  expect(data.playPack).not.toHaveBeenCalled();
  expect(mocks.request.mock.calls.some(([, method]) => method === "POST")).toBe(false);
});

it.each(["dub", "stems-presets", "vocal"] as const)("shows %s pack statistics in the mixed list without duplicate single cards or type tabs", async (kind) => {
  const owned = { ...pack, kind, zipDownloads: 3, items: pack.items.map(({ dub: item }) => ({ dub: { ...item, mediaKind: kind, downloads: 5 } })) };
  const data = community(null);
  data.state.dubs = owned.items.map(({ dub: item }) => item);
  data.state.packs = [owned];
  mocks.community.mockReturnValue(data);
  mocks.request.mockResolvedValue({ packs: [owned] });
  window.history.replaceState(null, "", kind === "vocal" ? "/#my-vocals" : kind === "stems-presets" ? "/#my-stems-presets" : "/#my-dubs");
  render(<App />);
  const statistics = await screen.findByRole("region", { name: "Download statistics for Night Sessions" });
  expect(screen.getByRole("button", { name: kind === "stems-presets" ? /^Open bundle: .+$/ : /^Open pack: .+$/ })).toBeVisible();
  expect(screen.queryByText("Statistics for Night Drive")).not.toBeInTheDocument();
  expect(screen.queryByRole("tab", { name: /^(All|Dubs|Samples|Vocals|Singles|Packs)$/ })).not.toBeInTheDocument();
  expect(within(statistics).getByText("Whole-pack ZIP downloads")).toBeVisible();
  expect(within(statistics).getByText("3")).toBeVisible();
  expect(within(statistics).getByText("10")).toBeVisible();
  expect(within(statistics).getByRole("table", { name: kind === "vocal" ? "Individual vocal downloads" : kind === "stems-presets" ? "Individual stem downloads" : "Individual track downloads" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Edit pack" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "More actions for Night Sessions" })).toBeVisible();
});

it.each([390, 1440])("opens a pack playlist without starting playback at width %i", (width) => {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: width <= 760, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const data = community("one", "another-pack");
  mocks.community.mockReturnValue(data);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /^Open pack: .+$/ }));
  expect(data.playPack).not.toHaveBeenCalled();
  const dialog = screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" });
  expect(within(dialog).getByRole("list", { name: "Pack tracks" })).toBeVisible();
  if (width <= 760) expect(dialog).toHaveAttribute("aria-modal", "true");
  else expect(dialog).not.toHaveAttribute("aria-modal");
  expect(screen.queryByRole("dialog", { name: "Now playing" })).not.toBeInTheDocument();
  expect(JSON.parse(window.localStorage.getItem("cre8:player-layout")!).placement.other).not.toBe("fullscreen");
  fireEvent.click(within(dialog).getByRole("button", { name: "Play all" }));
  expect(data.playPack).toHaveBeenCalledWith(pack.items.map(({ dub: item }) => item), "pack");
  fireEvent.click(within(dialog).getByRole("button", { name: "Close Add Dub Pack: Night Sessions" }));
  expect(screen.queryByRole("dialog", { name: "Dub Pack: Night Sessions" })).not.toBeInTheDocument();
});

it("keeps the current track when the pack is already the active queue", () => {
  vi.stubGlobal("innerWidth", 1440);
  const data = community("one", "pack");
  mocks.community.mockReturnValue(data);
  render(<App />);
  const [openPack] = screen.getAllByRole("button", { name: /^Open pack: .+$/ });
  fireEvent.click(openPack);
  expect(data.playPack).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Dub Pack: Night Sessions" })).toBeVisible();
});

it.each(["dub", "stems-presets", "vocal"] as const)("automatically groups %s pack windows and selects an existing pack without duplicating it", (kind) => {
  const data = community("one");
  const firstPack = { ...pack, kind };
  const second = { ...pack, kind, id: "second", title: "Closing Sessions" };
  data.state.packs = [firstPack, second];
  data.state.dubs = pack.items.map(({ dub: item }) => ({ ...item, mediaKind: kind }));
  window.history.replaceState(null, "", kind === "vocal" ? "/#vocals" : kind === "stems-presets" ? "/#samples" : "/#dubs");
  const label = kind === "vocal" ? "Vocal Pack" : kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack";
  mocks.community.mockReturnValue(data);
  render(<App />);
  const [first, next] = screen.getAllByRole("button", { name: kind === "stems-presets" ? /^Open bundle: .+$/ : /^Open pack: .+$/ });
  fireEvent.click(first);
  fireEvent.click(next);
  expect(document.querySelectorAll(".pack-window")).toHaveLength(2);
  const secondWindow = screen.getByRole("dialog", { name: `${label}: Closing Sessions` });
  expect(secondWindow).toHaveClass("floating-window--active");
  fireEvent.click(screen.getByRole("tab", { name: `${label}: Night Sessions` }));
  const firstWindow = screen.getByRole("dialog", { name: `${label}: Night Sessions` });
  const initialOrder = firstWindow.compareDocumentPosition(secondWindow);
  fireEvent.pointerDown(within(firstWindow).getByRole("combobox", { name: `Position ${label}: Night Sessions` }));
  expect(firstWindow.compareDocumentPosition(secondWindow)).toBe(initialOrder);
  expect(firstWindow).toHaveClass("floating-window--active");
  fireEvent.change(within(firstWindow).getByRole("combobox", { name: `Position ${label}: Night Sessions` }), { target: { value: "left" } });
  fireEvent.click(first);
  expect(document.querySelectorAll(".pack-window")).toHaveLength(2);
  expect(firstWindow).toHaveClass("floating-window--active", "floating-window--left");
  fireEvent.click(within(firstWindow).getByRole("button", { name: `Minimize ${label}: Night Sessions` }));
  expect(firstWindow).toHaveClass("floating-window--minimized");
  fireEvent.click(first);
  expect(firstWindow).not.toHaveClass("floating-window--minimized");
  fireEvent.click(next);
  fireEvent.click(within(secondWindow).getByRole("button", { name: `Close ${label}: Closing Sessions` }));
  expect(document.querySelectorAll(".pack-window")).toHaveLength(1);
  expect(screen.getByRole("button", { name: `Focus ${label}: Night Sessions`, exact: true })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: `Focus ${label}: Night Sessions`, exact: true }));
  expect(firstWindow).toBeVisible();
  expect(data.playPack).not.toHaveBeenCalled();
});


it("edits a single on its page and saves the download preference without replacing audio", async () => {
  const data = community(null);
  const updateDub = vi.fn().mockResolvedValue(dub);
  mocks.community.mockReturnValue({ ...data, updateDub, state: { ...data.state, packs: [], artists: [{ id: "artist", name: "Amber" }] } });
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /Actions for Night Drive/i }));
  fireEvent.click(screen.getByRole("button", { name: "Edit Night Drive" }));
  const editor = await screen.findByRole("dialog", { name: "Edit Dub" });
  expect(editor).toHaveClass("editor-page");
  fireEvent.click(within(editor).getByLabelText("Allow downloads"));
  fireEvent.click(within(editor).getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(updateDub).toHaveBeenCalledWith(dub.id, expect.objectContaining({ allowDownloads: false, audioFile: undefined })));
  await waitFor(() => expect(editor).not.toBeInTheDocument());
});
