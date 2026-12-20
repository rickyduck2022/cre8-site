import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { LatestDubsTemplate } from "./LatestDubsTemplate";
import type { Dub } from "../communityTypes";
import type { DubPack } from "../../organisms/DubPackCard/DubPackCard";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import { createEmptyDubSearchFilters } from "../../organisms/DubSearch/DubSearch";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const dub: Dub = {
  id: "owned", title: "My Dub", artist: "Amber", uploader: "amber",
  uploaderDisplayName: "Amber", uploadedAt: "2026-11-01T12:00:00.000Z", bpm: 174,
  genre: "Jungle", duration: "03:30", likes: 0, downloads: 0,
  artwork: "whitelabel", message: "Fresh dub",
};

describe("LatestDubsTemplate ownership controls", () => {
  it("appends one batch when the end comes into view without replacing existing cards", () => {
    let notifyIntersection: IntersectionObserverCallback | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) { notifyIntersection = callback; }
      observe() {}
      disconnect() { disconnect(); }
    });
    const dubs = Array.from({ length: 12 }, (_, index) => ({ ...dub, id: `release-${index}`, title: `Release ${index}` }));
    render(<LatestDubsTemplate dubs={dubs} likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()} />);
    const first = screen.getAllByRole("region", { name: /^Audio player:/ })[0];
    expect(screen.getByText("Showing 5 of 12 releases")).toBeVisible();
    expect(notifyIntersection).toBeDefined();
    const intersect = () => notifyIntersection?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    act(() => { intersect(); intersect(); });
    expect(screen.getByText("Showing 10 of 12 releases")).toBeVisible();
    expect(screen.getAllByRole("region", { name: /^Audio player:/ })[0]).toBe(first);
    act(intersect);
    expect(screen.getByText("Showing 12 of 12 releases")).toBeVisible();
    expect(disconnect).toHaveBeenCalled();
  });

  const second = { ...dub, id: "two", title: "Closing Dub" };
  const pack: DubPack = {
    id: "pack", title: "Night Sessions", description: "", kind: "dub", status: "published",
    distribution: "worldwide", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
    items: [{ dub }, { dub: second }], createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt, totalBytes: 1200,
  };
  const packProps = {
    likedDubIds: new Set<string>(), nowPlayingId: null, isPlaying: false,
    onDownload: vi.fn(), onOpenProfile: vi.fn(), onPlay: vi.fn(), onPlayPack: vi.fn(), onOpenPack: vi.fn(),
  };
  it("includes A List Stems/Presets Bundles containing only vocals without leaking other pack scopes", () => {
    const vocal = { ...dub, mediaKind: "vocal" as const, distribution: "alist" as const };
    const release = { ...pack, kind: "stems-presets" as const, distribution: "alist" as const, items: [{ dub: vocal }] };
    const view = render(<LatestDubsTemplate {...packProps} aListOnly mediaKind="stems-presets" dubs={[]} packs={[
      release, { ...release, id: "public", title: "Not A List", distribution: "worldwide" },
      { ...release, id: "vocals", title: "Vocal Only Pack", kind: "vocal" },
    ]} />);
    expect(screen.getByRole("article", { name: "Stems/Presets Bundle: Night Sessions" })).toBeVisible();
    expect(screen.queryByRole("article", { name: /Not A List|Vocal Only Pack/ })).not.toBeInTheDocument();
    view.rerender(<LatestDubsTemplate {...packProps} aListOnly mediaKind="stems-presets" query="missing" dubs={[]} packs={[release]} />);
    expect(screen.queryByRole("article", { name: "Stems/Presets Bundle: Night Sessions" })).not.toBeInTheDocument();
  });
  it("mixes A List files and packs without duplicate members or worldwide releases", () => {
    const member = { ...dub, distribution: "alist" as const };
    const single = { ...member, id: "single", title: "Standalone Release" };
    render(<LatestDubsTemplate {...packProps} aListOnly dubs={[member, single, { ...dub, id: "public", title: "Worldwide" }]}
      packs={[{ ...pack, distribution: "alist", items: [{ dub: member }] }]} />);
    expect(screen.getByRole("article", { name: "Dub Pack: Night Sessions" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Audio player: Standalone Release" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Audio player: Worldwide" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("region", { name: "Audio player: My Dub" })).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Audio player: My Dub" }).closest(".dub-pack-card")).not.toBeNull();
  });
  it("distinguishes standalone file playback from pack playback callbacks", () => {
    const onPlaySingle = vi.fn();
    const onPlay = vi.fn();
    const playable = { ...dub, audioUrl: "/audio/check" };
    const standalone = { ...playable, id: "single", title: "Standalone" };
    render(<LatestDubsTemplate {...packProps} onPlay={onPlay} onPlaySingle={onPlaySingle} mediaKind="dub"
      dubs={[playable, standalone]} packs={[{ ...pack, items: [{ dub: playable }] }]} />);
    fireEvent.click(within(screen.getByRole("region", { name: "Audio player: Standalone" })).getByRole("button", { name: "Play", exact: true }));
    expect(onPlaySingle).toHaveBeenCalledWith(standalone);
    expect(onPlay).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Show playlist", exact: true }));
    fireEvent.click(screen.getAllByRole("button", { name: "Play", exact: true }).at(-1)!);
    expect(onPlay).toHaveBeenCalledWith(playable);
    expect(onPlaySingle).toHaveBeenCalledTimes(1);
  });
  it.each(["dub", "stems-presets", "vocal"] as const)("keeps %s mobile search compact, accessible and stateful", (kind) => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    function Vault() {
      const [query, setQuery] = useState("");
      const [filters, setFilters] = useState(createEmptyDubSearchFilters);
      return <LatestDubsTemplate {...packProps} compactHeader mediaKind={kind} dubs={[dub, second]} packs={[{ ...pack, kind }]}
        query={query} onQueryChange={setQuery} filters={filters} onFiltersChange={setFilters} quickTags={["Jungle"]} searchError="Search unavailable" />;
    }
    render(<Vault />);
    const toggle = screen.getByRole("button", { name: "Search and filters" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Quick styles · match any" })).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Search unavailable");
    expect(screen.queryByRole("tablist", { name: /view/ })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByRole("group", { name: "Quick styles · match any" })).toBeVisible();
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "Night" } });
    expect(toggle).toHaveAccessibleName("Search and filters, 1 active");
    fireEvent.click(screen.getByRole("button", { name: "Filters", exact: true }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Private" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(toggle).toHaveAccessibleName("Search and filters, 2 active");
    fireEvent.click(toggle);
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Quick styles · match any" })).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Search unavailable");
    fireEvent.click(toggle);
    expect(screen.getByRole("searchbox")).toHaveValue("Night");
    expect(screen.getByRole("button", { name: "Filters, 1 active", exact: true })).toBeVisible();
    expect(screen.queryByRole("tablist", { name: /view/ })).not.toBeInTheDocument();
  });
  it.each(["dub", "stems-presets"] as const)("places %s search in the mobile header without single/pack tabs", (kind) => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const header = document.createElement("div");
    document.body.append(header);
    const { container } = render(<CollectionHeaderContext.Provider value={header}>
      <LatestDubsTemplate {...packProps} mediaKind={kind} compactHeader dubs={[dub, second]} packs={[{ ...pack, kind }]} />
    </CollectionHeaderContext.Provider>);
    const toggle = within(header).getByRole("button", { name: "Search and filters" });
    expect(within(header).queryByRole("tablist", { name: /view/ })).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(container).getByRole("region", { name: "Community uploads" })).toBeVisible();
    fireEvent.click(toggle);
    expect(within(header).getByRole("searchbox")).toBeVisible();
    header.remove();
  });
  it.each(["dub", "stems-presets"] as const)("shows mixed %s releases without type tabs or changing pack queues", (kind) => {
    const play = vi.fn();
    const single = { ...dub, id: "single", title: "Standalone" };
    const release = { ...pack, kind: "stems-presets" as const };
    const { rerender } = render(<LatestDubsTemplate {...packProps} mediaKind={kind} dubs={[dub, second, single].map((track) => ({ ...track, mediaKind: kind }))}
      packs={[{ ...pack, kind }, { ...release, id: "draft", status: "draft" }]} onPlayPack={play} />);
    const feed = screen.getByRole("region", { name: "Community uploads" });
    expect(screen.queryByRole("tablist", { name: "Dub Vault view" })).not.toBeInTheDocument();
    expect(within(feed).getAllByRole("article")).toHaveLength(2);
    expect(within(feed).getByRole("button", { name: kind === "stems-presets" ? /^Open bundle: .+$/ : /^Open pack: .+$/ })).toBeVisible();
    expect(within(feed).getByRole("region", { name: "Audio player: Standalone" })).toBeVisible();
    expect(within(feed).getByRole("region", { name: "Audio player: My Dub" })).toBeVisible();
    expect(within(feed).queryByRole("button", { name: "Play all" })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("article", { name: `${kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack"}: Night Sessions` }))
      .getByRole("button", { name: "Play", exact: true }));
    expect(play).toHaveBeenCalledWith(pack.items.map(({ dub }) => dub), pack.id);
    rerender(<LatestDubsTemplate {...packProps} mediaKind={kind} dubs={[{ ...single, mediaKind: kind }]} packs={[{ ...pack, kind }]} queryAlreadyFiltered />);
    expect(within(feed).getByRole("article", { name: `${kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack"}: Night Sessions` })).toBeVisible();
    expect(within(feed).getByRole("region", { name: "Audio player: Standalone" })).toBeVisible();
  });

  it("finds a pack by title in the combined list and preserves a matching subset in its playlist", () => {
    const { rerender } = render(<LatestDubsTemplate {...packProps} mediaKind="dub" dubs={[dub, second]} packs={[pack]} query="Night Sessions" />);
    expect(screen.getByRole("article", { name: "Dub Pack: Night Sessions" })).toBeVisible();
    rerender(<LatestDubsTemplate {...packProps} mediaKind="dub" dubs={[second]} packs={[pack]} queryAlreadyFiltered query="Closing" />);
    fireEvent.click(screen.getByRole("button", { name: "Show playlist" }));
    expect(screen.getByText(/1 track matches your filters/)).toBeVisible();
    expect(screen.queryByRole("article", { name: "My Dub" })).not.toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Closing Dub" })).toBeVisible();
  });

  it("groups pack members into one expandable release before pagination without duplicate standalone cards", () => {
    const standalone = { ...dub, id: "single", title: "Standalone" };
    render(<LatestDubsTemplate {...packProps} dubs={[dub, second, standalone]} packs={[pack]} />);
    const feed = screen.getByRole("region", { name: "Community uploads" });
    expect(within(feed).getAllByRole("article")).toHaveLength(2);
    expect(within(feed).getByRole("article", { name: "Dub Pack: Night Sessions" })).toBeVisible();
    expect(within(feed).getByRole("region", { name: "Audio player: Standalone" })).toBeVisible();
    const packCard = within(feed).getByRole("article", { name: "Dub Pack: Night Sessions" });
    expect(packCard).toContainElement(within(feed).getByRole("region", { name: "Audio player: My Dub" }));
    expect(within(feed).queryByRole("article", { name: "My Dub" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show playlist" }));
    expect(within(feed).getByRole("article", { name: "My Dub" })).toBeVisible();
    expect(within(feed).getByRole("article", { name: "Closing Dub" })).toBeVisible();
  });

  it("preserves filtered tracks, multiple-pack membership and standalone crate behavior", () => {
    const { rerender } = render(<LatestDubsTemplate {...packProps} dubs={[second]} packs={[pack, { ...pack, id: "other", title: "Other release" }]} query="Closing" queryAlreadyFiltered />);
    const feed = screen.getByRole("region", { name: "Community uploads" });
    expect(within(feed).getAllByRole("article")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Show playlist" })[0]);
    expect(screen.getByText(/1 track matches your filters/)).toBeVisible();
    expect(within(feed).queryByRole("article", { name: "My Dub" })).not.toBeInTheDocument();
    rerender(<LatestDubsTemplate {...packProps} dubs={[dub, second]} packs={[pack]} crateId="crate" />);
    expect(within(feed).queryByRole("article", { name: "Dub Pack: Night Sessions" })).not.toBeInTheDocument();
    expect(within(feed).getAllByRole("region", { name: /^Audio player:/ })).toHaveLength(2);
  });

  it("finds published packs by title without exposing draft pack metadata", () => {
    const { rerender } = render(<LatestDubsTemplate {...packProps} dubs={[dub, second]} packs={[pack]} query="Night Sessions" />);
    expect(screen.getByRole("article", { name: "Dub Pack: Night Sessions" })).toBeVisible();
    rerender(<LatestDubsTemplate {...packProps} dubs={[dub, second]} packs={[{ ...pack, status: "draft" }]} query="Night Sessions" />);
    expect(screen.queryByRole("article", { name: "Dub Pack: Night Sessions" })).not.toBeInTheDocument();
    expect(screen.getByText("No dubs found")).toBeVisible();
  });

  it("paginates releases rather than splitting a pack's tracks across feed pages", () => {
    const tracks = Array.from({ length: 7 }, (_, index) => ({ ...dub, id: `track-${index}`, title: `Track ${index}` }));
    const standalone = { ...dub, id: "standalone", title: "Standalone" };
    render(<LatestDubsTemplate {...packProps} dubs={[...tracks, standalone]} packs={[{ ...pack, items: tracks.map((dub) => ({ dub })) }]} />);
    const feed = screen.getByRole("region", { name: "Community uploads" });
    expect(within(feed).getByRole("article", { name: "Dub Pack: Night Sessions" })).toBeVisible();
    expect(within(feed).getByRole("region", { name: "Audio player: Standalone" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Releases pagination" })).not.toBeInTheDocument();
  });

  it("shows a loading indicator in place of stale results and pagination while searching", () => {
    const props = {
      dubs: [dub], likedDubIds: new Set<string>(), nowPlayingId: null, isPlaying: false,
      onDownload: vi.fn(), onOpenProfile: vi.fn(), onPlay: vi.fn(),
    };
    const { rerender } = render(<LatestDubsTemplate {...props} isSearching />);
    const feed = screen.getByRole("region", { name: "Community uploads" });
    expect(within(feed).getByRole("status")).toHaveTextContent("Searching releases");
    expect(feed.querySelector(".button__spinner")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Audio player: My Dub" })).not.toBeInTheDocument();
    expect(screen.queryByText("No dubs found")).not.toBeInTheDocument();
    rerender(<LatestDubsTemplate {...props} isSearching={false} />);
    expect(within(feed).queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Audio player: My Dub" })).toBeVisible();
  });

  it("keeps A-List priority while appending releases and resets the batch on sort", () => {
    const dubs: Dub[] = [
      { ...dub, id: "public", title: "Public", distribution: "worldwide", uploadedAt: "2026-11-08T12:00:00Z", likes: 100 },
      { ...dub, id: "a1", title: "A1", distribution: "alist", uploadedAt: "2026-11-01T12:00:00Z", likes: 2 },
      { ...dub, id: "a2", title: "A2", distribution: "alist", uploadedAt: "2026-11-02T12:00:00Z", likes: 1 },
      ...[3, 4, 5, 6].map((n): Dub => ({ ...dub, id: `a${n}`, title: `A${n}`, distribution: "alist", uploadedAt: `2026-10-${20 + n}T12:00:00Z`, likes: 0 })),
    ];
    const { rerender } = render(<LatestDubsTemplate
      dubs={dubs} prioritizeAList likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
    />);
    const titles = () => within(screen.getByRole("region", { name: "Community uploads" }))
      .getAllByRole("region", { name: /^Audio player:/ }).map((region) => region.getAttribute("aria-label"));
    expect(titles()).toEqual(["Audio player: A2", "Audio player: A1", "Audio player: A6", "Audio player: A5", "Audio player: A4"]);
    expect(screen.getByText(/A-List dubs appear first/)).toBeVisible();
    const initial = titles();
    fireEvent.click(screen.getByRole("button", { name: "Load more releases" }));
    expect(titles()).toEqual([...initial, "Audio player: A3", "Audio player: Public"]);
    expect(screen.queryByRole("button", { name: "Load more releases" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Most liked" }));
    expect(titles().slice(0, 2)).toEqual(["Audio player: A1", "Audio player: A2"]);
    expect(titles()).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Load more releases" }));
    expect(titles().at(-1)).toBe("Audio player: Public");
    rerender(<LatestDubsTemplate
      dubs={dubs} likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
    />);
    expect(titles()[0]).toBe("Audio player: Public");
  });

  it("does not discard matches already filtered by the server", () => {
    render(<LatestDubsTemplate
      dubs={[{ ...dub, distribution: "alist", message: "rare description" }]} query="rare description" queryAlreadyFiltered prioritizeAList
      likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
    />);
    expect(screen.getByRole("region", { name: "Audio player: My Dub" })).toBeVisible();
  });

  it("keeps the priority explanation outside the toolbar and puts the only sort control next to styles below search", () => {
    render(<LatestDubsTemplate
      dubs={[{ ...dub, distribution: "alist" }]} prioritizeAList quickTags={["Jungle"]}
      likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
    />);
    const priority = screen.getByText(/A-List dubs appear first/);
    const sort = screen.getByRole("tablist", { name: "Sort dubs" });
    const search = screen.getByRole("region", { name: "Search dubs" });
    expect(priority.closest(".dub-search-toolbar")).toBeNull();
    expect(sort.closest(".dub-search-toolbar")).toBe(search.closest(".dub-search-toolbar"));
    const query = within(search).getByRole("searchbox");
    const styles = within(search).getByRole("group", { name: /Quick styles/ });
    expect(query.compareDocumentPosition(sort) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sort.parentElement).toBe(styles.parentElement);
    expect(screen.queryByRole("combobox", { name: "Sort uploads" })).not.toBeInTheDocument();
  });

  it("shares a feed dub through the friend-sharing action", () => {
    const onShareWithFriend = vi.fn();
    render(<LatestDubsTemplate
      dubs={[dub]} likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
      currentUsername="meladee" onShareWithFriend={onShareWithFriend}
    />);
    fireEvent.click(screen.getByRole("button", { name: "Share My Dub" }));
    expect(onShareWithFriend).toHaveBeenCalledWith(dub);
  });

  it("can show a compact music-first heading without the rotation introduction", () => {
    render(<LatestDubsTemplate
      dubs={[dub]}
      likedDubIds={new Set()}
      nowPlayingId={null}
      isPlaying={false}
      onDownload={vi.fn()}
      onOpenProfile={vi.fn()}
      onPlay={vi.fn()}
      showIntro={false}
      feedName="The Dub Vault"
    />);
    expect(screen.getByRole("heading", { name: "The Dub Vault" })).toBeInTheDocument();
    expect(screen.queryByText("YOUR COMMUNITY, IN ROTATION")).not.toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Sort dubs" })).toBeInTheDocument();
  });

  it.each([["dub", "Upload a dub"], ["vocal", "Upload vocals"]] as const)("shows a %s page upload beside the heading with its media accent", (kind, label) => {
    const onUpload = vi.fn();
    render(<LatestDubsTemplate
      dubs={[dub]} mediaKind={kind} compactHeader
      likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()} onUpload={onUpload}
    />);
    const button = screen.getByRole("button", { name: label });
    expect(button).toHaveAttribute("data-action-domain", "general");
    expect(button.closest(".vault-collection-heading")).not.toBeNull();
    fireEvent.click(button);
    expect(onUpload).toHaveBeenCalledOnce();
  });

  it.each([["dub", "general"], ["vocal", "general"]] as const)("shows an Add pack action beside the %s page upload", (kind, domain) => {
    const onUploadPack = vi.fn();
    render(<LatestDubsTemplate
      dubs={[dub]} mediaKind={kind} compactHeader
      likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()} onUploadPack={onUploadPack}
    />);
    const button = screen.getByRole("button", { name: "Add pack" });
    expect(button).toHaveAttribute("data-action-domain", domain);
    expect(button).toHaveClass("button--primary");
    fireEvent.click(button);
    expect(onUploadPack).toHaveBeenCalledOnce();
  });

  it("renders no Add pack without a pack handler", () => {
    render(<LatestDubsTemplate
      dubs={[dub]} mediaKind="dub" compactHeader
      likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
    />);
    expect(screen.queryByRole("button", { name: "Add pack" })).not.toBeInTheDocument();
  });

  it("renders no page upload without an upload handler", () => {
    render(<LatestDubsTemplate
      dubs={[dub]} mediaKind="dub" compactHeader
      likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
    />);
    expect(screen.queryByRole("button", { name: /Upload a dub|Upload vocals/ })).not.toBeInTheDocument();
  });

  it("offers a compact archive heading while retaining the sorting explanation for assistive technology", () => {
    render(<LatestDubsTemplate
      dubs={[{ ...dub, distribution: "alist" }]} prioritizeAList compactHeader
      likedDubIds={new Set()} nowPlayingId={null} isPlaying={false}
      onDownload={vi.fn()} onOpenProfile={vi.fn()} onPlay={vi.fn()}
    />);
    expect(screen.getByRole("heading", { name: "Dub Vault" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Dub Vault" })).not.toHaveClass("sr-only");
    expect(screen.getByText("Community archive")).toBeVisible();
    expect(screen.getByText("Browse · Play · Collect")).toBeVisible();
    expect(screen.queryByText("YOUR COMMUNITY, IN ROTATION")).not.toBeInTheDocument();
    expect(screen.getByText(/A-List dubs appear first/)).toHaveClass("sr-only");
    expect(screen.getByRole("tablist", { name: "Sort dubs" })).toHaveAccessibleDescription(/A-List dubs appear first/);
    expect(screen.getByRole("region", { name: "Audio player: My Dub" })).toBeVisible();
  });

  it("shows the playing indicator only on the active dub card", () => {
    const otherDub = { ...dub, id: "other", title: "Other Dub", uploader: "someone-else" };
    const props = {
      dubs: [dub, otherDub], likedDubIds: new Set<string>(), onDownload: vi.fn(),
      onOpenProfile: vi.fn(), onPlay: vi.fn(),
    };
    const { rerender } = render(<LatestDubsTemplate {...props} nowPlayingId={dub.id} isPlaying />);
    const first = screen.getByRole("region", { name: "Audio player: My Dub" });
    const second = screen.getByRole("region", { name: "Audio player: Other Dub" });
    expect(within(first).getByRole("status", { name: "Now playing" })).toBeVisible();
    expect(within(second).queryByRole("status", { name: "Now playing" })).not.toBeInTheDocument();

    rerender(<LatestDubsTemplate {...props} nowPlayingId={otherDub.id} isPlaying />);
    expect(within(first).queryByRole("status", { name: "Now playing" })).not.toBeInTheDocument();
    expect(within(second).getByRole("status", { name: "Now playing" })).toBeVisible();

    rerender(<LatestDubsTemplate {...props} nowPlayingId={otherDub.id} isPlaying={false} />);
    expect(screen.queryByRole("status", { name: "Now playing" })).not.toBeInTheDocument();
  });

  it("shows edit and delete controls for the current user's tracks only", () => {
    const onEditDub = vi.fn();
    const onDeleteDub = vi.fn();
    const otherDub = { ...dub, id: "other", title: "Other Dub", uploader: "someone-else" };
    render(<LatestDubsTemplate
      dubs={[dub, otherDub]}
      likedDubIds={new Set()}
      nowPlayingId={null}
      isPlaying={false}
      onDownload={vi.fn()}
      onOpenProfile={vi.fn()}
      onPlay={vi.fn()}
      currentUsername="amber"
      onEditDub={onEditDub}
      onDeleteDub={onDeleteDub}
    />);

    fireEvent.click(screen.getByRole("button", { name: "Actions for My Dub" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit My Dub" }));
    fireEvent.click(screen.getByRole("button", { name: "Actions for My Dub" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete My Dub" }));
    expect(onEditDub).toHaveBeenCalledWith(dub);
    expect(onDeleteDub).toHaveBeenCalledWith(dub);
    expect(screen.queryByRole("button", { name: "Actions for Other Dub" })).not.toBeInTheDocument();
  });
});
