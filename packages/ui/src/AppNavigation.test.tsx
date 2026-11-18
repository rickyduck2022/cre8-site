import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { ComponentProps, ReactNode } from "react";
import { App } from "../../../apps/web/src/app/App";
import type { Dub, DubPack, LibraryDownload } from "@craft/ui";

const upload = vi.hoisted(() => ({ addDub: vi.fn(), distribution: "worldwide" as "worldwide" | "alist" }));
const scope = vi.hoisted(() => ({
  approved: false, dubs: [] as Dub[], packs: [] as DubPack[], library: [] as LibraryDownload[],
  likes: new Set<string>(), feed: vi.fn(), search: vi.fn(),
}));
beforeAll(() => {
  HTMLDialogElement.prototype.show = function () { this.open = true; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

vi.mock("../../../apps/web/src/hooks/useCommunity", () => ({
  useCommunity: () => ({
    loading: false, unreadCount: 0, notifications: [], activeNotifications: [],
    markConversationRead: vi.fn(),
    addDub: upload.addDub,
    state: {
      member: { id: "me", username: "me", displayName: "Me", genre: "Jungle", aListApproved: scope.approved },
      account: { email: "me@example.test", pendingEmail: null, emailVerified: true, isArtist: true, canUpload: true, canOptOut: true },
      dubs: scope.dubs, packs: scope.packs, library: scope.library, nowPlayingId: null, sharedDubIds: new Set(), likedDubIds: scope.likes,
      buddies: [{ id: "friend", username: "amber", displayName: "Amber" }],
      suggestedMembers: [], conversations: [],
    },
  }),
}));
vi.mock("../../../apps/web/src/hooks/useDubSearch", () => ({ useDubSearch: (...args: unknown[]) => { scope.search(...args); return { results: scope.dubs }; } }));
vi.mock("../../../apps/web/src/hooks/useMemberSearch", () => ({ useMemberSearch: () => ({ members: [], isSearching: false }) }));
vi.mock("@craft/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@craft/ui")>();
  return {
    ...actual,
    DashboardTemplate: ({ header, navigation, contentOverlay, children }: { header: ReactNode; navigation: ReactNode; contentOverlay: ReactNode; children: ReactNode }) => <main>{header}{navigation}<div className="dashboard-template__content-overlay">{contentOverlay}</div>{children}</main>,
    LatestDubsTemplate: ({ onOpenProfile, ...props }: ComponentProps<typeof actual.LatestDubsTemplate>) => {
      scope.feed(props);
      return <button onClick={() => onOpenProfile("amber")}>Open Amber</button>;
    },
    ProfileTemplate: ({ profile, onMessage }: { profile: { username: string }; onMessage: () => void }) => <div>Profile: {profile.username}<button onClick={onMessage}>Message Amber</button></div>,
    MessengerTemplate: ({ initialBuddyId }: { initialBuddyId: string }) => <div>Conversation: {initialBuddyId}</div>,
    DubUploadForm: ({ onSubmit }: ComponentProps<typeof actual.DubUploadForm>) => <button onClick={() => void onSubmit({
      title: "New Dub", artistId: "me", tags: ["Jungle"], message: "", distribution: upload.distribution,
    })}>Publish test dub</button>,
  };
});

it("offers a contextual My Dubs shortcut after publishing without changing the feed destination", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  upload.addDub.mockResolvedValue({ id: "new", title: "New Dub", distribution: "worldwide" });
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Upload", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Publish test dub" }));
  expect(await screen.findByRole("region", { name: "Published dub" })).toHaveTextContent("New Dub");
  expect(window.location.hash).toBe("#dubs");
  fireEvent.click(screen.getByRole("button", { name: "View in Your Dubs" }));
  expect(window.location.hash).toBe("#my-dubs");
  expect(screen.queryByRole("region", { name: "Published dub" })).not.toBeInTheDocument();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  scope.approved = false; scope.dubs = []; scope.packs = []; scope.library = []; scope.likes = new Set();
  upload.distribution = "worldwide";
  scope.feed.mockClear(); scope.search.mockClear();
});

it("restores section, profile and conversation destinations through header history", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  const historyNavigation = screen.getByRole("navigation", { name: "Page history" });
  expect(historyNavigation.parentElement).toHaveClass("app-topbar");
  expect(historyNavigation.nextElementSibling).toHaveClass("brand");
  expect(historyNavigation.closest(".app-header-region")).not.toBeNull();
  const back = screen.getByRole("button", { name: "Go back" });
  expect(back).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Open Amber" }));
  expect(window.location.hash).toBe("#profile?user=amber");
  expect(screen.getByText("Profile: amber")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Message Amber" }));
  expect(window.location.hash).toBe("#messenger?buddy=friend");
  expect(screen.getByText("Conversation: friend")).toBeInTheDocument();
  fireEvent.click(back);
  await waitFor(() => expect(screen.getByText("Profile: amber")).toBeInTheDocument());
  fireEvent.click(back);
  await waitFor(() => expect(screen.getByRole("button", { name: "Open Amber" })).toBeInTheDocument());
  window.history.forward();
  await waitFor(() => expect(screen.getByText("Profile: amber")).toBeInTheDocument());
  window.history.forward();
  await waitFor(() => expect(screen.getByText("Conversation: friend")).toBeInTheDocument());
});

const savedDub: Dub = { id: "dub", title: "Downloaded Dub", artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
  uploadedAt: "2026-11-01T12:00:00Z", bpm: 174, genre: "Jungle", duration: "03:00", likes: 1, downloads: 1, artwork: "", message: "" };

it("places every new media-specific destination under its media parent and mixed destinations under Your space", () => {
  window.history.replaceState(null, "", "/#my-sample-vault");
  const { container } = render(<App />);
  const groups = [...container.querySelectorAll(".navigation > .navigation__sections > .navigation__section")];
  expect(groups.slice(0, 3).map((group) => group.querySelector("button")?.getAttribute("aria-label"))).toEqual(["Dubs menu", "Samples menu", "Vocals menu"]);
  for (const [index, kind] of ["dub", "sample", "vocal"].entries()) {
    expect([...groups[index].querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
      `#${kind}s`, kind === "dub" ? "#shared-with-me" : `#shared-${kind}s`, `#my-${kind}-vault`, `#my-${kind}s`,
    ]);
  }
  expect(container.querySelector('a[href="#alist"]')).toBeNull();
  expect(groups[3].querySelector('a[href="#all-uploads"]')).toHaveTextContent("All Uploads");
  expect(screen.queryByRole("button", { name: /^(A List|My Vaults|My Uploads) menu$/ })).not.toBeInTheDocument();
  expect(container.querySelector('a[href="#alist-dubs"], a[href="#alist-samples"], a[href="#alist-vocals"]')).toBeNull();
  expect(screen.getByRole("link", { name: /My Sample Vault/, current: "page" })).toHaveClass("navigation__item--vaults");
  expect(screen.getByRole("button", { name: "Samples menu" })).toHaveAttribute("aria-expanded", "true");
});

it.each(["alist", "alist-dubs", "alist-samples", "alist-vocals"])("shows approval guidance, not a feed, for unapproved #%s", (route) => {
  window.history.replaceState(null, "", `/#${route}`);
  render(<App />);
  expect(screen.getByRole("region", { name: "A List access" })).toHaveTextContent("approval is required");
  expect(scope.feed).not.toHaveBeenCalled();
  expect(scope.search).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), false, "alist", route === "alist" ? undefined : route === "alist-dubs" ? "dub" : route === "alist-samples" ? "sample" : "vocal");
  fireEvent.click(screen.getByRole("button", { name: "Apply for A-List" }));
  expect(window.location.hash).toBe("#alist-application");
});

it.each(["alist", "alist-dubs", "alist-samples", "alist-vocals"])("opens approved #%s discovery from navigation and scopes files, packs and search", (route) => {
  scope.approved = true;
  scope.dubs = (["dub", "sample", "vocal"] as const).flatMap((mediaKind) => [
    { ...savedDub, id: mediaKind, mediaKind, distribution: "alist" as const },
    { ...savedDub, id: `${mediaKind}-public`, mediaKind, distribution: "worldwide" as const },
  ]);
  scope.packs = scope.dubs.map((dub) => ({
    id: `pack-${dub.id}`, title: dub.id, kind: dub.mediaKind ?? "dub", status: "published", distribution: dub.distribution ?? "worldwide",
    description: "", licence: "", aListPublic: false, ownerUsername: "amber", ownerDisplayName: "Amber",
    items: [{ dub }], totalBytes: 0, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt,
  }));
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  const label = route === "alist" ? "All A List Releases" : route === "alist-dubs" ? "A List Dubs" : route === "alist-samples" ? "A List Samples" : "A List Vocals";
  const link = screen.getByRole("link", { name: new RegExp(`^${label}`) });
  expect(link).toHaveClass("navigation__item--alist");
  expect(link).toHaveAttribute("href", `#${route}`);
  fireEvent.click(link);
  expect(window.location.hash).toBe(`#${route}`);
  expect(link).toHaveAttribute("aria-current", "page");
  const kind = route === "alist" ? undefined : route === "alist-dubs" ? "dub" : route === "alist-samples" ? "sample" : "vocal";
  const expected = scope.dubs.filter((dub) => dub.distribution === "alist" && (!kind || dub.mediaKind === kind));
  expect(scope.feed).toHaveBeenLastCalledWith(expect.objectContaining({
    dubs: expected, packs: scope.packs.filter((pack) => pack.distribution === "alist" && (!kind || pack.kind === kind)),
    aListOnly: true, showDistributionFilter: false,
  }));
  expect(scope.search).toHaveBeenLastCalledWith("", expect.anything(), true, "alist", kind);
});

it("removes A-List discovery links and shows the access guidance when approval is revoked", () => {
  scope.approved = true;
  window.history.replaceState(null, "", "/#alist");
  const app = render(<App />);
  expect(screen.getAllByRole("link", { name: /^(All A List Releases|A List Dubs|A List Samples|A List Vocals)/ })).toHaveLength(4);
  scope.approved = false;
  app.rerender(<App />);
  expect(screen.queryByRole("link", { name: /^(All A List Releases|A List Dubs|A List Samples|A List Vocals)/ })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "A List access" })).toBeVisible();
});

it.each(["dub", "sample", "vocal"] as const)("keeps Worldwide %s discovery separate from A-List regardless of artist badge", (kind) => {
  scope.approved = true;
  const worldwide = { ...savedDub, id: "worldwide", mediaKind: kind, distribution: "worldwide" as const, artistAListApproved: true };
  scope.dubs = [worldwide, { ...worldwide, id: "exclusive", distribution: "alist", artistAListApproved: false }];
  scope.packs = scope.dubs.map((dub) => ({
    id: `pack-${dub.id}`, title: dub.id, kind, status: "published", distribution: dub.distribution ?? "worldwide",
    description: "", licence: "", aListPublic: false, ownerUsername: "amber", ownerDisplayName: "Amber",
    items: [{ dub }], totalBytes: 0, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt,
  }));
  window.history.replaceState(null, "", `/#${kind}s`);
  render(<App />);
  expect(scope.feed).toHaveBeenLastCalledWith(expect.objectContaining({
    dubs: [worldwide], packs: [scope.packs[0]], showDistributionFilter: false,
  }));
  expect(scope.search).toHaveBeenLastCalledWith("", expect.anything(), true, "worldwide", kind);
});

it("returns a non-A-List artist to their uploads after publishing to A-List", async () => {
  upload.distribution = "alist";
  upload.addDub.mockResolvedValue({ id: "exclusive", title: "New Dub", distribution: "alist" });
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Upload" }));
  fireEvent.click(screen.getByRole("button", { name: "Publish test dub" }));
  await waitFor(() => expect(window.location.hash).toBe("#my-dubs"));
  expect(screen.queryByRole("region", { name: "A List access" })).not.toBeInTheDocument();
});

it("unions downloaded and liked vault membership, retaining real dates and pruning unlike/access changes", () => {
  const liked = { ...savedDub, id: "liked", title: "Liked Only" };
  scope.dubs = [savedDub, liked, { ...savedDub, id: "other", title: "Not Saved" }, { ...savedDub, id: "sample", mediaKind: "sample", title: "Saved Sample" }];
  scope.library = [{ dub: savedDub, downloadedAt: "2026-11-02T12:00:00Z" }, { dub: savedDub, downloadedAt: "2026-11-03T12:00:00Z" }];
  scope.likes = new Set(["dub", "liked", "sample", "inaccessible"]);
  window.history.replaceState(null, "", "/#my-dub-vault");
  const app = render(<App />);
  expect(screen.getAllByRole("region", { name: "Audio player: Downloaded Dub" })).toHaveLength(1);
  expect(screen.getByRole("list", { name: "Library releases" }).querySelector(".dub-card-list__downloaded")).toHaveAttribute("datetime", "2026-11-03T12:00:00Z");
  expect(screen.getByRole("region", { name: "Audio player: Liked Only" }).closest("li")?.querySelector(".dub-card-list__downloaded")).toBeNull();
  expect(screen.queryByRole("region", { name: "Audio player: Not Saved" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Audio player: Saved Sample" })).not.toBeInTheDocument();
  scope.likes = new Set();
  app.rerender(<App />);
  expect(screen.queryByRole("region", { name: "Audio player: Liked Only" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Audio player: Downloaded Dub" })).toBeVisible();
  scope.dubs = [];
  app.rerender(<App />);
  expect(screen.queryByRole("region", { name: "Audio player: Downloaded Dub" })).not.toBeInTheDocument();
  expect(screen.getByText("Your vault is empty")).toBeVisible();
});

it.each(["sample", "vocal"] as const)("opens saved %s media in its own vault", (mediaKind) => {
  const track = { ...savedDub, mediaKind };
  scope.dubs = [track]; scope.likes = new Set([track.id]);
  window.history.replaceState(null, "", `/#my-${mediaKind}-vault`);
  render(<App />);
  expect(screen.getByRole("heading", { name: `My ${mediaKind === "sample" ? "Sample" : "Vocal"} Vault` })).toBeVisible();
  expect(screen.getByRole("region", { name: "Audio player: Downloaded Dub" })).toBeVisible();
  expect(document.querySelector(".dub-card-list__downloaded")).toBeNull();
});

it("retains the legacy library entry and the separate full-library view", () => {
  scope.dubs = [{ ...savedDub, title: "Accessible Not Saved" }];
  window.history.replaceState(null, "", "/#library");
  render(<App />);
  expect(screen.getByRole("heading", { name: "My Dub Vault" })).toBeVisible();
  expect(screen.queryByRole("region", { name: "Audio player: Accessible Not Saved" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Full Library" }));
  expect(window.location.hash).toBe("#full-library");
  expect(screen.getByRole("region", { name: "Audio player: Accessible Not Saved" })).toBeVisible();
});
