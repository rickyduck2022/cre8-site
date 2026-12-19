import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DubPackCard, type DubPack } from "./DubPackCard";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const pack: DubPack = {
  id: "pack", title: "Night Sessions", description: "", kind: "stems-presets", status: "published",
  distribution: "worldwide", aListPublic: false, licence: "Original productions only.",
  ownerUsername: "amber", ownerDisplayName: "Amber", totalBytes: 1200, createdAt: "2026-11-10", updatedAt: "2026-11-10",
  items: ["Opening", "Closing"].map((title, index) => ({ key: "F minor", dub: {
    id: String(index), title, artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
    uploadedAt: "2026-11-10", duration: "01:00", bpm: 174, genre: "Jungle", likes: 0,
    downloads: 0, artwork: "", message: "", audioUrl: `/api/dubs/${index}/audio`,
  } })),
};
const props = {
  pack, likedDubIds: new Set<string>(), nowPlayingId: null, isPlaying: false,
  onPlay: vi.fn(), onDownload: vi.fn(), onPlayAll: vi.fn(), onOpenPack: vi.fn(),
};

it.each([true, false])("only scrolls an expanded playlist into view when auto-scroll is %s", (autoScrollPlaylist) => {
  const scroll = vi.fn();
  const previous = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = scroll;
  try {
    render(<DubPackCard {...props} autoScrollPlaylist={autoScrollPlaylist} />);
    fireEvent.click(screen.getByRole("button", { name: "Show Bundle" }));
    expect(scroll).toHaveBeenCalledTimes(autoScrollPlaylist ? 1 : 0);
    expect(screen.getByRole("list", { name: "Night Sessions playlist" })).toBeVisible();
  } finally { HTMLElement.prototype.scrollIntoView = previous; }
});

it("discloses a preset-only bundle and counts its ZIPs as files", () => {
  render(<DubPackCard {...props} pack={{ ...pack, items: [], presets: [{ id: "preset", name: "Presets.zip", bytes: 42, downloadUrl: "/preset" }] }} />);
  const toggle = screen.getByRole("button", { name: "Show Bundle" });
  expect(toggle).toHaveAccessibleDescription("1 File");
  fireEvent.click(toggle);
  expect(screen.getByRole("button", { name: "Hide Bundle" })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("list", { name: "Preset files" })).toHaveTextContent("Presets.zip");
});

it.each(["published", "draft"] as const)("renders preset ZIP cards with %s download access and no audio controls", (status) => {
  render(<DubPackCard {...props} pack={{ ...pack, status, items: [], presets: [
    { id: "preset", name: "A very long preset bundle filename.zip", bytes: 1048576, downloadUrl: "/preset.zip" },
  ] }} />);
  fireEvent.click(screen.getByRole("button", { name: "Show Bundle" }));
  const list = screen.getByRole("list", { name: "Preset files" });
  const card = within(list).getByRole("article");
  expect(card).toHaveClass("dub-card--compact", "dub-card--file", "media-kind--stems-presets");
  expect(within(card).getByText("Preset ZIP")).toBeVisible();
  expect(within(card).getByText("1.0 MB")).toBeVisible();
  expect(within(card).queryByRole("region", { name: /^Audio player:/ })).not.toBeInTheDocument();
  if (status === "published") {
    const download = within(card).getByRole("link", { name: "Download A very long preset bundle filename.zip" });
    expect(download).toHaveAttribute("href", "/preset.zip");
    expect(download).toHaveAttribute("download", "A very long preset bundle filename.zip");
  } else {
    expect(within(card).queryByRole("link")).not.toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Download A very long preset bundle filename.zip" })).toBeDisabled();
  }
});

it("marks saved and unsaved vault members without changing the pack queue", () => {
  const onPlayAll = vi.fn();
  render(<DubPackCard {...props} savedDubIds={new Set(["0"])} onPlayAll={onPlayAll} />);
  expect(screen.getByText("1 of 2 files saved in your vault. Other files are not saved automatically.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Show Bundle", exact: true }));
  const playlist = screen.getByRole("list", { name: "Night Sessions playlist" });
  const rows = within(playlist).getAllByRole("listitem");
  expect(within(rows[0]).getByText("Saved in your vault")).toBeVisible();
  expect(within(rows[1]).getByText("Not saved in your vault")).toBeVisible();
  fireEvent.click(within(screen.getByRole("group", { name: "Night Sessions playback controls" })).getByRole("button", { name: "Play", exact: true }));
  expect(onPlayAll).toHaveBeenCalledWith(pack.items.map(({ dub }) => dub), pack.id);
});

it.each(["dub", "stems-presets", "vocal"] as const)("uses secondary Open, subject player domain and orange social sharing for the %s A-List pack", (kind) => {
  const onOpenPack = vi.fn();
  const onSharePack = vi.fn();
  const release = { ...pack, kind, distribution: "alist" as const };
  render(<DubPackCard {...props} pack={release} onOpenPack={onOpenPack} onSharePack={onSharePack} onDownloadPack={vi.fn()} />);
  expect(screen.getByRole("button", { name: kind === "stems-presets" ? "Show Bundle" : "Show playlist" })).toHaveClass("button--secondary");
  const open = screen.getByRole("button", { name: kind === "stems-presets" ? "Open bundle" : "Open pack" });
  const share = screen.getByRole("button", { name: kind === "stems-presets" ? "Share bundle" : "Share pack" });
  expect(open).toHaveClass("button--secondary");
  expect(open).toHaveAttribute("data-action-domain", kind);
  expect(share).toHaveClass("button--primary");
  expect(share).toHaveAttribute("data-social", "true");
  expect(share).toHaveAttribute("data-action-domain", "general");
  expect(screen.getByRole("button", { name: "Play", exact: true })).toHaveAttribute("data-action-domain", kind);
  fireEvent.click(open);
  fireEvent.click(share);
  expect(onOpenPack).toHaveBeenCalledWith(release);
  expect(onSharePack).toHaveBeenCalledWith(release);
  const download = screen.getByRole("button", { name: kind === "stems-presets" ? "Download Bundle" : "Download Pack" });
  expect(download).toHaveClass("button--primary");
  expect(download).toHaveAttribute("data-action-domain", kind);
  expect(download.parentElement).toHaveClass("card-actions__item--last");
  expect(screen.getByRole("button", { name: kind === "stems-presets" ? "Download Bundle" : "Download Pack" }).querySelector("svg")).not.toBeNull();
  expect(screen.getByRole("button", { name: kind === "stems-presets" ? "Open bundle" : "Open pack" }).querySelector("svg")).not.toBeNull();
});

it("uses the embedded player and a visible grid of full-width actions in the grid layout", () => {
  const onEditPack = vi.fn();
  render(<DubPackCard {...props} layout="grid" currentUsername="amber" onEditPack={onEditPack} onDeletePack={vi.fn()} onDownloadPack={vi.fn()} onSharePack={vi.fn()} />);
  const article = screen.getByRole("article");
  expect(article).toHaveClass("dub-pack-card--grid");
  expect(screen.queryByRole("button", { name: "Edit pack" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete pack", exact: true })).not.toBeInTheDocument();
  const open = screen.getByRole("button", { name: "Open bundle" });
  const browsing = screen.getByRole("group", { name: "Bundle actions" });
  expect(open).toBe(within(browsing).getByRole("button", { name: "Open bundle" }));
  expect(within(browsing).getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent))
    .toEqual(["Show Bundle", "Open bundle", "Share bundle", "Download Bundle"]);
  expect(browsing.parentElement?.nextElementSibling).toHaveAttribute("hidden");
  expect(screen.getByRole("button", { name: "Share bundle" }).parentElement?.nextElementSibling)
    .toContainElement(screen.getByRole("button", { name: "Download Bundle" }));
  expect(open.closest(".card-actions")).toHaveClass("card-actions--responsive-grid");
  expect(screen.queryByRole("button", { name: "Play all" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Play pack", exact: true })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download Bundle" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Play", exact: true }));
  expect(props.onPlayAll).toHaveBeenCalledWith(pack.items.map(({ dub }) => dub), pack.id);
  fireEvent.click(screen.getByRole("button", { name: "More actions for Night Sessions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
  expect(onEditPack).toHaveBeenCalledWith(pack);
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

it.each(["list", "grid"] as const)("expands the inline playlist from the embedded player in %s cards", (layout) => {
  const { rerender } = render(<DubPackCard {...props} layout={layout} activePackId={null} />);
  expect(screen.queryByRole("list", { name: "Night Sessions playlist" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Play", exact: true }));
  expect(screen.getByRole("list", { name: "Night Sessions playlist" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Hide Bundle" })).toHaveAttribute("aria-expanded", "true");
  expect(props.onPlayAll).toHaveBeenCalledWith(pack.items.map(({ dub }) => dub), pack.id);
  rerender(<DubPackCard {...props} layout={layout} activePackId={pack.id} nowPlayingId="0" isPlaying />);
  fireEvent.click(within(screen.getByRole("group", { name: "Night Sessions playback controls" })).getByRole("button", { name: "Pause", exact: true }));
  expect(screen.getByRole("list", { name: "Night Sessions playlist" })).toBeVisible();
  expect(props.onPlay).toHaveBeenCalledWith(pack.items[0].dub);
});

it.each(["dub", "stems-presets", "vocal"] as const)("offers editing an owned %s pack without starting playback", (kind) => {
  const owned = { ...pack, kind };
  const onEditPack = vi.fn();
  const { rerender } = render(<DubPackCard {...props} pack={owned} currentUsername="amber" onEditPack={onEditPack} onDeletePack={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Edit pack" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "More actions for Night Sessions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
  expect(onEditPack).toHaveBeenCalledWith(owned);
  expect(props.onPlayAll).not.toHaveBeenCalled();
  expect(props.onOpenPack).not.toHaveBeenCalled();
  rerender(<DubPackCard {...props} pack={owned} currentUsername="other" onEditPack={onEditPack} onDeletePack={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "More actions for Night Sessions" })).not.toBeInTheDocument();
  expect(screen.queryByRole("menuitem", { name: "Edit pack" })).not.toBeInTheDocument();
  rerender(<DubPackCard {...props} pack={owned} onEditPack={onEditPack} />);
  expect(screen.queryByRole("button", { name: "More actions for Night Sessions" })).not.toBeInTheDocument();
});

it("keeps Edit pack and Delete pack reachable from the popout menu on mobile", () => {
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const width = this.classList.contains("card-actions") ? 180 : 100;
    return { width, height: 32, x: 0, y: 0, top: 0, bottom: 32, left: 0, right: width, toJSON() {} };
  });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const onEditPack = vi.fn();
  try {
    render(<DubPackCard {...props} currentUsername="amber" onEditPack={onEditPack} onDeletePack={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Edit pack" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More actions for Night Sessions" }));
    expect(screen.getByRole("menuitem", { name: "Delete pack" })).toBeVisible();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
    expect(onEditPack).toHaveBeenCalledWith(pack);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(props.onPlayAll).not.toHaveBeenCalled();
    expect(props.onOpenPack).not.toHaveBeenCalled();
  } finally {
    bounds.mockRestore();
    vi.unstubAllGlobals();
  }
});

it.each(["dub", "stems-presets", "vocal"] as const)("marks A-List %s packs independently of their contents or publication status", (kind) => {
  const { rerender } = render(<DubPackCard {...props} pack={{ ...pack, kind, distribution: "alist", aListPublic: true }} />);
  expect(screen.getByRole("article", { name: `${kind === "vocal" ? "Vocal Pack" : kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack"}: Night Sessions` }))
    .toHaveClass("dub-card--alist", `media-kind--${kind}`);
  expect(screen.queryByText("Public A-List")).not.toBeInTheDocument();
  expect(screen.getByText("A-List", { exact: true })).toHaveClass("badge--accent");
  expect(screen.getByText("A-List release")).toBeVisible();
  rerender(<DubPackCard {...props} pack={{ ...pack, kind, distribution: "alist", status: "draft", items: [] }} />);
  expect(screen.getByRole("article")).toHaveClass("dub-card--alist");
  expect(screen.getByText("A-List")).toHaveClass("badge--accent");
  rerender(<DubPackCard {...props} pack={{ ...pack, kind }} />);
  expect(screen.getByRole("article")).not.toHaveClass("dub-card--alist");
  expect(screen.getByText("Worldwide")).not.toHaveClass("badge--accent");
});

it.each(["dub", "stems-presets", "vocal"] as const)("uses %s media colors and pauses/resumes without restarting the active pack", (kind) => {
  const onActivateQueue = vi.fn(() => true);
  const { rerender } = render(<DubPackCard {...props} pack={{ ...pack, kind }} activePackId="pack" nowPlayingId="1"
    isPlaying onActivateQueue={onActivateQueue} />);
  const pause = screen.getByRole("button", { name: "Pause", exact: true });
  expect(pause.closest(".audio-player")).toHaveClass(`media-kind--${kind}`);
  fireEvent.click(pause);
  expect(props.onPlay).toHaveBeenLastCalledWith(pack.items[1].dub);
  expect(props.onPlayAll).not.toHaveBeenCalled();
  rerender(<DubPackCard {...props} pack={{ ...pack, kind }} activePackId="pack" nowPlayingId="1"
    isPlaying={false} onActivateQueue={onActivateQueue} />);
  fireEvent.click(screen.getByRole("button", { name: "Play", exact: true }));
  expect(props.onPlay).toHaveBeenLastCalledWith(pack.items[1].dub);
  rerender(<DubPackCard {...props} pack={{ ...pack, kind }} activePackId="overlapping" nowPlayingId="1"
    isPlaying onActivateQueue={onActivateQueue} />);
  fireEvent.click(within(screen.getByRole("group", { name: "Night Sessions playback controls" })).getByRole("button", { name: "Play", exact: true }));
  expect(props.onPlayAll).toHaveBeenLastCalledWith(pack.items.map(({ dub }) => dub), pack.id);
  expect(screen.getByRole("button", { name: kind === "stems-presets" ? "Hide Bundle" : "Hide playlist" })).toHaveAttribute("aria-expanded", "true");
  const rows = screen.getByRole("list");
  expect(within(rows).getAllByRole("region").every((player) => player.classList.contains(`media-kind--${kind}`))).toBe(true);
});

it("keeps packs compact until expanded and uses ordered shared playlist cards", () => {
  render(<DubPackCard {...props} />);
  expect(screen.getByRole("heading", { name: pack.title })).toBeVisible();
  expect(screen.queryByRole("list", { name: "Night Sessions playlist" })).not.toBeInTheDocument();
  const toggle = screen.getByRole("button", { name: "Show Bundle" });
  expect(toggle).toHaveAccessibleDescription("2 Files");
  expect(toggle.closest(".card-actions")).toHaveClass("card-actions--responsive-grid");
  expect(document.getElementById(toggle.getAttribute("aria-controls")!)).not.toBeVisible();
  expect(toggle).toHaveClass("button--secondary");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(toggle).toHaveClass("button--audio", "media-kind--stems-presets");
  const playlist = screen.getByRole("list", { name: "Night Sessions playlist" });
  expect(within(playlist).getAllByRole("article").map((card) => card.getAttribute("aria-label"))).toEqual(["Opening", "Closing"]);
  expect(within(playlist).getAllByText("F minor")).toHaveLength(2);
  fireEvent.click(within(screen.getByRole("group", { name: "Night Sessions playback controls" })).getByRole("button", { name: "Play", exact: true }));
  expect(props.onPlayAll).toHaveBeenCalledWith(pack.items.map(({ dub }) => dub), pack.id);
  const openPack = screen.getByRole("button", { name: "Open bundle" });
  expect(openPack).toHaveClass("button--secondary");
  fireEvent.click(openPack);
  expect(props.onOpenPack).toHaveBeenCalledWith(pack);
  fireEvent.click(screen.getByRole("button", { name: "Hide Bundle" }));
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(toggle).toHaveClass("button--secondary");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  expect(props.onPlay).not.toHaveBeenCalled();
  fireEvent.click(toggle);
  expect(screen.getByRole("list", { name: "Night Sessions playlist" })).toBeVisible();
});

it("shows only matching files while retaining pack order and an explicit full-pack action", () => {
  render(<DubPackCard {...props} matchingDubIds={new Set(["1"])} />);
  fireEvent.click(screen.getByRole("button", { name: "Show Bundle" }));
  expect(screen.getByText(/1 File matches your filters/)).toBeVisible();
  const playlist = screen.getByRole("list");
  expect(within(playlist).queryByRole("article", { name: "Opening" })).not.toBeInTheDocument();
  expect(within(playlist).getByLabelText("Track 2")).toBeVisible();
});

it.each([false, true])("scrolls an opened playlist into view once and respects reduced motion (%s)", (reducedMotion) => {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({
    matches: query === "(prefers-reduced-motion: reduce)" && reducedMotion,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
  try {
    const { rerender } = render(<DubPackCard {...props} />);
    const toggle = screen.getByRole("button", { name: "Show Bundle" });
    const region = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    const scroll = vi.fn();
    region.scrollIntoView = scroll;
    expect(scroll).not.toHaveBeenCalled();
    toggle.focus();
    fireEvent.click(toggle);
    expect(scroll).toHaveBeenCalledOnce();
    expect(scroll).toHaveBeenCalledWith({ block: "start", inline: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
    expect(toggle).toHaveFocus();
    expect(document.getElementById(toggle.getAttribute("aria-controls")!)).toBe(toggle.closest(".card-actions-container")!.nextElementSibling);
    rerender(<DubPackCard {...props} nowPlayingId="0" isPlaying currentTimeSeconds={15} />);
    fireEvent.click(toggle);
    expect(scroll).toHaveBeenCalledOnce();
    fireEvent.click(toggle);
    expect(scroll).toHaveBeenCalledTimes(2);
    expect(props.onPlay).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it("surfaces archive errors and blocks duplicate download requests", async () => {
  let fail!: (error: Error) => void;
  const onDownloadPack = vi.fn(() => new Promise<void>((_, reject) => { fail = reject; }));
  render(<DubPackCard {...props} onDownloadPack={onDownloadPack} />);
  const button = screen.getByRole("button", { name: "Download Bundle" });
  fireEvent.click(button); fireEvent.click(button);
  expect(onDownloadPack).toHaveBeenCalledOnce();
  expect(button).toBeDisabled();
  fail(new Error("Access has changed. Refresh this pack."));
  expect(await screen.findByRole("alert")).toHaveTextContent("Access has changed.");
  await waitFor(() => expect(button).not.toBeDisabled());
});

it.each(["dub", "stems-presets", "vocal"] as const)("activates the %s pack for all playlist controls, direct playback and seeking", (kind) => {
  const onActivateQueue = vi.fn().mockReturnValue(true);
  const onNext = vi.fn();
  const onPrevious = vi.fn();
  const onShuffleChange = vi.fn();
  const onRepeatChange = vi.fn();
  const onSeekProgress = vi.fn();
  render(<DubPackCard {...props} pack={{ ...pack, kind }} onActivateQueue={onActivateQueue}
    onNext={onNext} onPrevious={onPrevious} onShuffleChange={onShuffleChange} onRepeatChange={onRepeatChange}
    onSeekProgress={onSeekProgress} />);
  fireEvent.click(screen.getByRole("button", { name: kind === "stems-presets" ? "Show Bundle" : "Show playlist" }));
  const controls = screen.getByRole("group", { name: "Night Sessions playback controls" });
  fireEvent.click(within(controls).getByRole("button", { name: "Next track" }));
  expect(onActivateQueue).toHaveBeenLastCalledWith(pack.items.map(({ dub }) => dub), pack.id);
  expect(onNext).toHaveBeenCalledOnce();
  fireEvent.click(within(controls).getByRole("button", { name: "Previous track" }));
  expect(onPrevious).toHaveBeenCalledOnce();
  fireEvent.click(within(controls).getByRole("button", { name: "Enable shuffle" }));
  expect(onShuffleChange).toHaveBeenCalledWith(true);
  fireEvent.click(within(controls).getByRole("button", { name: "Enable repeat" }));
  expect(onRepeatChange).toHaveBeenCalledWith(true);
  const track = screen.getByRole("article", { name: "Closing" });
  fireEvent.click(within(track).getByRole("button", { name: "Play" }));
  expect(props.onPlay).toHaveBeenCalledWith(pack.items[1].dub);
  fireEvent.keyDown(within(track).getByRole("slider", { name: "Closing playback progress" }), { key: "End" });
  expect(onSeekProgress).toHaveBeenCalledWith(1, pack.items[1].dub);
  expect(onActivateQueue).toHaveBeenCalledTimes(6);
});

it("does not run pack controls if queue activation reports unavailable files", () => {
  const onNext = vi.fn();
  render(<DubPackCard {...props} onActivateQueue={() => false} onNext={onNext} />);
  fireEvent.click(screen.getByRole("button", { name: "Show Bundle" }));
  fireEvent.click(screen.getByRole("button", { name: "Next track" }));
  fireEvent.click(within(screen.getByRole("article", { name: "Closing" })).getByRole("button", { name: "Play" }));
  expect(onNext).not.toHaveBeenCalled();
  expect(props.onPlay).not.toHaveBeenCalled();
});

it.each(["dub", "stems-presets", "vocal"] as const)("composes a %s pack from DubCard with full controls while collapsed", (kind) => {
  const onActivateQueue = vi.fn(() => true);
  const onSeekProgress = vi.fn();
  const onVolumeChange = vi.fn();
  const { rerender } = render(<DubPackCard {...props} pack={{ ...pack, kind }} onActivateQueue={onActivateQueue}
    onSeekProgress={onSeekProgress} onVolumeChange={onVolumeChange} volume={0.4} />);
  const card = screen.getByRole("article", { name: `${kind === "vocal" ? "Vocal Pack" : kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack"}: ${pack.title}` });
  expect(card).toHaveClass("dub-card", "dub-card--collection", "dub-pack-card");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  const controls = screen.getByRole("group", { name: "Night Sessions playback controls" });
  expect(within(controls).getByRole("region", { name: "Audio player: Opening" })).toHaveClass("audio-player--full");
  for (const name of ["Previous track", "Next track", "Enable shuffle", "Enable repeat"]) {
    expect(within(controls).getByRole("button", { name })).toBeVisible();
  }
  fireEvent.click(within(controls).getByRole("button", { name: "Play" }));
  expect(props.onPlayAll).toHaveBeenCalledWith(pack.items.map(({ dub }) => dub), pack.id);
  fireEvent.keyDown(within(controls).getByRole("slider", { name: "Opening playback progress" }), { key: "End" });
  expect(onActivateQueue).toHaveBeenCalledTimes(2);
  expect(onSeekProgress).toHaveBeenCalledWith(1, pack.items[0].dub);
  expect(within(controls).queryByRole("slider", { name: "Volume" })).not.toBeInTheDocument();
  expect(within(controls).queryByRole("button", { name: /^(Mute|Unmute)$/ })).not.toBeInTheDocument();
  expect(onVolumeChange).not.toHaveBeenCalled();

  rerender(<DubPackCard {...props} pack={{ ...pack, kind }} nowPlayingId="1" isPlaying currentTimeSeconds={15}
    durationSeconds={60} onActivateQueue={onActivateQueue} onSeekProgress={onSeekProgress} />);
  expect(within(controls).getByRole("region", { name: "Audio player: Closing" })).toBeVisible();
  expect(within(controls).getByRole("slider", { name: "Closing playback progress" })).toHaveAttribute("aria-valuenow", "25");
  fireEvent.click(within(controls).getByRole("button", { name: "Pause" }));
  expect(props.onPlay).toHaveBeenCalledWith(pack.items[1].dub);
  expect(screen.getByRole("list", { name: "Night Sessions playlist" })).toBeVisible();
  expect(screen.getAllByRole("button", { name: "Next track" })).toHaveLength(1);
});

it("disables draft controls, seeking and downloads without losing the playlist", () => {
  const onSeekProgress = vi.fn();
  render(<DubPackCard {...props} pack={{ ...pack, status: "draft" }} onSeekProgress={onSeekProgress}
    onActivateQueue={() => true} onDownloadPack={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Play pack" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download Bundle" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
  expect(screen.queryByRole("slider", { name: "Opening playback progress" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show Bundle" }));
  const playlist = screen.getByRole("list");
  for (const button of within(playlist).getAllByRole("button")) expect(button).toBeDisabled();
  expect(onSeekProgress).not.toHaveBeenCalled();
});

it("retains empty packs without fabricating a track or player", () => {
  const onEditPack = vi.fn();
  render(<DubPackCard {...props} pack={{ ...pack, status: "draft", items: [] }} currentUsername="amber" onEditPack={onEditPack} />);
  expect(screen.getByRole("heading", { name: pack.title })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Play pack" })).not.toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "Night Sessions playback controls" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "More actions for Night Sessions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
  expect(onEditPack).toHaveBeenCalledWith(expect.objectContaining({ status: "draft", items: [] }));
});
