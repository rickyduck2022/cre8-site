import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "../../../apps/web/src/app/App";
import type { Dub, DubPack } from "./types/domain";

const mocks = vi.hoisted(() => ({ community: vi.fn(), search: vi.fn(), packs: vi.fn() }));
vi.mock("../../../apps/web/src/hooks/useCommunity", () => ({ useCommunity: mocks.community }));
vi.mock("../../../apps/web/src/hooks/useDubSearch", () => ({ useDubSearch: mocks.search }));
vi.mock("../../../apps/web/src/hooks/useMemberSearch", () => ({ useMemberSearch: () => ({ members: [], isSearching: false }) }));
vi.mock("../../../apps/web/src/services/packs", async (original) => ({
  ...await original<typeof import("../../../apps/web/src/services/packs")>(), packRequest: mocks.packs,
}));
beforeAll(() => {
  HTMLDialogElement.prototype.show = function () { this.open = true; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});
const dub: Dub = { id: "dub", title: "Full Track", artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
  uploadedAt: "2026-11-10", duration: "03:00", bpm: 174, genre: "Jungle", likes: 0, downloads: 0, artwork: "", message: "",
  distribution: "worldwide", audioUrl: "/audio/dub", mediaKind: "dub" };
const sample: Dub = { ...dub, id: "stems-presets", title: "Break Slice", mediaKind: "stems-presets" };
const vocal: Dub = { ...dub, id: "vocal", title: "Vocal take", mediaKind: "vocal", genre: "Vocal" };
const standalone: Dub = { ...sample, id: "single", title: "Standalone Sample" };
const pack: DubPack = { id: "pack", title: "Night Dubs", description: "", kind: "dub", status: "published",
  distribution: "worldwide", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
  items: [{ dub }], totalBytes: 1200, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt };
function setup(hash: string, ownedPacks?: DubPack[], loadPacks?: () => Promise<{ packs: DubPack[] }>) {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  window.history.replaceState(null, "", `/${hash}`);
  mocks.search.mockReturnValue({ results: null, isSearching: false, error: null });
  mocks.community.mockReturnValue({
    loading: false, notifications: [], activeNotifications: [], unreadCount: 0,
    togglePlayback: vi.fn(), downloadDub: vi.fn(), playPack: vi.fn(), activatePackQueue: vi.fn(() => true), notify: vi.fn(),
    state: {
      member: { id: "me", username: "amber", displayName: "Amber", genre: "Jungle" },
      account: { email: null, pendingEmail: null, emailVerified: false, isArtist: true, canUpload: true, canOptOut: false },
      windowWorkspace: { version: 1, mode: "explorer", windows: [], dockWidths: {}, playerTrackId: null },
      artists: [{ id: "artist", name: "Amber" }], library: [{ dub: vocal, downloadedAt: "2026-11-12" }],
      draftDubs: [{ ...dub, id: "draft-file", title: "Work in progress", distribution: "private" }],
      dubs: [dub, sample, vocal, standalone, { ...sample, id: "private", title: "Private Sample", distribution: "private" },
        { ...sample, id: "other", title: "Other Artist Sample", uploader: "other" }],
      packs: [pack, { ...pack, id: "stems-presets-vault", title: "Break Toolkit", kind: "stems-presets", items: [{ dub: sample }] },
        { ...pack, id: "vocals", title: "Vocal release", kind: "vocal", licence: "Original productions.", items: [{ dub: vocal }] }],
      sharedDubIds: new Set(["dub", "stems-presets", "private", "vocal"]), likedDubIds: new Set(), nowPlayingId: null, queuePackId: null,
      buddies: [], suggestedMembers: [], conversations: [],
    },
  });
  mocks.packs.mockImplementation(loadPacks ?? (async () => ({ packs: ownedPacks ?? mocks.community.mock.results.at(-1)?.value.state.packs })));
  const app = render(<App />);
  return app;
}
function navigationLink(href: string, container = screen.getByRole("navigation", { name: "Main navigation" })) {
  const link = container.querySelector<HTMLAnchorElement>(`a:is(.navigation__item, .navigation__section-link)[href="${href}"]`);
  if (!link) throw new Error(`Missing navigation destination: ${href}`);
  const toggle = link.closest(".navigation__section")?.querySelector<HTMLButtonElement>(".navigation__section-toggle");
  if (toggle?.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
  expect(link).toBeVisible();
  return link;
}
function openMore() {
  fireEvent.click(screen.getByRole("button", { name: "More", exact: true }));
}
it("offers My Uploads below the media menus and filters owned files and packs by type", async () => {
  setup("#all-uploads", [pack,
    { ...pack, id: "stems-presets-vault", title: "Break Toolkit", kind: "stems-presets", items: [{ dub: sample }] },
    { ...pack, id: "vocals", title: "Vocal release", kind: "vocal", items: [{ dub: vocal }] },
    { ...pack, id: "draft", title: "Unpublished work", status: "draft", distribution: "private" },
    { ...pack, id: "received", title: "Someone else's pack", ownerUsername: "other" },
  ]);
  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  const allUploads = within(nav).getByRole("link", { name: "All Uploads", exact: true });
  expect(allUploads).toHaveAttribute("aria-current", "page");
  expect(allUploads.closest(".navigation__items")).not.toHaveClass("navigation__items--nested");
  expect(navigationLink("#stems-presets")).toHaveTextContent("Shared with you");
  expect(nav.querySelector('a[href="#samples"]')).toBeNull();
  expect(navigationLink("#my-stems-presets")).toHaveTextContent("My Uploaded Stems/Presets");
  const collection = () => screen.getByRole("region", { name: "All Uploads", exact: true });
  expect(await screen.findByRole("article", { name: "Dub Pack: Night Dubs" })).toBeVisible();
  expect(within(collection()).getByText("Private Sample", { exact: true })).toBeVisible();
  expect(within(collection()).queryByRole("region", { name: "Audio player: Full Track" })).not.toBeInTheDocument();
  expect(within(collection()).queryByText("Other Artist Sample")).not.toBeInTheDocument();
  const selectMedia = (value: string) => {
    fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
    fireEvent.change(screen.getByRole("combobox", { name: "Media type", exact: true }), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  };
  selectMedia("vocal");
  expect(within(collection()).getByRole("article", { name: "Vocal Pack: Vocal release" })).toBeVisible();
  expect(within(collection()).queryByText("Break Slice", { exact: true })).not.toBeInTheDocument();
  selectMedia("all");
  expect(screen.queryByRole("tablist", { name: "All Uploads view" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: /rows per page/ }), { target: { value: "10" } });
  expect(await screen.findByRole("article", { name: "Dub Pack: Night Dubs" })).toBeVisible();
  expect(screen.getByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).toBeVisible();
  expect(screen.getByRole("article", { name: "Vocal Pack: Vocal release" })).toBeVisible();
  expect(screen.getByRole("article", { name: "Dub Pack: Unpublished work" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Dub Pack: Someone else's pack" })).not.toBeInTheDocument();
  selectMedia("stems-presets");
  expect(await screen.findByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Dub Pack: Night Dubs" })).not.toBeInTheDocument();
  openMore();
  expect(within(screen.getByRole("dialog", { name: "Navigation" })).getByRole("link", { name: "All Uploads", exact: true })).toHaveAttribute("href", "#all-uploads");
});

it.each([
  ["#my-dubs", "Add Dub"],
  ["#my-stems-presets", "Add Stems/Presets"],
] as const)("uses the primary orange upload entry in %s", (hash, label) => {
  setup(hash);
  const upload = screen.getByRole("button", { name: label });
  expect(upload).toHaveAttribute("data-action-domain", "general");
  expect(upload).toHaveClass("button--primary");
});

it("starts the upload chooser from My Uploads", () => {
  setup("#all-uploads");
  const startUpload = screen.getByRole("button", { name: "Start an upload" });
  expect(startUpload).toHaveAttribute("data-action-domain", "general");
  expect(startUpload).toHaveClass("button--primary");
  fireEvent.click(startUpload);
  expect(screen.getByRole("dialog", { name: "Upload" })).toBeVisible();
  expect(screen.getByRole("group", { name: "Upload options" })).toBeVisible();
});

it.each([
  ["dub", "#my-dubs", "My Uploaded Dubs", dub, pack],
  ["vocal", "#my-vocals", "My Uploaded Vocals", vocal, { ...pack, id: "vocals", title: "Vocal release", kind: "vocal", items: [{ dub: vocal }] }],
] as const)("keeps owned %s releases visible during pack loading and recovery", async (kind, hash, pageTitle, member, release) => {
  const single: Dub = { ...member, id: "solo-upload", title: "Private solo upload", distribution: "private" };
  const unrelatedPack: DubPack = { ...release, id: "someone-elses-pack", title: "Shared by someone else", ownerUsername: "someone-else" };
  const draft: DubPack = { ...release, id: "my-draft", title: "Saved draft", status: "draft", distribution: "private", items: [] };
  const loadPacks = vi.fn<() => Promise<{ packs: DubPack[] }>>()
    .mockRejectedValueOnce(new Error("Pack service offline"))
    .mockResolvedValue({ packs: [release, draft, unrelatedPack] });
  const app = setup(hash, undefined, loadPacks);
  const data = mocks.community.mock.results.at(-1)?.value;
  mocks.community.mockReturnValue({ ...data, state: { ...data.state,
    packs: [...data.state.packs, unrelatedPack],
    dubs: [...data.state.dubs, single],
  } });
  app.rerender(<App />);
  const uploads = within(screen.getByRole("region", { name: pageTitle, exact: true }));
  const packLabel = kind === "dub" ? "Dub Pack" : "Vocal Pack";
  expect(uploads.getByRole("article", { name: `${packLabel}: ${release.title}` })).toBeVisible();
  expect(uploads.getByText(single.title, { exact: true })).toBeVisible();
  expect(uploads.queryByText(`Statistics for ${member.title}`)).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByText(/full pack list could not be loaded: Pack service offline/)).toBeVisible());
  expect(uploads.getByRole("article", { name: `${packLabel}: ${release.title}` })).toBeVisible();
  expect(uploads.queryByText(unrelatedPack.title)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry loading packs" }));
  expect(await uploads.findByRole("article", { name: `${packLabel}: ${draft.title}` })).toBeVisible();
  expect(uploads.getAllByRole("article", { name: `${packLabel}: ${release.title}` })).toHaveLength(1);
});

it("shows every accessible media type in Full Library without treating tracks as downloads", () => {
  setup("#full-library");
  expect(screen.getByRole("heading", { name: "Full Library" })).toBeVisible();
  fireEvent.change(screen.getByRole("combobox", { name: "Library releases rows per page" }), { target: { value: "10" } });
  const list = screen.getByRole("list", { name: "Library releases" });
  for (const title of ["Full Track", "Break Slice", "Vocal take", "Private Sample", "Other Artist Sample", "Work in progress"]) {
    expect(within(list).getByRole("region", { name: `Audio player: ${title}` })).toBeVisible();
  }
  expect(within(list).queryByText(/^Downloaded /)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
  fireEvent.change(screen.getByRole("combobox", { name: "Media type" }), { target: { value: "vocal" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  expect(within(list).getByRole("region", { name: "Audio player: Vocal take" })).toBeVisible();
  expect(within(list).queryByRole("region", { name: "Audio player: Full Track" })).not.toBeInTheDocument();
  expect(within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("link", { name: "Full Library" })).toHaveAttribute("aria-current", "page");
  openMore();
  expect(within(screen.getByRole("dialog", { name: "Navigation" })).getByRole("link", { name: "Full Library" })).toHaveAttribute("href", "#full-library");
});

it("opens owned packs in a normal window and plays the exact pack queue from My Uploads", async () => {
  setup("#all-uploads");
  const community = mocks.community.mock.results.at(-1)!.value;
  const row = await screen.findByRole("article", { name: "Dub Pack: Night Dubs" });
  fireEvent.click(within(row).getByRole("button", { name: "More actions for Night Dubs" }));
  const card = await screen.findByRole("article", { name: "Dub Pack: Night Dubs" });
  fireEvent.click(within(card).getByRole("button", { name: "Play pack" }));
  expect(community.activatePackQueue).toHaveBeenCalledWith([dub], pack.id);
  expect(community.playPack).toHaveBeenCalledWith([dub], pack.id);
  fireEvent.click(within(card).getByRole("button", { name: /^Open pack: .+$/ }));
  const opened = await screen.findByRole("dialog", { name: "Dub Pack: Night Dubs" });
  expect(within(opened).getByRole("region", { name: "Night Dubs player" })).toBeVisible();
  expect(within(opened).queryByLabelText("Pack title")).not.toBeInTheDocument();
});

it("offers Vocal Vault, owned vocals, received vocals, uploads and Library without leaking into other vaults", () => {
  setup("#vocals");
  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  const link = navigationLink("#vocals");
  expect(link).toHaveClass("media-kind--vocal");
  expect(link).toHaveTextContent("1");
  expect(screen.getByRole("heading", { name: "Vocal Vault" })).toBeVisible();
  expect(screen.getByRole("region", { name: "Audio player: Vocal take" })).toHaveClass("media-kind--vocal");
  expect(screen.queryByText("Break Slice", { exact: true })).not.toBeInTheDocument();
  expect(mocks.search.mock.lastCall?.at(-1)).toBe("vocal");
  expect(screen.getByRole("article", { name: "Vocal Pack: Vocal release" })).toBeVisible();
  fireEvent.click(navigationLink("#my-vocals"));
  expect(screen.getByRole("region", { name: "My Uploaded Vocals", exact: true })).toHaveTextContent("Vocal take");
  const addVocal = screen.getByRole("button", { name: "Add Vocal", exact: true });
  expect(addVocal).toHaveAttribute("data-action-domain", "general");
  expect(addVocal).toHaveClass("button--primary");
  fireEvent.click(addVocal);
  expect(screen.getByRole("dialog", { name: "Add Vocal", exact: true })).toBeVisible();
  expect(screen.queryByRole("combobox", { name: "Media type" })).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("dialog", { name: "Add Vocal" })).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog", { name: "Add Vocal" })).toBeNull();
  fireEvent.click(navigationLink("#shared-vocals"));
  expect(screen.getByRole("list", { name: "Vocals shared with me" })).toHaveTextContent("Vocal take");
  expect(screen.getByRole("searchbox", { name: "Search vocals, artists, tags, or genres" })).toBeVisible();
  fireEvent.click(navigationLink("#my-vocal-vault"));
  expect(screen.getByRole("region", { name: "Audio player: Vocal take" })).toHaveClass("media-kind--vocal");
  openMore();
  expect(navigationLink("#vocals", screen.getByRole("dialog", { name: "Navigation" }))).toHaveAttribute("href", "#vocals");
});

it("filters owned packs by the same member's metadata, includes empty private drafts by default and clears empty results", async () => {
  const tagged = { ...sample, tags: ["Jungle"], bitrateKbps: 128 };
  const untagged = { ...vocal, tags: ["Vocal"], bitrateKbps: 320 };
  setup("#all-uploads", [
    { ...pack, id: "split", title: "Split criteria", items: [{ dub: tagged }, { dub: untagged }] },
    { ...pack, id: "match", title: "Matching draft", status: "draft", distribution: "private", items: [{ dub: { ...tagged, bitrateKbps: 320 } }] },
    { ...pack, id: "empty", title: "Empty draft", status: "draft", distribution: "private", items: [] },
    { ...pack, id: "other", title: "Other owner", ownerUsername: "someone-else" },
  ]);
  await screen.findByRole("combobox", { name: /rows per page/ });
  fireEvent.change(screen.getByRole("combobox", { name: /rows per page/ }), { target: { value: "10" } });
  expect(await screen.findByRole("article", { name: "Dub Pack: Empty draft" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Dub Pack: Other owner" })).not.toBeInTheDocument();
  expect(await screen.findByText("6 releases found")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Filters", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Jungle", exact: true }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Minimum Bitrate" }), { target: { value: "300" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  expect(await screen.findByRole("article", { name: "Dub Pack: Matching draft" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Dub Pack: Split criteria" })).not.toBeInTheDocument();
  expect(screen.queryByRole("article", { name: "Dub Pack: Empty draft" })).not.toBeInTheDocument();
  expect(await screen.findByText("1 release found")).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search your uploads" }), { target: { value: "missing" } });
  expect(await screen.findByText("No releases found")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Show all releases" }));
  expect(await screen.findByRole("article", { name: "Dub Pack: Empty draft" })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "Search your uploads" })).toHaveValue("");
});

it("separates the two vaults, navigation counts, cards and search domains", () => {
  setup("#dubs");
  let feed = screen.getByRole("region", { name: "Community uploads" });
  expect(within(feed).getByText("Full Track", { exact: true })).toBeVisible();
  expect(within(feed).queryByText("Break Toolkit")).not.toBeInTheDocument();
  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  expect(navigationLink("#dubs")).toHaveTextContent("1");
  expect(nav.querySelector('a[href="#samples"]')).toBeNull();
  cleanup();
  setup("#samples");
  expect(window.location.hash).toBe("#samples");
  expect(screen.getByRole("heading", { name: "Stems/Presets Vault" })).toBeInTheDocument();
  feed = screen.getByRole("region", { name: "Community uploads" });
  expect(within(feed).getByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).toBeVisible();
  expect(within(feed).getByRole("region", { name: "Audio player: Standalone Sample" })).toHaveClass("media-kind--stems-presets");
  expect(within(feed).queryByText("Night Dubs")).not.toBeInTheDocument();
  expect(within(feed).queryByText("Private Sample")).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("region", { name: "Search Stems/Presets" })).getByRole("button", { name: "Filters" }));
  expect(screen.getByText("3 releases found")).toBeVisible();
  expect(mocks.search.mock.lastCall?.at(-1)).toBe("stems-presets");
  fireEvent.change(screen.getByRole("searchbox", { name: "Search Stems/Presets, artists, tags, or genres" }), { target: { value: "nonexistent" } });
  expect(screen.getByText("No Stems/Presets found")).toBeVisible();
  expect(mocks.search.mock.lastCall?.[0]).toBe("nonexistent");
});

it("groups navigation and scopes Your Stems/Presets and Your Dubs to owned media and packs", async () => {
  setup("#my-stems-presets");
  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  const dubs = navigationLink("#my-dubs");
  const samples = navigationLink("#my-stems-presets");
  expect(dubs).toHaveClass("media-kind--dub");
  expect(samples).toHaveClass("media-kind--stems-presets");
  expect(dubs.closest(".navigation__section")).toHaveTextContent("DubsExplore vault");
  expect(samples.closest(".navigation__section")).toHaveTextContent("Stems/PresetsShared with you");
  expect(samples).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("heading", { name: "My Uploaded Stems/Presets" })).toBeVisible();
  let list = screen.getByRole("region", { name: "My Uploaded Stems/Presets", exact: true });
  expect(await screen.findByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).toBeVisible();
  expect(within(list).getByText("Private Sample", { exact: true })).toBeVisible();
  expect(within(list).queryByText("Full Track", { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByText("Other Artist Sample", { exact: true })).not.toBeInTheDocument();
  expect(await screen.findByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Dub Pack: Night Dubs" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search your Stems/Presets" }), { target: { value: "private" } });
  expect(within(list).queryByText("Break Slice", { exact: true })).not.toBeInTheDocument();
  fireEvent.click(navigationLink("#my-dubs"));
  expect(window.location.hash).toBe("#my-dubs");
  expect(screen.getByRole("heading", { name: "My Uploaded Dubs" })).toBeVisible();
  list = screen.getByRole("region", { name: "My Uploaded Dubs", exact: true });
  expect(await screen.findByRole("article", { name: "Dub Pack: Night Dubs" })).toBeVisible();
  expect(within(list).queryByText("Break Slice", { exact: true })).not.toBeInTheDocument();
  expect(await screen.findByRole("article", { name: "Dub Pack: Night Dubs" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).not.toBeInTheDocument();
  openMore();
  fireEvent.click(navigationLink("#my-stems-presets", screen.getByRole("dialog", { name: "Navigation" })));
  expect(window.location.hash).toBe("#my-stems-presets");
  expect(screen.getByRole("searchbox", { name: "Search your Stems/Presets" })).toHaveValue("");
});

it("groups mobile vaults in media menus and keeps private stems in More", () => {
  setup("#stems-presets");
  const primary = within(screen.getByRole("navigation", { name: "Main sections" }));
  const stems = primary.getByRole("button", { name: "Stems/Presets menu" });
  expect(stems).toHaveClass("media-kind--stems-presets");
  expect(stems).toHaveAttribute("aria-current", "page");
  fireEvent.click(primary.getByRole("button", { name: "Dubs menu" }));
  fireEvent.click(navigationLink("#dubs", screen.getByRole("dialog", { name: "Dubs" })));
  expect(window.location.hash).toBe("#dubs");
  fireEvent.click(stems);
  fireEvent.click(navigationLink("#stems-presets", screen.getByRole("dialog", { name: "Stems/Presets" })));
  expect(window.location.hash).toBe("#stems-presets");
  expect(primary.getByRole("button", { name: "Dubs menu" })).toHaveClass("media-kind--dub");
  expect(primary.queryByRole("link", { name: /^My .* Vault/ })).not.toBeInTheDocument();
  expect(primary.getByRole("button", { name: "More" })).not.toHaveAttribute("aria-current");
  openMore();
  const menu = screen.getByRole("dialog", { name: "Navigation" });
  expect(navigationLink("#my-dub-vault", menu)).toHaveTextContent("My Dub Vault");
  expect(navigationLink("#my-stems-presets", menu)).toHaveTextContent("My Uploaded Stems/Presets");
  expect(navigationLink("#stems-presets", menu)).toHaveAttribute("aria-current", "page");
  expect(menu.querySelector('a[href="#samples"], a[href="#my-stems-presets-vault"]')).toBeNull();
  fireEvent.click(navigationLink("#dubs", menu));
  expect(window.location.hash).toBe("#dubs");
  expect(mocks.search.mock.lastCall?.at(-1)).toBe("dub");
});

it("shows only received private samples and keeps search and mobile navigation working", () => {
  setup("#stems-presets");
  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  const dubs = navigationLink("#shared-with-me");
  const samples = navigationLink("#stems-presets");
  expect(dubs).toHaveTextContent("1");
  expect(samples).toHaveTextContent("Shared with you");
  expect(samples).toHaveAttribute("aria-current", "page");
  expect(dubs.closest(".navigation__section")).toHaveTextContent("My Uploaded Dubs");
  expect(samples).toHaveClass("media-kind--stems-presets");
  expect(navigationLink("#dubs")).toHaveClass("media-kind--dub");
  expect(screen.getByRole("heading", { name: "Stems/Presets shared with you", level: 1 })).toBeVisible();
  expect(screen.getByRole("region", { name: "Stems/Presets shared with you" })).toHaveTextContent("Private collaboration");
  const list = screen.getByRole("list", { name: "Stems/Presets shared with me" });
  expect(within(list).queryByText("Break Slice", { exact: true })).not.toBeInTheDocument();
  expect(within(list).getByText("Private Sample", { exact: true })).toBeVisible();
  expect(within(list).queryByText("Full Track", { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByText("Standalone Sample", { exact: true })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search Stems/Presets, artists, tags, or genres" }), { target: { value: "no match" } });
  expect(screen.getByText("No shared bundles match your filters")).toBeVisible();
  fireEvent.click(navigationLink("#shared-with-me"));
  expect(window.location.hash).toBe("#shared-with-me");
  expect(screen.getByRole("heading", { name: "Dubs shared with you" })).toBeVisible();
  expect(screen.getByRole("list", { name: "Dubs shared with me" })).toHaveTextContent("Full Track");
  expect(screen.queryByText("Private Sample", { exact: true })).not.toBeInTheDocument();
  openMore();
  fireEvent.click(navigationLink("#stems-presets", screen.getByRole("dialog", { name: "Navigation" })));
  expect(window.location.hash).toBe("#stems-presets");
  expect(screen.getByRole("searchbox", { name: "Search Stems/Presets, artists, tags, or genres" })).toHaveValue("");
});

it("renders only explicitly received pack cards in the matching shared domain", () => {
  const app = setup("#shared-with-me");
  const data = mocks.community.mock.results.at(-1)?.value;
  mocks.community.mockReturnValue({ ...data, state: { ...data.state,
    packs: data.state.packs.map((entry: DubPack) => entry.kind === "stems-presets"
      ? { ...entry, distribution: "private", items: entry.items.map(({ dub }) => ({ dub: { ...dub, distribution: "private" } })) } : entry),
    sharedPackIds: new Set(["pack", "stems-presets-vault"]) } });
  app.rerender(<App />);
  expect(screen.getByRole("article", { name: "Dub Pack: Night Dubs" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).not.toBeInTheDocument();
  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  fireEvent.click(navigationLink("#stems-presets", nav));
  expect(screen.getByRole("article", { name: "Stems/Presets Bundle: Break Toolkit" })).toBeVisible();
  expect(screen.queryByRole("article", { name: "Dub Pack: Night Dubs" })).not.toBeInTheDocument();
});
