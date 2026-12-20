import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { ComponentProps, ReactNode } from "react";
import { App } from "../../../apps/web/src/app/App";
import { createEmptyDubSearchFilters, type Dub, type DubPack, type LibraryDownload } from "@craft/ui";

const upload = vi.hoisted(() => ({ addDub: vi.fn(), distribution: "worldwide" as "worldwide" | "alist" }));
const scope = vi.hoisted(() => ({
  approved: false, dubs: [] as Dub[], packs: [] as DubPack[], library: [] as LibraryDownload[],
  likes: new Set<string>(), feed: vi.fn(), search: vi.fn(),
  circleEnabled: false, respondCircle: vi.fn().mockResolvedValue(true),
  canUpload: true, unread: 0,
}));
beforeAll(() => {
  HTMLDialogElement.prototype.show = function () { this.open = true; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

vi.mock("../../../apps/web/src/hooks/useCommunity", () => ({
  useCommunity: () => ({
    loading: false, unreadCount: scope.unread, notifications: [], activeNotifications: [],
    refreshAccount: vi.fn(async () => undefined),
    notify: vi.fn(),
    markConversationRead: vi.fn(),
    addDub: upload.addDub,
    chatConnectionStatus: "connected",
    changeGroupConversation: scope.respondCircle,
    communityRail: scope.circleEnabled ? {
      data: { onlineFriendIds: [], mutualFriendUsernames: [], sharePresence: true,
        invite: { expiresAt: null, verifiedSignups: 0 }, history: { revision: 0, entries: [] } },
      error: undefined, refresh: vi.fn(), record: vi.fn(),
    } : undefined,
    state: {
      member: { id: "me", username: "me", displayName: "Me", genre: "Jungle", aListApproved: scope.approved },
      account: { email: "me@example.test", pendingEmail: null, emailVerified: true, isArtist: true, canUpload: scope.canUpload, canOptOut: true },
      dubs: scope.dubs, packs: scope.packs, library: scope.library, nowPlayingId: null, sharedDubIds: new Set(), likedDubIds: scope.likes,
      buddies: [{ id: "friend", username: "amber", displayName: "Amber" }],
      suggestedMembers: [], conversations: [],
      groupInvitations: scope.circleEnabled ? [{ id: "invite", groupId: "studio", name: "Studio", inviter: "Amber" }] : [],
    },
  }),
}));
vi.mock("../../../apps/web/src/hooks/useDubSearch", () => ({ useDubSearch: (...args: unknown[]) => { scope.search(...args); return { results: scope.dubs }; } }));
vi.mock("../../../apps/web/src/hooks/useMemberSearch", () => ({ useMemberSearch: () => ({ members: [], isSearching: false }) }));
vi.mock("@craft/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@craft/ui")>();
  return {
    ...actual,
    DashboardTemplate: ({ header, navigation, footer, community, contentOverlay, children }: { header: ReactNode; navigation: ReactNode; footer: ReactNode; community: ReactNode; contentOverlay: ReactNode; children: ReactNode }) => <main>{header}{navigation}<div className="dashboard-template__content-overlay">{contentOverlay}</div>{community}{children}{scope.circleEnabled && footer}</main>,
    LatestDubsTemplate: ({ onOpenProfile, ...props }: ComponentProps<typeof actual.LatestDubsTemplate>) => {
      scope.feed(props);
      return <>
        <h1>{props.feedName ?? "Dub Vault"}</h1>
        {props.onUpload && <button data-action-domain="general" onClick={props.onUpload}>
          {props.mediaKind === "vocal" ? "Upload vocals" : "Upload a dub"}
        </button>}
        <button onClick={() => onOpenProfile("amber")}>Open Amber</button>
      </>;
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
  fireEvent.click(screen.getByRole("button", { name: "+ Upload", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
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
  scope.circleEnabled = false; scope.respondCircle.mockClear();
  scope.canUpload = true; scope.unread = 0;
});

it("opens the shared Your Circle page through mobile More with media menus and Stems in the primary bar", async () => {
  scope.circleEnabled = true;
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  expect(screen.queryByRole("region", { name: "Your Circle" })).not.toBeInTheDocument();
  const primary = within(screen.getByRole("navigation", { name: "Main sections" }));
  expect(primary.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["#messenger"]);
  expect(primary.getByRole("button", { name: "Dubs menu" })).toBeVisible();
  expect(primary.getByRole("button", { name: "Vocals menu" })).toBeVisible();
  expect(primary.getByRole("button", { name: "Stems/Presets menu" })).toBeVisible();
  expect(primary.queryByRole("link", { name: "My Profile" })).not.toBeInTheDocument();
  fireEvent.click(primary.getByRole("button", { name: "More" }));
  const menu = screen.getByRole("dialog", { name: "Navigation" });
  const entry = within(menu).getByRole("link", { name: "Your Circle" });
  expect(entry.closest(".navigation__section")).toHaveTextContent("Your space");
  fireEvent.click(entry);
  expect(window.location.hash).toBe("#your-circle");
  expect(screen.getAllByRole("region", { name: "Your Circle" })).toHaveLength(1);
  expect(screen.queryByRole("region", { name: "Your Circle content" })).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation to Studio" }));
  await waitFor(() => expect(scope.respondCircle).toHaveBeenCalledWith("studio", "accept", { invitationId: "invite" }));
});

it("supports a desktop Circle deep link without duplicating the sidebar", () => {
  scope.circleEnabled = true;
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  window.history.replaceState(null, "", "/#your-circle");
  render(<App />);
  expect(screen.getAllByRole("region", { name: "Your Circle" })).toHaveLength(1);
  expect(screen.queryByRole("region", { name: "Your Circle content" })).not.toBeInTheDocument();
});

function applyDiscoverySearch() {
  const feed = scope.feed.mock.calls.at(-1)![0];
  const filters = { ...feed.filters, tags: ["Jungle"], minBpm: "120", maxBitrate: "320" };
  act(() => {
    feed.onQueryChange("Amber");
    feed.onFiltersChange(filters);
  });
  expect(scope.feed).toHaveBeenLastCalledWith(expect.objectContaining({ query: "Amber", filters }));
  return filters;
}

it.each(["dubs", "vocals", "stems-presets-vault", "alist", "alist-dubs", "alist-vocals", "alist-stems-presets"])(
  "clears discovery search on leaving #%s and returning through history", async (route) => {
    scope.approved = route.startsWith("alist");
    window.history.replaceState(null, "", "/#" + route);
    render(<App />);
    applyDiscoverySearch();
    fireEvent.click(screen.getByRole("button", { name: "Open Amber" }));
    expect(screen.getByText("Profile: amber")).toBeInTheDocument();
    window.history.back();
    await screen.findByRole("button", { name: "Open Amber" });
    expect(window.location.hash).toBe("#" + route);
    expect(scope.feed).toHaveBeenLastCalledWith(expect.objectContaining({
      query: "", filters: createEmptyDubSearchFilters(),
    }));
  },
);

it("preserves a Dubs search on reselect and clears it before switching feeds", () => {
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  const filters = applyDiscoverySearch();
  window.history.pushState(null, "", "/#dubs?view=1");
  fireEvent(window, new HashChangeEvent("hashchange"));
  expect(scope.feed).toHaveBeenLastCalledWith(expect.objectContaining({ query: "Amber", filters }));

  scope.search.mockClear();
  window.history.pushState(null, "", "/#vocals");
  fireEvent(window, new HashChangeEvent("hashchange"));
  const firstVocalSearch = scope.search.mock.calls.find((call) => call[4] === "vocal");
  expect(firstVocalSearch).toEqual(["", createEmptyDubSearchFilters(), true, "worldwide", "vocal"]);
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
  applyDiscoverySearch();
  window.history.forward();
  await waitFor(() => expect(screen.getByText("Profile: amber")).toBeInTheDocument());
  expect(scope.search).toHaveBeenLastCalledWith("", createEmptyDubSearchFilters(), false, "worldwide", undefined);
  window.history.forward();
  await waitFor(() => expect(screen.getByText("Conversation: friend")).toBeInTheDocument());
});

const savedDub: Dub = { id: "dub", title: "Downloaded Dub", artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
  uploadedAt: "2026-11-01T12:00:00Z", bpm: 174, genre: "Jungle", duration: "03:00", likes: 1, downloads: 1, artwork: "", message: "" };

it("keeps Dubs and Vocals in navigation and separates shared and owned Stems/Presets", () => {
  window.history.replaceState(null, "", "/#my-stems-presets-vault");
  const { container } = render(<App />);
  const groups = [...container.querySelectorAll(".navigation > .navigation__sections > .navigation__section")];
  expect(groups.slice(0, 2).map((group) => group.querySelector("button")?.getAttribute("aria-label"))).toEqual(["Dubs menu", "Vocals menu"]);
  for (const [index, kind] of ["dub", "vocal"].entries()) {
    expect([...groups[index].querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
      `#${kind}s`, kind === "dub" ? "#shared-with-me" : `#shared-${kind}s`, `#my-${kind}-vault`, `#my-${kind}s`,
    ]);
  }
  expect(container.querySelector('a[href="#alist"]')).toBeNull();
  expect(groups[4].querySelector('a[href="#all-uploads"]')).toHaveTextContent("All Uploads");
  expect(screen.queryByRole("button", { name: /^(A List|My Vaults|My Uploads) menu$/ })).not.toBeInTheDocument();
  expect(container.querySelector('a[href="#alist-dubs"], a[href="#alist-stems-presets"], a[href="#alist-vocals"]')).toBeNull();
  expect(screen.getByRole("heading", { name: "My Stems/Presets Vault" })).toBeVisible();
  expect(container.querySelector('a[href="#samples"], a[href="#my-stems-presets-vault"]')).toBeNull();
  expect(screen.queryByRole("button", { name: "Samples menu" })).not.toBeInTheDocument();
  const stemsMenu = within(groups[2]).getByRole("button", { name: "Stems/Presets menu" });
  fireEvent.click(stemsMenu);
  const stems = groups[2].querySelector('a[href="#stems-presets"]')!;
  expect(stems).toHaveTextContent("Shared with you");
  const messenger = within(groups[3]).getByRole("link", { name: "Messenger" });
  expect(groups[3]).toHaveTextContent("Communication");
  expect(messenger).not.toHaveClass("navigation__item--primary");
  expect(messenger).toHaveTextContent("MESSENGER");
  expect(groups[2].nextElementSibling).toBe(groups[3]);
  expect(within(groups[4]).queryByRole("link", { name: "Messenger" })).not.toBeInTheDocument();
  fireEvent.click(stems);
  expect(window.location.hash).toBe("#stems-presets");
  expect(stems).toHaveAttribute("aria-current", "page");
  const intro = screen.getByRole("region", { name: "Stems/Presets shared with you" });
  expect(intro).toHaveTextContent("Private collaboration");
  expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  expect(screen.getByText(/Ask a collaborator to share a private pack/)).toBeVisible();
  fireEvent.click(groups[2].querySelector('a[href="#my-stems-presets"]')!);
  expect(window.location.hash).toBe("#my-stems-presets");
  expect(screen.getByRole("button", { name: "Add Stems/Presets" })).toBeVisible();
  fireEvent.click(messenger);
  expect(messenger).toHaveAttribute("aria-current", "page");
  expect(stems).not.toHaveAttribute("aria-current");
});

it("distinguishes navigation destinations from media menus by icon shape", () => {
  window.history.replaceState(null, "", "/#dubs");
  const { container } = render(<App />);
  const groups = [...container.querySelectorAll(".navigation > .navigation__sections > .navigation__section")];
  const shape = (control: Element) => [...control.querySelectorAll("svg path, svg circle, svg rect")]
    .map((element) => ["d", "cx", "cy", "r", "x", "y", "width", "height"].map((attribute) => element.getAttribute(attribute) ?? "").join(","))
    .join(";");
  for (const group of groups.slice(0, 2)) {
    const controls = [...group.querySelectorAll("a"), group.querySelector(".navigation__section-toggle")];
    expect(controls).not.toContain(null);
    const shapes = controls.filter((control): control is Element => control !== null).map(shape);
    expect(shapes.every(Boolean)).toBe(true);
    expect(new Set(shapes).size).toBe(controls.length);
  }
  const space = groups[3];
  const shapes = [...space.querySelectorAll("a")].map(shape);
  expect(new Set(shapes).size).toBe(shapes.length);
});

it("keeps the old collaboration bookmark working", () => {
  window.history.replaceState(null, "", "/#shared-samples");
  render(<App />);
  expect(screen.getByRole("heading", { name: "Stems/Presets shared with you", level: 1 })).toBeVisible();
});

it.each([["dubs", "Upload a dub", "dub"], ["vocals", "Upload vocals", "vocal"]])("opens the contextual upload beside the #%s heading, not in the sidebar", (route, label, kind) => {
  window.history.replaceState(null, "", `/#${route}`);
  render(<App />);
  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  expect(within(nav).queryByRole("button", { name: /Upload (a dub|vocals|dub|vocal)/ })).not.toBeInTheDocument();
  const button = screen.getByRole("button", { name: label });
  expect(button).toHaveAttribute("data-action-domain", "general");
  expect(nav).not.toContainElement(button);
  fireEvent.click(button);
  expect(screen.getByRole("dialog", { name: kind === "vocal" ? "Add Vocal" : "Add Dub" })).toBeVisible();
});

it("shows the upload picker from the global header and returns focus on Escape", () => {
  window.history.replaceState(null, "", "/#messenger");
  render(<App />);
  const trigger = screen.getByRole("button", { name: "+ Upload", exact: true });
  expect(trigger).toHaveClass("button--primary");
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Upload" });
  expect(within(within(dialog).getByRole("group", { name: "Upload options" })).getAllByRole("button").map((button) => button.textContent)).toEqual(["Dubs", "Dub Pack", "Vocals", "Vocal Pack", "Stems/Presets", "Cancel"]);
  for (const [name, domain] of [["Dubs", "dub"], ["Dub Pack", "dub"], ["Vocals", "vocal"], ["Vocal Pack", "vocal"], ["Stems/Presets", "stems-presets"]] as const) {
    expect(within(dialog).getByRole("button", { name })).toHaveAttribute("data-action-domain", domain);
  }
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "Upload" })).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("combobox", { name: "Media type" })).not.toBeInTheDocument();
  fireEvent.click(trigger);
  fireEvent.click(within(screen.getByRole("dialog", { name: "Upload" })).getByRole("button", { name: "Vocals" }));
  expect(screen.getByRole("dialog", { name: "Add Vocal" })).toBeVisible();
});

it("hides page upload controls and the editor for accounts without upload access", () => {
  scope.canUpload = false;
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  expect(screen.queryByRole("button", { name: "Upload a dub" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "+ Upload", exact: true }));
  expect(screen.queryByRole("dialog", { name: "Upload" })).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Media type" })).not.toBeInTheDocument();
});

it("groups Messenger under Communication with an unread badge only when positive", () => {
  scope.unread = 2;
  window.history.replaceState(null, "", "/#dubs");
  const { container } = render(<App />);
  const groups = [...container.querySelectorAll(".navigation > .navigation__sections > .navigation__section")];
  const communication = groups.find((group) => group.textContent?.includes("Communication"));
  expect(communication).toBeDefined();
  const messenger = within(communication as HTMLElement).getByRole("link", { name: /Messenger/ });
  expect(messenger).not.toHaveClass("navigation__item--primary");
  expect(messenger).toHaveTextContent("2");
  expect(container.querySelectorAll('a[href="#messenger"]')).toHaveLength(1);
});

it.each(["alist", "alist-dubs", "alist-stems-presets", "alist-vocals"])("shows approval guidance, not a feed, for unapproved #%s", (route) => {
  window.history.replaceState(null, "", `/#${route}`);
  render(<App />);
  expect(screen.getByRole("region", { name: "A List access" })).toHaveTextContent("approval is required");
  expect(scope.feed).not.toHaveBeenCalled();
  expect(scope.search).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), false, "alist", route === "alist" ? undefined : route === "alist-dubs" ? "dub" : route === "alist-stems-presets" ? "stems-presets" : "vocal");
  fireEvent.click(screen.getByRole("button", { name: "Apply for A-List" }));
  expect(window.location.hash).toBe("#alist-application");
});

it.each(["alist", "alist-dubs", "alist-stems-presets", "alist-vocals"] as const)("opens approved #%s discovery and scopes files, packs and search", (route) => {
  scope.approved = true;
  scope.dubs = (["dub", "stems-presets", "vocal"] as const).flatMap((mediaKind) => [
    { ...savedDub, id: mediaKind, mediaKind, distribution: "alist" as const },
    { ...savedDub, id: `${mediaKind}-public`, mediaKind, distribution: "worldwide" as const },
  ]);
  scope.packs = scope.dubs.map((dub) => ({
    id: `pack-${dub.id}`, title: dub.id, kind: dub.mediaKind ?? "dub", status: "published", distribution: dub.distribution ?? "worldwide",
    description: "", licence: "", aListPublic: false, ownerUsername: "amber", ownerDisplayName: "Amber",
    items: [{ dub }], totalBytes: 0, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt,
  }));
  const inNavigation = route === "alist-dubs" || route === "alist-vocals";
  window.history.replaceState(null, "", inNavigation ? "/#dubs" : `/#${route}`);
  const { container } = render(<App />);
  expect(screen.queryByRole("button", { name: "A List menu" })).not.toBeInTheDocument();
  expect(container.querySelector('nav a[href="#alist"], nav a[href="#alist-stems-presets"]')).toBeNull();
  if (inNavigation) {
    const parent = route === "alist-dubs" ? "Dubs" : "Vocals";
    const menu = screen.getByRole("button", { name: `${parent} menu` });
    if (parent === "Vocals") {
      fireEvent.click(menu);
      expect(screen.getByRole("button", { name: "Dubs menu" })).toHaveAttribute("aria-expanded", "false");
    }
    const link = within(menu.parentElement!).getByRole("link", { name: new RegExp(`^A List ${parent}`) });
    expect(link).toHaveClass("navigation__item--alist");
    expect(link).toHaveAttribute("href", `#${route}`);
    fireEvent.click(link);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    expect(link).toHaveAttribute("aria-current", "page");
  }
  expect(window.location.hash).toBe(`#${route}`);
  const kind = route === "alist" ? undefined : route === "alist-dubs" ? "dub" : route === "alist-stems-presets" ? "stems-presets" : "vocal";
  const expected = scope.dubs.filter((dub) => dub.distribution === "alist" && (!kind || dub.mediaKind === kind));
  expect(scope.feed).toHaveBeenLastCalledWith(expect.objectContaining({
    dubs: expected, packs: scope.packs.filter((pack) => pack.distribution === "alist" && (!kind || pack.kind === kind)),
    aListOnly: true, showDistributionFilter: false,
  }));
  expect(scope.search).toHaveBeenLastCalledWith("", expect.anything(), true, "alist", kind);
});

it("removes A-List discovery links and shows the access guidance when approval is revoked", () => {
  scope.approved = true;
  window.history.replaceState(null, "", "/#alist-dubs");
  const app = render(<App />);
  expect(screen.getByRole("link", { name: /^A List Dubs/, current: "page" })).toBeVisible();
  scope.approved = false;
  app.rerender(<App />);
  expect(screen.queryByRole("button", { name: "A List menu" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /^(All A List Releases|A List Dubs|A List Stems\/Presets|A List Vocals)/ })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "A List access" })).toBeVisible();
});

it.each(["dub", "stems-presets", "vocal"] as const)("keeps Worldwide %s discovery separate from A-List regardless of artist badge", (kind) => {
  scope.approved = true;
  const worldwide = { ...savedDub, id: "worldwide", mediaKind: kind, distribution: "worldwide" as const, artistAListApproved: true };
  scope.dubs = [worldwide, { ...worldwide, id: "exclusive", distribution: "alist", artistAListApproved: false }];
  scope.packs = scope.dubs.map((dub) => ({
    id: `pack-${dub.id}`, title: dub.id, kind, status: "published", distribution: dub.distribution ?? "worldwide",
    description: "", licence: "", aListPublic: false, ownerUsername: "amber", ownerDisplayName: "Amber",
    items: [{ dub }], totalBytes: 0, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt,
  }));
  window.history.replaceState(null, "", kind === "stems-presets" ? "/#stems-presets-vault" : `/#${kind}s`);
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
  fireEvent.click(screen.getByRole("button", { name: "+ Upload" }));
  fireEvent.click(screen.getByRole("button", { name: "Dubs", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Publish test dub" }));
  await waitFor(() => expect(window.location.hash).toBe("#my-dubs"));
  expect(screen.queryByRole("region", { name: "A List access" })).not.toBeInTheDocument();
});

it("unions downloaded and liked vault membership, retaining real dates and pruning unlike/access changes", () => {
  const liked = { ...savedDub, id: "liked", title: "Liked Only" };
  scope.dubs = [savedDub, liked, { ...savedDub, id: "other", title: "Not Saved" }, { ...savedDub, id: "stems-presets", mediaKind: "stems-presets", title: "Saved Sample" }];
  scope.library = [{ dub: savedDub, downloadedAt: "2026-11-02T12:00:00Z" }, { dub: savedDub, downloadedAt: "2026-11-03T12:00:00Z" }];
  scope.likes = new Set(["dub", "liked", "stems-presets", "inaccessible"]);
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

it.each(["stems-presets", "vocal"] as const)("opens saved %s media in its own vault", (mediaKind) => {
  const track = { ...savedDub, mediaKind };
  scope.dubs = [track]; scope.likes = new Set([track.id]);
  window.history.replaceState(null, "", `/#my-${mediaKind}-vault`);
  render(<App />);
  expect(screen.getByRole("heading", { name: `My ${mediaKind === "stems-presets" ? "Stems/Presets" : "Vocal"} Vault` })).toBeVisible();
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

it("closes the upload editor on navigation and opens a fresh picker", async () => {
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Upload a dub" }));
  const editor = screen.getByRole("button", { name: "Publish test dub" });
  const page = editor.closest("dialog")!;
  expect(page.querySelector(".editor-page__heading button")).toBeNull();
  expect(screen.queryByRole("button", { name: "Minimize upload" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Vocals menu" }));
  fireEvent.click(screen.getByRole("link", { name: "Vocal Vault" }));
  await waitFor(() => expect(window.location.hash).toBe("#vocals"));
  expect(editor).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Open Amber" })).toBeVisible();
  expect(screen.queryByRole("button", { name: /Resume (upload|editor)/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "+ Upload" }));
  expect(screen.getByRole("dialog", { name: "Upload" })).toBeVisible();
  expect(editor).not.toBeInTheDocument();
});

it("replaces a Stems page directly with Add Dub and closes it on navigation", () => {
  window.history.replaceState(null, "", "/#dubs");
  render(<App />);
  const choose = (name: string) => {
    fireEvent.click(screen.getByRole("button", { name: "+ Upload" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Upload" })).getByRole("button", { name }));
  };
  choose("Stems/Presets");
  const stems = screen.getByRole("dialog", { name: "Add Stems/Presets" });
  choose("Dubs");
  expect(stems).not.toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Add Dub" })).toBeVisible();
  choose("Stems/Presets");
  fireEvent.click(screen.getByRole("button", { name: "Vocals menu" }));
  fireEvent.click(screen.getByRole("link", { name: "Vocal Vault" }));
  expect(screen.queryByRole("dialog", { name: "Add Stems/Presets" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Upload vocals" }));
  expect(screen.getByRole("dialog", { name: "Add Vocal" })).toBeVisible();
});
