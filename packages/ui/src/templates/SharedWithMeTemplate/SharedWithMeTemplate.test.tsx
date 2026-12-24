import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SharedWithMeTemplate } from "./SharedWithMeTemplate";
import type { Dub, DubPack } from "../communityTypes";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const dub: Dub = {
  id: "private", title: "Secret track", artist: "Amber", uploader: "amber",
  uploaderDisplayName: "Amber", uploadedAt: "2026-11-01T12:00:00Z", bpm: 174,
  genre: "Jungle", duration: "03:30", likes: 0, downloads: 0,
  artwork: "whitelabel", message: "", distribution: "private",
};

describe("SharedWithMeTemplate", () => {
  it("uses the stems-presets accent domain for the desktop Stems upload action", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<SharedWithMeTemplate mediaKind="stems-presets" dubs={[]} onUploadStems={vi.fn()}
      onPlay={vi.fn()} onDownload={vi.fn()} onPlayPack={vi.fn()} onOpenPack={vi.fn()} />);
    const upload = screen.getByRole("button", { name: "Upload stems/presets" });
    expect(upload).toHaveAttribute("data-action-domain", "general");
    expect(upload).toHaveClass("button--primary");
  });

  it("keeps mobile Stems search and icon upload available on the shared page and filters received bundles", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const onUpload = vi.fn();
    const pack: DubPack = { id: "owned", title: "Night stems", description: "", kind: "stems-presets", status: "published",
      distribution: "private", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
      items: [{ dub }], totalBytes: 0, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt };
    render(<SharedWithMeTemplate mediaKind="stems-presets" dubs={[]} packs={[pack, { ...pack, id: "other", title: "Day stems" }]}
      onUploadStems={onUpload} onPlay={vi.fn()} onDownload={vi.fn()} onPlayPack={vi.fn()} onOpenPack={vi.fn()} />);
    const upload = screen.getByRole("button", { name: "Upload stems/presets" });
    expect(upload).toHaveAttribute("data-action-domain", "general");
    expect(upload.textContent).toBe("");
    fireEvent.click(upload);
    expect(onUpload).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Search and filters" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    const panel = within(document.body);
    expect(panel.getAllByRole("article")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Search and filters" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Night" } });
    expect(panel.getAllByRole("article")).toHaveLength(1);
    expect(panel.getByRole("article", { name: "Stems/Presets Bundle: Night stems" })).toBeVisible();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "missing" } });
    expect(panel.getByText("No shared bundles match your filters")).toBeVisible();
    expect(screen.getByRole("button", { name: /Search and filters/ })).toBeVisible();
    expect(screen.getByRole("button", { name: "Upload stems/presets" })).toBeVisible();
  });
  it("interleaves shared packs and standalone singles without type tabs and supports member search", () => {
    const pack: DubPack = { id: "received", title: "Shared release", description: "", kind: "dub", status: "published",
      distribution: "private", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
      items: [{ dub }], totalBytes: 0, createdAt: "2026-11-02", updatedAt: "2026-11-02" };
    const newest = { ...dub, id: "new", title: "New single", uploadedAt: "2026-11-03" };
    const oldest = { ...dub, id: "old", title: "Old single", uploadedAt: "2026-11-01" };
    render(<SharedWithMeTemplate dubs={[dub, oldest, newest]} packs={[pack]} onPlayPack={vi.fn()} onOpenPack={vi.fn()}
      onPlay={vi.fn()} onDownload={vi.fn()} />);
    const list = screen.getByRole("list", { name: "Dubs shared with me" });
    expect(Array.from(list.children).map((row) => row.querySelector(".pack-identity h2")?.textContent
      ?? row.querySelector('[aria-label^="Audio player: "]')?.getAttribute("aria-label")?.replace("Audio player: ", "")))
      .toEqual(["New single", "Shared release", "Old single"]);
    expect(screen.getByText("3 shared releases")).toBeVisible();
    expect(screen.queryByRole("tablist", { name: /shared with me view/ })).not.toBeInTheDocument();
    expect(within(list).queryByRole("article", { name: "Secret track" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Secret track" } });
    expect(screen.getByText("1 shared release")).toBeVisible();
    expect(screen.getByRole("article", { name: "Dub Pack: Shared release" })).toBeVisible();
  });
  it.each(["dub", "stems-presets", "vocal"] as const)("shows received %s packs as playable releases without duplicate standalone members", (kind) => {
    const pack: DubPack = { id: "received", title: "Shared release", description: "", kind: "dub", status: "published",
      distribution: "private", aListPublic: false, licence: "Original works", ownerUsername: "amber", ownerDisplayName: "Amber",
      items: [{ dub }], totalBytes: 1200, createdAt: dub.uploadedAt, updatedAt: dub.uploadedAt };
    const onPlayPack = vi.fn();
    const onOpenPack = vi.fn();
    const { container } = render(<SharedWithMeTemplate dubs={[dub]} packs={[{ ...pack, kind }]} mediaKind={kind}
      currentUsername="receiver" onPlay={vi.fn()} onDownload={vi.fn()} onPlayPack={onPlayPack} onOpenPack={onOpenPack} onSharePack={vi.fn()} />);
    const label = kind === "vocal" ? "Vocal" : kind === "stems-presets" ? "Stems/Presets" : "Dub";
    expect(screen.getByRole("article", { name: `${label} ${kind === "stems-presets" ? "Bundle" : "Pack"}: Shared release` })).toBeVisible();
    expect(container.querySelectorAll("article.dub-card")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Share pack" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play", exact: true }));
    expect(onPlayPack).toHaveBeenCalledWith([dub], "received");
    fireEvent.click(screen.getByRole("button", { name: /^Open (pack|bundle): .+$/ }));
    expect(onOpenPack).toHaveBeenCalledWith(expect.objectContaining({ id: "received" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Shared release" } });
    expect(screen.getByRole("article", { name: `${label} ${kind === "stems-presets" ? "Bundle" : "Pack"}: Shared release` })).toBeVisible();
    expect(screen.getByRole("button", { name: kind === "stems-presets" ? "Hide Bundle" : "Hide playlist" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("article", { name: "Secret track" })).toBeVisible();
  });

  it("filters all distribution types on apply, supports search and restores all types on clear", () => {
    const publicDub: Dub = { ...dub, id: "public", title: "Worldwide", distribution: "worldwide", tags: ["Jungle"], bpm: 170, audioFormat: "MP3", bitrateKbps: 320 };
    const alist: Dub = { ...dub, id: "alist", title: "Exclusive", distribution: "alist" };
    render(<SharedWithMeTemplate dubs={[dub, publicDub, alist]} currentUsername="meladee" onPlay={vi.fn()} onDownload={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByRole("checkbox", { name: "Private" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Worldwide" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "A-List" })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Private" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "A-List" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(screen.getByRole("region", { name: "Audio player: Worldwide" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Audio player: Secret track" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: /Search tracks/ }), { target: { value: "nonexistent" } });
    expect(screen.getByText("No shared dubs match your filters")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.queryByRole("checkbox", { name: "Private" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByRole("checkbox", { name: "Private" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "A-List" })).toBeChecked();
    expect(screen.getByRole("region", { name: "Audio player: Secret track" })).toBeVisible();
  });

  it("applies tag, BPM, format and bitrate constraints and reports invalid ranges", () => {
    const track: Dub = { ...dub, tags: ["Jungle"], bpm: 174, audioFormat: "WAV", bitrateKbps: 320 };
    render(<SharedWithMeTemplate dubs={[track]} onPlay={vi.fn()} onDownload={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Jungle" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Minimum BPM" }), { target: { value: "170" } });
    fireEvent.change(screen.getByRole("combobox", { name: "File type" }), { target: { value: "WAV" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Minimum Bitrate" }), { target: { value: "300" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(screen.getByRole("region", { name: "Audio player: Secret track" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Maximum BPM" }), { target: { value: "160" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Minimum BPM must not exceed the maximum.");
    expect(screen.getByRole("button", { name: "Apply filters" })).toBeDisabled();
    expect(screen.getByRole("region", { name: "Audio player: Secret track" })).toBeVisible();
  });
  it("renders received public and A-List dubs and allows sharing them", () => {
    const publicDub: Dub = { ...dub, id: "public", title: "Worldwide", distribution: "worldwide" };
    const alist: Dub = { ...dub, id: "alist", title: "Exclusive", distribution: "alist" };
    const onShareWithFriend = vi.fn();
    render(<SharedWithMeTemplate dubs={[dub, publicDub, alist]} currentUsername="meladee" onPlay={vi.fn()} onDownload={vi.fn()} onShareWithFriend={onShareWithFriend} />);
    expect(screen.getByText("3 shared releases")).toBeVisible();
    expect(screen.getByRole("region", { name: "Audio player: Worldwide" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Audio player: Exclusive" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Share Worldwide" }));
    fireEvent.click(screen.getByRole("button", { name: "Share Exclusive" }));
    expect(onShareWithFriend).toHaveBeenNthCalledWith(1, publicDub);
    expect(onShareWithFriend).toHaveBeenNthCalledWith(2, alist);
  });
  it("plays and downloads received private dubs without forwarding or management", () => {
    const onPlay = vi.fn();
    const onDownload = vi.fn();
    render(<SharedWithMeTemplate dubs={[dub]} currentUsername="meladee" onPlay={onPlay} onDownload={onDownload} onShareWithFriend={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("1 shared release")).toBeVisible();
    expect(screen.getByRole("region", { name: "Audio player: Secret track" }).closest("article")).toHaveClass("dub-card--private");
    expect(screen.queryByRole("button", { name: "Share Secret track" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Actions for Secret track" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Download · Like" }));
    expect(onPlay).toHaveBeenCalledWith(dub);
    expect(onDownload).toHaveBeenCalledWith(dub);
  });

  it("shows an empty state and paginates larger collections", () => {
    const props = { onPlay: vi.fn(), onDownload: vi.fn() };
    const { rerender } = render(<SharedWithMeTemplate {...props} dubs={[]} />);
    expect(screen.getByText("No dubs shared with you")).toBeVisible();
    const dubs = Array.from({ length: 6 }, (_, index) => ({ ...dub, id: String(index), title: `Track ${index}` }));
    rerender(<SharedWithMeTemplate {...props} dubs={dubs} />);
    expect(screen.getByText("6 shared releases")).toBeVisible();
    expect(screen.queryByRole("region", { name: "Audio player: Track 5" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next Shared dubs page" }));
    expect(screen.getByRole("region", { name: "Audio player: Track 5" })).toBeVisible();
  });
});


it("keeps restricted shares out of downloads and shows details without a rail", () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  render(<SharedWithMeTemplate dubs={[{ ...dub, allowDownloads: false }]} played={new Set([dub.id])}
    onReply={vi.fn()} currentUsername="meladee" onPlay={vi.fn()} onDownload={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Unplayed 0" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Listen only.*Secret track details/ }));
  const dialog = screen.getByRole("dialog", { name: "Shared details" });
  expect(within(dialog).getByText("Listen only")).toBeVisible();
  expect(within(dialog).queryByRole("button", { name: /Download/ })).toBeNull();
});

it("filters shared music by download permission", () => {
  render(<SharedWithMeTemplate dubs={[dub, { ...dub, id: "restricted", title: "Stream", canDownload: false }]}
    played={new Set()} currentUsername="meladee" onPlay={vi.fn()} onDownload={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Downloadable 1" }));
  expect(screen.queryByText("Stream")).toBeNull();
  expect(screen.getAllByText(dub.title).length).toBeGreaterThan(0);
});

it("matches the message sender while ignoring retracted messages", () => {
  const message = { id: "m", sender: "them" as const, text: "Try this", sentAt: "2026-11-02T12:00:00Z", dubId: dub.id };
  render(<SharedWithMeTemplate dubs={[dub, { ...dub, id: "other", title: "Other track" }]}
    buddies={[{ id: "b", username: "mira", displayName: "Mira K", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }]}
    conversations={[{ buddyId: "b", messages: [message, { ...message, id: "n", dubId: "other", unsent: true }] }]}
    onReply={vi.fn()} played={new Set()} currentUsername="meladee" onPlay={vi.fn()} onDownload={vi.fn()} />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "mira" } });
  expect(screen.getByText("Secret track")).toBeVisible();
  expect(screen.queryByText("Other track")).toBeNull();
  expect(screen.getByText(/From Mira K/)).toBeVisible();
});
