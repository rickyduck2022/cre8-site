import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PackEditor } from "../../../apps/web/src/components/PackEditor";
import { PackView } from "../../../apps/web/src/components/PackView";
import { PackWorkspace } from "../../../apps/web/src/components/PackWorkspace";
import { PackWindows } from "../../../apps/web/src/components/PackWindows";
import { StemBundleUpload } from "../../../apps/web/src/components/StemBundleUpload";
import { Modal, Workspace } from "@craft/ui";
import type { Pack } from "../../../apps/web/src/services/packs";

const mocks = vi.hoisted(() => ({ request: vi.fn(), upload: vi.fn(), duration: vi.fn(), download: vi.fn() }));
vi.mock("../../../apps/web/src/services/packs", async (original) => ({
  ...await original<typeof import("../../../apps/web/src/services/packs")>(),
  packRequest: mocks.request, downloadPack: mocks.download,
}));
vi.mock("../../../apps/web/src/services/uploadFile", () => ({ uploadFile: mocks.upload }));
vi.mock("../../../apps/web/src/services/readAudioDuration", () => ({ readAudioDurationSeconds: mocks.duration }));

const dub = {
  id: "one", title: "Night Drive", artist: "Amber", artistId: "artist",
  uploader: "amber", uploaderDisplayName: "Amber", uploadedAt: "2026-11-10",
  bpm: 174, genre: "Jungle", tags: ["Jungle"], duration: "03:00",
  likes: 0, downloads: 0, artwork: "", message: "", audioUrl: "/api/dubs/one/audio", distribution: "worldwide" as const,
};
const pack: Pack = {
  id: "pack", title: "Night sessions", description: "", kind: "dub", status: "draft",
  distribution: "worldwide", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
  items: [{ dub }], totalBytes: 1234, createdAt: "2026-11-10", updatedAt: "2026-11-10",
};
const artists = [{ id: "artist", name: "Amber" }];
const editorProps = { pack, dubs: [dub], artists, onSaved: vi.fn(), onClose: vi.fn(), onCommunityChange: vi.fn().mockResolvedValue(undefined) };
const playback = { nowPlayingId: null, isPlaying: false, currentTime: 0, duration: 0, volume: 0.7, playbackError: null };
it("omits volume controls on an active standalone pack", () => {
  render(<PackView standalone showPlayer pack={{ ...pack, status: "published" }} authenticated owner
    playback={{ ...playback, nowPlayingId: dub.id, isPlaying: true }}
    onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
    onDownloadDub={vi.fn()} onRefresh={vi.fn()} />);
  expect(screen.getAllByRole("button", { name: "Pause" }).length).toBeGreaterThan(0);
  expect(screen.queryByRole("slider", { name: "Volume" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^(Mute|Unmute)$/ })).not.toBeInTheDocument();
});
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

it.each(["stems-presets", "dub", "vocal"] as const)("scopes the owned %s workspace and creates that pack type", async (mediaKind) => {
  const owned = { ...pack, kind: mediaKind, title: "Owned release" };
  mocks.request.mockImplementation(async (_path: string, method: string) => method === "POST"
    ? { pack: { ...owned, id: "new", title: "Untitled pack" } }
    : { packs: [owned, { ...owned, id: "other-kind", kind: mediaKind === "stems-presets" ? "dub" : "stems-presets", title: "Other kind" },
      { ...owned, id: "other-owner", ownerUsername: "someone", title: "Other owner" }] });
  render(<PackWorkspace mediaKind={mediaKind} username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback}
    onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
    onDownloadDub={vi.fn()} onCommunityChange={vi.fn()} />);
  expect(await screen.findByText("Owned release", { exact: true })).toBeVisible();
  expect(screen.getByText("Release archive")).toBeVisible();
  expect(screen.getByRole("heading", { name: mediaKind === "vocal" ? "Your Vocal Packs" : mediaKind === "stems-presets" ? "Your Stems/Presets Bundles" : "Your Dub Packs" })).toBeVisible();
  expect(screen.queryByText("Other kind")).not.toBeInTheDocument();
  expect(screen.queryByText("Other owner")).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Pack type filter" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: mediaKind === "stems-presets" ? "Open bundle: Owned release" : "Open pack: Owned release" })).toHaveClass("pack-identity__title");
  expect(screen.getByRole("button", { name: mediaKind === "stems-presets" ? "Open bundle: Owned release" : "Open pack: Owned release" }).querySelector("svg")).toBeNull();
  expect(screen.getByRole("button", { name: "Play pack" })).toHaveStyle({ width: "100%" });
  fireEvent.click(screen.getByRole("button", { name: "Add Pack" }));
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs", "POST", expect.objectContaining({ kind: mediaKind })));
  expect(await screen.findByLabelText("Pack type")).toHaveValue(mediaKind);
});

describe("Pack editor", () => {
  it.each(["dub", "vocal"] as const)("creates a private %s draft and locks conversation delivery until publication", async (kind) => {
    const privateDub = { ...dub, mediaKind: kind, distribution: "private" as const };
    const draft = { ...pack, kind, distribution: "private" as const, licence: "Original works", items: [{ dub: privateDub }] };
    const deliver = vi.fn(async () => {});
    mocks.request.mockImplementation(async (path: string, method: string) => method === "GET" ? { packs: [] }
      : { pack: path.endsWith("/publish") ? { ...draft, status: "published" } : draft });
    const workspace = render(<PackWorkspace mediaKind={kind} username="amber" dubs={[privateDub]} artists={artists} buddies={[]} playback={playback}
      create conversation={{ id: "group:studio", name: "Studio" }} onPrivatePublished={deliver}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
      onDownloadDub={vi.fn()} onCommunityChange={vi.fn(async () => {})} />);
    expect(await screen.findByLabelText("Pack type")).toBeDisabled();
    expect(screen.queryByRole("combobox", { name: "Distribution" })).not.toBeInTheDocument();
    expect(screen.getByText(/will be sent automatically to/)).toHaveTextContent("Studio");
    expect(mocks.request).toHaveBeenCalledWith("/api/packs", "POST", expect.objectContaining({ kind, distribution: "private", aListPublic: false }));
    workspace.unmount();
    render(<PackEditor {...editorProps} pack={draft} dubs={[privateDub]} conversation={{ id: "group:studio", name: "Studio" }} onPrivatePublished={deliver} />);
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(screen.getByText("Draft saved.")).toBeVisible());
    expect(deliver).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Publish and send" }));
    await waitFor(() => expect(deliver).toHaveBeenCalledOnce());
    expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH", expect.objectContaining({ kind, distribution: "private", aListPublic: false }));
  });

  it.each(["dub", "vocal"] as const)("uses the shared exclusive A-List audience for an unapproved artist's %s draft", async (kind) => {
    const empty = { ...pack, kind, licence: "Original works only", items: [] };
    mocks.request.mockResolvedValue({ pack: { ...empty, distribution: "alist" } });
    render(<PackEditor {...editorProps} pack={empty} dubs={[]} />);
    expect(screen.getByRole("option", { name: "A-List" })).toBeEnabled();
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "alist" } });
    expect(screen.getByText(/Appears in A-List only/)).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: /Public/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH",
      expect.objectContaining({ kind, distribution: "alist", aListPublic: false })));
  });

  it("adds dropped audio files to the pack and rejects unsupported drops", async () => {
    render(<PackEditor {...editorProps} pack={{ ...pack, items: [] }} dubs={[]} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    expect(await screen.findByRole("heading", { name: "Add tracks" })).toBeVisible();
    const zone = screen.getByLabelText(/Upload audio files/).closest(".dropzone")!;
    const transfer = (files: File[]) => ({
      dataTransfer: { files, types: ["Files"], dropEffect: "", effectAllowed: "", setData: vi.fn(), getData: vi.fn(() => "") },
    });
    fireEvent.drop(zone, transfer([new File(["x"], "notes.txt", { type: "text/plain" })]));
    expect(await screen.findByRole("alert")).toHaveTextContent(/not a supported file type/);
    expect(screen.queryByText(/file staged/)).not.toBeInTheDocument();
    fireEvent.drop(zone, transfer([new File(["audio"], "Dropped.wav", { type: "audio/wav" })]));
    expect(await screen.findByText(/1 file staged/)).toBeVisible();
  });

  it("blocks saving a completely empty draft and marks the title field invalid", async () => {
    render(<PackEditor {...editorProps} pack={{ ...pack, title: "", items: [] }} dubs={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Empty drafts cannot be saved");
    expect(screen.getByLabelText("Pack title")).toHaveAttribute("aria-invalid", "true");
    expect(mocks.request).not.toHaveBeenCalled();
    mocks.request.mockResolvedValue({ pack: { ...pack, title: "Night sessions", items: [] } });
    fireEvent.change(screen.getByLabelText("Pack title"), { target: { value: "Night sessions" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH",
      expect.objectContaining({ title: "Night sessions", dubIds: [] })));
  });

  it.each(["friend", "group:studio"])("uploads multiple stems and presets to %s with a locked destination and retryable delivery", async (recipient) => {
    const bundle = { ...pack, kind: "stems-presets" as const, distribution: "private" as const, status: "published" as const };
    const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const create = vi.fn(), close = vi.fn(), saved = vi.fn();
    mocks.request.mockResolvedValue({ pack: bundle });
    mocks.upload.mockImplementation(async (file: File) => ({ uploadId: file.name }));
    mocks.duration.mockResolvedValue(180);
    render(<StemBundleUpload buddies={[{ id: "friend", userId: "user-ben", username: "ben", displayName: "Ben", presence: "online", genre: "", role: "", bio: "", groups: [] }]}
      groups={[{ id: "group:studio", name: "Studio" }]} initialRecipient="unrelated" conversation={{ id: recipient, name: "Destination" }}
      onSend={send} onCreateGroup={create} onClose={close} onSaved={saved} />);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByText(/will be sent automatically to/)).toHaveTextContent("Destination");
    fireEvent.change(screen.getByLabelText("Audio stems and preset ZIPs"), { target: {
      files: [new File(["audio"], "stem.wav", { type: "audio/wav" }), new File(["preset"], "preset.zip", { type: "application/zip" })],
    } });
    fireEvent.click(screen.getByRole("button", { name: "Upload and send" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Saved privately, not sent.");
    fireEvent.click(screen.getByRole("button", { name: "Retry sending" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(send.mock.calls[0][0]).toBe(recipient);
    expect(send.mock.calls[0]).toEqual(send.mock.calls[1]);
    expect(mocks.upload).toHaveBeenCalledTimes(2);
    expect(mocks.request).toHaveBeenCalledOnce();
    expect(saved).toHaveBeenCalledOnce();
    expect(create).not.toHaveBeenCalled();
  });

  it("switches the audience to Private when changing an empty Worldwide draft to Stems/Presets", async () => {
    const empty = { ...pack, kind: "dub" as const, distribution: "worldwide" as const, items: [] };
    mocks.request.mockResolvedValue({ pack: { ...empty, kind: "stems-presets", distribution: "private" } });
    render(<PackEditor {...editorProps} pack={empty} dubs={[]} />);
    expect(screen.getByRole("combobox", { name: "Distribution" })).toHaveValue("worldwide");
    fireEvent.change(screen.getByLabelText("Pack type"), { target: { value: "stems-presets" } });
    expect(screen.getByText("Audience: Private only.")).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "Distribution" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH",
      expect.objectContaining({ kind: "stems-presets", distribution: "private", aListPublic: false })));
  });

  it.each(["dub", "stems-presets", "vocal"] as const)("delivers a private %s release only on first publication, never on draft save", async (kind) => {
    const privateDub = { ...dub, distribution: "private" as const, mediaKind: kind };
    const draft = { ...pack, kind, distribution: "private" as const, licence: "Original works", items: [{ dub: privateDub }] };
    const published = { ...draft, status: "published" as const };
    const deliver = vi.fn(async () => {});
    mocks.request.mockImplementation(async (path: string) => ({ pack: path.endsWith("/publish") ? published : draft }));
    render(<PackEditor {...editorProps} pack={draft} dubs={[privateDub]} buddies={[
      { id: "ben", userId: "user-ben", username: "ben", displayName: "Ben", presence: "online", genre: "", role: "", bio: "", groups: [] },
      { id: "clara", userId: "user-clara", username: "clara", displayName: "Clara", presence: "online", genre: "", role: "", bio: "", groups: [] },
    ]} onPrivatePublished={deliver} />);
    fireEvent.click(screen.getByRole("radio", { name: /Create group conversation/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Ben/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Clara/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(editorProps.onSaved).toHaveBeenCalled());
    expect(deliver).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Publish pack" }));
    await waitFor(() => expect(deliver).toHaveBeenCalledWith({ kind: "pack", id: "pack", title: draft.title },
      { mode: "group", buddyIds: ["ben", "clara"], name: draft.title }));
    expect(deliver).toHaveBeenCalledOnce();
    expect(screen.queryByRole("radio", { name: /Create group conversation/ })).not.toBeInTheDocument();
  });

  it("retains a successful publication checkpoint when refresh fails and retries without republishing", async () => {
    const draft = { ...pack, distribution: "private" as const, items: [{ dub: { ...dub, distribution: "private" as const } }] };
    const deliver = vi.fn(async () => {});
    const refresh = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValue(undefined);
    mocks.request.mockImplementation(async (path: string) => ({ pack: path.endsWith("/publish") ? { ...draft, status: "published" } : draft }));
    render(<PackEditor {...editorProps} pack={draft} dubs={draft.items.map((item) => item.dub)} onPrivatePublished={deliver} onCommunityChange={refresh} />);
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Publish pack" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Retry refresh without saving again");
    expect(deliver).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Publish pack" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry refresh" }));
    await waitFor(() => expect(deliver).toHaveBeenCalledOnce());
    expect(mocks.request.mock.calls.filter(([path]) => path.endsWith("/publish"))).toHaveLength(1);
  });

  it.each(["dub", "stems-presets", "vocal"] as const)("limits the %s existing-file picker to compatible media", (kind) => {
    const files = (["dub", "stems-presets", "vocal"] as const).map((mediaKind) => ({ ...dub, id: mediaKind, title: `${mediaKind} file`, mediaKind }));
    render(<PackEditor {...editorProps} pack={{ ...pack, kind, licence: "Original works.", items: [] }} dubs={files} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    for (const file of files) {
      const compatible = kind === "stems-presets" ? file.mediaKind !== "dub" : kind === file.mediaKind;
      const option = screen.getByRole("checkbox", { name: new RegExp(file.title) });
      if (compatible) expect(option).toBeEnabled();
      else expect(option).toBeDisabled();
    }
  });

  it("allows removing an incompatible selection after changing pack type and blocks saving it", async () => {
    const sample = { ...dub, mediaKind: "stems-presets" as const };
    mocks.request.mockResolvedValue({ pack: { ...pack, kind: "vocal", items: [] } });
    render(<PackEditor {...editorProps} pack={{ ...pack, kind: "stems-presets", licence: "Original works.", items: [{ dub: sample }] }} dubs={[sample]} />);
    fireEvent.change(screen.getByLabelText("Pack type"), { target: { value: "vocal" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("incompatible media type");
    expect(mocks.request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Choose existing uploads"));
    const selected = screen.getByRole("checkbox", { name: /Night Drive/ });
    expect(selected).toBeEnabled();
    fireEvent.click(selected);
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH", expect.objectContaining({ kind: "vocal", dubIds: [] })));
  });

  it.each(["dub", "stems-presets", "vocal"] as const)("uploads directly inside an owned %s pack window without replacing it", async (kind) => {
    HTMLDialogElement.prototype.show = function () { this.open = true; };
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    const typedDub = { ...dub, mediaKind: kind };
    const published = { ...pack, kind, items: [{ dub: typedDub }], status: "published" as const, licence: kind !== "dub" ? "Use in your own productions." : "" };
    const uploaded = { ...published, items: [...published.items, { dub: { ...dub, id: "new", title: "New" } }] };
    let finish!: (value: { uploadId: string }) => void;
    mocks.duration.mockResolvedValue(60);
    mocks.upload.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    mocks.request.mockImplementation(async (path: string) => ({ pack: path.endsWith("/tracks") ? uploaded : published }));
    const close = vi.fn(); const externalEdit = vi.fn(); const refresh = vi.fn().mockResolvedValue(undefined);
    render(<Workspace mode="explorer"><PackWindows withinLayer windows={[{ pack: published, openRequest: 0 }]} stack={[pack.id]} username="amber"
      editor={{ dubs: [typedDub], artists }} authenticated playback={playback} onPlay={vi.fn()} onPlayAll={vi.fn()}
      onSeek={vi.fn()} onVolume={vi.fn()} onDownloadDub={vi.fn()} onCommunityChange={refresh}
      onActivate={vi.fn()} onClose={close} onEdit={externalEdit} /></Workspace>);
    fireEvent.click(screen.getByRole("button", { name: "Open Workspace", exact: true }));
    const name = `${kind === "vocal" ? "Vocal Pack" : kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack"}: ${pack.title}`;
    const edit = kind === "stems-presets" ? "Edit bundle" : "Edit pack";
    const window = screen.getByRole("dialog", { name });
    fireEvent.click(within(window).getByRole("button", { name: edit }));
    await within(window).findByLabelText("Pack title");
    expect(screen.getByRole("dialog", { name })).toBe(window);
    fireEvent.click(within(window).getByText("Choose existing uploads"));
    fireEvent.change(within(window).getByLabelText("Upload audio files"), { target: { files: [new File(["audio"], "New.wav")] } });
    const confirm = vi.spyOn(globalThis.window, "confirm").mockReturnValue(false);
    fireEvent.click(within(window).getByRole("button", { name: `Close ${name}` }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(within(window).getByRole("button", { name: /Upload .* queued files?/ }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    expect(within(window).getByRole("button", { name: `Close ${name}` })).toBeDisabled();
    await act(async () => finish({ uploadId: "new-upload" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack/tracks", "POST", expect.objectContaining({ title: "New", uploadId: "new-upload", durationSeconds: 60 })));
    expect(await within(window).findByText("All files uploaded and saved.")).toBeVisible();
    expect(within(window.querySelector(".pack-order")!).getByText("New", { exact: true })).toBeVisible();
    expect(externalEdit).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();
    fireEvent.click(within(window).getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog", { name })).toBe(window);
    expect(within(window).getByRole("button", { name: edit })).toBeVisible();
    expect(within(window).queryByLabelText("Upload audio files")).not.toBeInTheDocument();
    confirm.mockRestore();
  });

  it("keeps a failed inline editor load in the pack window and rechecks ownership before exposing uploads", async () => {
    HTMLDialogElement.prototype.show = function () { this.open = true; };
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    const published = { ...pack, status: "published" as const };
    mocks.request.mockRejectedValueOnce(new Error("Connection interrupted.")).mockResolvedValueOnce({ pack: { ...published, ownerUsername: "someone" } });
    render(<Workspace mode="explorer"><PackWindows withinLayer windows={[{ pack: published, openRequest: 0 }]} stack={[pack.id]} username="amber"
      editor={{ dubs: [dub], artists }} authenticated playback={playback} onPlay={vi.fn()} onPlayAll={vi.fn()}
      onSeek={vi.fn()} onVolume={vi.fn()} onDownloadDub={vi.fn()} onCommunityChange={vi.fn()}
      onActivate={vi.fn()} onClose={vi.fn()} onEdit={vi.fn()} /></Workspace>);
    fireEvent.click(screen.getByRole("button", { name: "Open Workspace", exact: true }));
    const dialog = screen.getByRole("dialog", { name: `Dub Pack: ${pack.title}` });
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit pack" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Connection interrupted.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry loading pack" }));
    await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent("Only the pack owner"));
    expect(within(dialog).queryByRole("region", { name: "Pack editor" })).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Pack title")).not.toBeInTheDocument();
  });

  it.each(["dub", "stems-presets", "vocal"] as const)("plays and pauses the exact %s pack from its full-width workspace button", async (kind) => {
    const published = { ...pack, kind, status: "published" as const };
    const onPlay = vi.fn();
    const onPlayAll = vi.fn();
    const activate = vi.fn(() => true);
    mocks.request.mockResolvedValue({ packs: [published] });
    const props = { username: "amber", approved: true, dubs: [dub], artists, buddies: [],
      onPlay, onPlayAll, onActivateQueue: activate, onSeek: vi.fn(), onVolume: vi.fn(),
      onDownloadDub: vi.fn(), onCommunityChange: vi.fn() };
    const { rerender } = render(<PackWorkspace {...props} playback={playback} />);
    const play = await screen.findByRole("button", { name: "Play pack" });
    fireEvent.click(play);
    expect(onPlayAll).toHaveBeenCalledWith([dub], pack.id);
    expect(activate).toHaveBeenCalledWith([dub], pack.id);
    rerender(<PackWorkspace {...props} activePackId={pack.id} playback={{ ...playback, nowPlayingId: dub.id, isPlaying: true }} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause pack" }));
    expect(onPlay).toHaveBeenCalledWith(dub);
    expect(onPlayAll).toHaveBeenCalledOnce();
  });

  it.each(["dub", "stems-presets", "vocal"] as const)("uses orange for the %s pack view Share pack action", (kind) => {
    render(<PackView pack={{ ...pack, kind, status: "published" }} authenticated owner playback={playback}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
      onDownloadDub={vi.fn()} onRefresh={vi.fn()} />);
    expect(screen.getByRole("button", { name: kind === "stems-presets" ? "Share bundle" : "Share pack", exact: true })).toHaveClass("button--primary");
  });

  it("deletes a workspace pack after confirmation and refreshes the collection", async () => {
    const changed = vi.fn().mockResolvedValue(undefined);
    mocks.request.mockImplementation(async (_path: string, method: string) => {
      if (method === "DELETE") {
        mocks.request.mockResolvedValue({ packs: [] });
        return undefined;
      }
      return { packs: [pack] };
    });
    render(<PackWorkspace username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
      onDownloadDub={vi.fn()} onCommunityChange={changed} />);
    fireEvent.click(await screen.findByRole("button", { name: "More actions for Night sessions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete pack" }));
    expect(mocks.request.mock.calls.some(([, method]) => method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete pack" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: pack.title })).not.toBeInTheDocument());
    expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "DELETE");
    expect(changed).toHaveBeenCalledOnce();
  });

  it("updates owner download statistics from community snapshots without showing another owner's statistics", async () => {
    const initial = { ...pack, zipDownloads: 1 };
    const props = { username: "amber", approved: true, dubs: [dub], artists, buddies: [], playback,
      onPlay: vi.fn(), onPlayAll: vi.fn(), onSeek: vi.fn(), onVolume: vi.fn(), onDownloadDub: vi.fn(), onCommunityChange: vi.fn() };
    mocks.request.mockResolvedValue({ packs: [initial, { ...pack, id: "shared", title: "Shared release", ownerUsername: "someone", zipDownloads: 9 }] });
    const { rerender } = render(<PackWorkspace {...props} communityPacks={[initial]} />);
    const statistics = await screen.findByRole("region", { name: `Download statistics for ${pack.title}` });
    expect(within(statistics).getByText("Whole-pack ZIP downloads").nextElementSibling).toHaveTextContent("1");
    expect(screen.queryByRole("region", { name: "Download statistics for Shared release" })).not.toBeInTheDocument();
    rerender(<PackWorkspace {...props} communityPacks={[{ ...initial, zipDownloads: 2, items: [{ dub: { ...dub, downloads: 4 } }] }]} />);
    expect(within(statistics).getByText("Whole-pack ZIP downloads").nextElementSibling).toHaveTextContent("2");
    expect(within(statistics).getByRole("row", { name: "Night Drive 4" })).toBeVisible();
  });

  it("opens a workspace pack in the window system without changing playback or navigating inline", async () => {
    const onOpenPack = vi.fn();
    const onPlayAll = vi.fn();
    mocks.request.mockResolvedValue({ packs: [pack] });
    render(<PackWorkspace username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback}
      onOpenPack={onOpenPack} onPlay={vi.fn()} onPlayAll={onPlayAll} onSeek={vi.fn()} onVolume={vi.fn()}
      onDownloadDub={vi.fn()} onCommunityChange={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Open pack: .+$/ }));
    expect(onOpenPack).toHaveBeenCalledWith(pack);
    expect(onPlayAll).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Packs" })).toBeVisible();
  });
  it.each(["dub", "stems-presets", "vocal"] as const)("edits an owned published %s pack directly from the workspace and persists changes", async (kind) => {
    const typedDub = { ...dub, mediaKind: kind };
    const published: Pack = { ...pack, kind, items: [{ dub: typedDub }], status: "published", licence: "Original productions." };
    const updated = { ...published, title: "Updated release" };
    const onCommunityChange = vi.fn().mockResolvedValue(undefined);
    mocks.request.mockImplementation(async (path: string, method: string) => method === "PATCH"
      ? { pack: updated } : path === "/api/packs/pack" ? { pack: published }
        : { packs: [published, { ...published, id: "shared", title: "Someone else's pack", ownerUsername: "someone" }] });
    render(<PackWorkspace username="amber" dubs={[typedDub]} artists={artists} buddies={[]} playback={playback}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
      onDownloadDub={vi.fn()} onCommunityChange={onCommunityChange} />);
    const card = await screen.findByRole("heading", { name: pack.title });
    expect(screen.queryByRole("button", { name: "Edit pack" })).not.toBeInTheDocument();
    const actions = within(card.closest("article")!);
    fireEvent.click(actions.getByRole("button", { name: "More actions for Night sessions" }));
    expect(screen.getByRole("menuitem", { name: "Delete pack" })).toBeVisible();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
    expect(await screen.findByLabelText("Pack title")).toHaveValue(pack.title);
    expect(screen.getByLabelText("Pack type")).toHaveValue(kind);
    fireEvent.change(screen.getByLabelText("Pack title"), { target: { value: updated.title } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH",
      expect.objectContaining({ title: updated.title, kind, dubIds: ["one"] })));
    expect(await screen.findByRole("heading", { name: updated.title })).toBeVisible();
    expect(onCommunityChange).toHaveBeenCalledOnce();
    expect(mocks.request.mock.calls.some(([, method]) => method === "POST")).toBe(false);
  });

  it("does not open another member's pack for editing", async () => {
    const other = { ...pack, ownerUsername: "someone" };
    const onOpened = vi.fn();
    mocks.request.mockResolvedValue({ packs: [other] });
    render(<PackWorkspace username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback}
      editPack={other} onOpened={onOpened} onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
      onDownloadDub={vi.fn()} onCommunityChange={vi.fn()} />);
    await screen.findByRole("heading", { name: other.title });
    expect(screen.queryByLabelText("Pack title")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit pack" })).not.toBeInTheDocument();
    expect(onOpened).not.toHaveBeenCalled();
  });

  it("keeps the editor open without publishing when the details form is submitted", () => {
    const { container } = render(<PackEditor {...editorProps} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(screen.getByRole("heading", { name: "Add tracks" })).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("shows a clear empty search and starts queued uploads on demand", async () => {
    let finish!: (value: { uploadId: string }) => void;
    mocks.duration.mockResolvedValue(60);
    mocks.upload.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    mocks.request.mockResolvedValue({ pack });
    render(<PackEditor {...editorProps} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search your uploads" }), { target: { value: "missing" } });
    expect(screen.getByText("No uploads match your search.")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [new File(["audio"], "New.wav")] } });
    expect(mocks.upload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    expect(screen.getByRole("heading", { name: "Add tracks" })).toBeVisible();
    expect(screen.getByRole("button", { name: /Upload .* queued files?/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    await act(async () => finish({ uploadId: "new" }));
    expect(await screen.findByText("All files uploaded and saved.")).toBeVisible();
    expect(mocks.upload).toHaveBeenCalledOnce();
  });

  it("protects unsaved file metadata when cancelling the editor", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<PackEditor {...editorProps} />);
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Edit details for Night Drive" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "New title" } });
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Unsaved edits"));
    expect(screen.getByLabelText("Title")).toHaveValue("New title");
    confirm.mockRestore();
  });

  it.each([
    ["stems-presets", "draft"], ["stems-presets", "published"], ["vocal", "draft"], ["vocal", "published"],
  ] as const)("validates %s licensing on form submission for a %s pack", async (kind, status) => {
    const { container } = render(<PackEditor {...editorProps} pack={{ ...pack, kind, status, licence: " " }} />);
    for (const advance of [
      () => { fireEvent.change(screen.getByLabelText("Usage licence"), { target: { value: "  " } }); fireEvent.submit(container.querySelector("form")!); },
      () => fireEvent.submit(container.querySelector("form")!),
    ]) {
      advance();
      expect(await screen.findByRole("alert")).toHaveTextContent("Provide usage licence terms");
      expect(screen.getByLabelText("Usage licence")).toBeVisible();
    }
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Usage licence"), { target: { value: "Use in original productions only." } });
    expect(screen.getByLabelText("Usage licence")).toHaveValue("Use in original productions only.");
    expect(screen.getByRole("heading", { name: kind === "vocal" ? "Add vocals" : "Add samples" })).toBeVisible();
  });

  it("checks all queued metadata before saving or uploading and stays on Add files when invalid", async () => {
    render(<PackEditor {...editorProps} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [new File(["audio"], "New.wav")] } });
    fireEvent.change(screen.getByLabelText("File title"), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    expect(await screen.findByText("New.wav: Provide a title and artist.")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Add tracks" })).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("requires recipient confirmation before uploading published private files", async () => {
    render(<PackEditor {...editorProps} pack={{ ...pack, status: "published", distribution: "private",
      grants: [{ id: "friend", username: "friend", displayName: "Friend" }] }} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [new File(["audio"], "Private.wav")] } });
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that existing recipients");
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("switches compatible pack type without uploading again and requires explicit sample usage terms", async () => {
    const vocal = { ...dub, mediaKind: "vocal" as const, distribution: "private" as const };
    render(<PackEditor {...editorProps} pack={{ ...pack, kind: "vocal", distribution: "private", items: [{ dub: vocal }] }} dubs={[vocal]} />);
    fireEvent.change(screen.getByLabelText("Pack type"), { target: { value: "stems-presets" } });
    expect(screen.getByLabelText(/Usage licence/)).toBeVisible();
    fireEvent.change(screen.getByLabelText(/Usage licence/), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Publish pack" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Provide usage licence terms");
    expect(screen.getByLabelText("Usage licence")).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Usage licence/), { target: { value: "Use in original productions; no standalone resale." } });
    expect(screen.getByText("Audience: Private only.")).toBeVisible();
    mocks.request.mockResolvedValue({ pack: { ...pack, kind: "stems-presets", distribution: "private" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH", expect.objectContaining({ kind: "stems-presets", distribution: "private", dubIds: ["one"], licence: "Use in original productions; no standalone resale." })));
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("reorders files accessibly and prevents incompatible existing dubs being selected", async () => {
    const second = { ...dub, id: "two", title: "Sunrise" };
    const privateDub = { ...dub, id: "private", title: "Secret", distribution: "private" as const };
    render(<PackEditor {...editorProps} pack={{ ...pack, items: [{ dub }, { dub: second }] }} dubs={[dub, second, privateDub]} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    expect(screen.getByRole("checkbox", { name: /Secret/ })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Move Sunrise up" }));
    mocks.request.mockResolvedValue({ pack });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH", expect.objectContaining({ dubIds: ["two", "one"] })));
  });

  it("reorders by dragging the handle and persists the new order only on save", async () => {
    const second = { ...dub, id: "two", title: "Sunrise" };
    const third = { ...dub, id: "three", title: "Midnight" };
    const ordered = { ...pack, items: [{ dub: second }, { dub: third }, { dub }] };
    mocks.request.mockResolvedValue({ pack: ordered });
    render(<PackEditor {...editorProps} pack={{ ...pack, items: [{ dub }, { dub: second }, { dub: third }] }} dubs={[dub, second, third]} />);
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    const list = screen.getByRole("list", { name: "Pack files in playing order" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((item) => item.querySelector(".pack-order__position")?.textContent)).toEqual(["1", "2", "3"]);
    const transfer = { setData: vi.fn(), getData: vi.fn(() => ""), effectAllowed: "", dropEffect: "" };
    vi.spyOn(items[2], "getBoundingClientRect").mockReturnValue({
      top: 100, height: 40, bottom: 140, left: 0, right: 200, width: 200, x: 0, y: 100, toJSON: () => ({}),
    } as DOMRect);
    fireEvent.dragStart(screen.getByRole("button", { name: "Drag to reorder Night Drive" }), { dataTransfer: transfer });
    expect(transfer.setData).toHaveBeenCalledWith("text/plain", "one");
    const over = new MouseEvent("dragover", { bubbles: true, cancelable: true, clientY: 135 });
    Object.defineProperty(over, "dataTransfer", { value: transfer });
    fireEvent(items[2], over);
    expect(items[2]).toHaveClass("sortable-list__item--drop-after");
    const drop = new MouseEvent("drop", { bubbles: true, cancelable: true, clientY: 135 });
    Object.defineProperty(drop, "dataTransfer", { value: transfer });
    fireEvent(items[2], drop);
    const reordered = within(list).getAllByRole("listitem");
    expect(reordered.map((item) => item.querySelector(".pack-order__position")?.textContent)).toEqual(["1", "2", "3"]);
    expect(within(list).getByRole("button", { name: "Drag to reorder Night Drive" })).toBeDefined();
    expect(reordered[2].textContent).toContain("Night Drive");
    expect(screen.getByRole("status")).toHaveTextContent("Night Drive moved to position 3 of 3.");
    expect(mocks.request).not.toHaveBeenCalled();
    expect(screen.getByText(/Unsaved changes/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH",
      expect.objectContaining({ dubIds: ["two", "three", "one"] })));
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });

  it("reorders from the drag handle with the keyboard, keeps focus, and persists on save", async () => {
    const second = { ...dub, id: "two", title: "Sunrise" };
    const third = { ...dub, id: "three", title: "Midnight" };
    const ordered = { ...pack, items: [{ dub: second }, { dub }, { dub: third }] };
    mocks.request.mockResolvedValue({ pack: ordered });
    render(<PackEditor {...editorProps} pack={{ ...pack, items: [{ dub }, { dub: second }, { dub: third }] }} dubs={[dub, second, third]} />);
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    const handle = screen.getByRole("button", { name: "Drag to reorder Night Drive" });
    handle.focus();
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(screen.getByRole("button", { name: "Drag to reorder Night Drive" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Night Drive moved to position 2 of 3.");
    const list = screen.getByRole("list", { name: "Pack files in playing order" });
    expect(within(list).getAllByRole("listitem")[0].textContent).toContain("Sunrise");
    expect(mocks.request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Move Midnight up" }));
    expect(within(list).getAllByRole("listitem")[1].textContent).toContain("Midnight");
    fireEvent.click(screen.getByRole("button", { name: "Move Midnight down" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH",
      expect.objectContaining({ dubIds: ["two", "one", "three"] })));
  });

  it("retains successful uploads, retries failures only, and blocks partial publication", async () => {
    const newDub = { ...dub, id: "new", title: "New" };
    mocks.duration.mockResolvedValue(60);
    mocks.upload.mockResolvedValueOnce({ uploadId: "upload" }).mockRejectedValueOnce(new Error("Network interrupted")).mockResolvedValueOnce({ uploadId: "retry" });
    mocks.request.mockImplementation(async (path: string) => path.endsWith("/tracks")
      ? { pack: { ...pack, items: [{ dub }, { dub: newDub }] } } : { pack });
    render(<PackEditor {...editorProps} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [new File(["one"], "New.wav"), new File(["two"], "Again.wav")] } });
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    await screen.findByText("1 file upload failed. Successful files are saved; retry only failed files.");
    expect(screen.getByText("Uploaded")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    await screen.findByText("All files uploaded and saved.");
    expect(mocks.upload).toHaveBeenCalledTimes(3);
    expect(mocks.upload.mock.calls[2][0].name).toBe("Again.wav");
  });

  it("reuses the uploaded binary when retrying a failed track attachment", async () => {
    const updated = { ...pack, items: [{ dub }, { dub: { ...dub, id: "attached", title: "Retry" } }] };
    let attachments = 0;
    mocks.duration.mockResolvedValue(60);
    mocks.upload.mockResolvedValueOnce({ uploadId: "cached-audio" });
    mocks.request.mockImplementation(async (path: string) => {
      if (!path.endsWith("/tracks")) return { pack };
      if (++attachments === 1) throw new Error("Attachment interrupted");
      return { pack: updated };
    });
    render(<PackEditor {...editorProps} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [new File(["audio"], "Retry.wav")] } });
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    await screen.findByText(/1 file upload failed/);
    expect(screen.getByRole("heading", { name: "Add tracks" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Upload .* queued files?/ }));
    await screen.findByText("All files uploaded and saved.");
    expect(mocks.upload).toHaveBeenCalledOnce();
    expect(mocks.request.mock.calls.filter(([path]) => path.endsWith("/tracks"))).toEqual([
      ["/api/packs/pack/tracks", "POST", expect.objectContaining({ uploadId: "cached-audio" })],
      ["/api/packs/pack/tracks", "POST", expect.objectContaining({ uploadId: "cached-audio" })],
    ]);
  });

  it("requires confirmation before published private additions reach existing recipients", async () => {
    const privateDub = { ...dub, distribution: "private" as const };
    const other = { ...privateDub, id: "two", title: "New private dub" };
    const privatePack: Pack = { ...pack, status: "published", distribution: "private", items: [{ dub: privateDub }], grants: [{ id: "holik", username: "holik", displayName: "Holik" }] };
    render(<PackEditor {...editorProps} pack={privatePack} dubs={[privateDub, other]} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    fireEvent.click(screen.getByRole("checkbox", { name: /New private dub/ }));
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Grant existing pack recipients/ }));
    expect(screen.getByRole("button", { name: "Save changes" })).not.toBeDisabled();
  });

  it("loads the current saved pack before editing and lets failed loads be retried", async () => {
    const latest = { ...pack, title: "Latest saved title", description: "Latest saved description" };
    mocks.request.mockImplementation(async (path: string) => path === "/api/packs" ? { packs: [pack] } : Promise.reject(new Error("Connection interrupted")));
    render(<PackWorkspace username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()}
      onDownloadDub={vi.fn()} onCommunityChange={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "More actions for Night sessions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Connection interrupted");
    expect(screen.queryByLabelText("Pack title")).not.toBeInTheDocument();
    mocks.request.mockResolvedValue({ pack: latest });
    fireEvent.click(screen.getByRole("button", { name: "Retry loading pack" }));
    expect(await screen.findByLabelText("Pack title")).toHaveValue(latest.title);
    expect(screen.getByLabelText("Description")).toHaveValue(latest.description);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Release details" })).toHaveFocus());
  });

  it("saves published edits with PATCH only, including form submission, without republishing", async () => {
    const published = { ...pack, status: "published" as const };
    const updated = { ...published, title: "Saved title" };
    mocks.request.mockResolvedValue({ pack: updated });
    const onSaved = vi.fn();
    const { container } = render(<PackEditor {...editorProps} pack={published} onSaved={onSaved} />);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save & publish" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Pack title"), { target: { value: updated.title } });
    expect(screen.getByRole("heading", { name: "Release details" })).toBeVisible();
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH", expect.objectContaining({ title: updated.title }));
  });

  it("retains edits after a failed save and confirms cancel only while there are unsaved changes", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const onClose = vi.fn();
    const onSaved = vi.fn();
    mocks.request.mockRejectedValue(new Error("Save interrupted"));
    render(<PackEditor {...editorProps} pack={{ ...pack, status: "published" }} onClose={onClose} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("Pack title"), { target: { value: "Keep my changes" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Save interrupted");
    expect(screen.getByLabelText("Pack title")).toHaveValue("Keep my changes");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Pack title"), { target: { value: pack.title } });
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSaved).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("retries community refresh after a successful save without saving the pack a second time", async () => {
    const published = { ...pack, status: "published" as const };
    const updated = { ...published, title: "Committed title" };
    const onSaved = vi.fn();
    const onCommunityChange = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValue(undefined);
    mocks.request.mockResolvedValue({ pack: updated });
    render(<PackEditor {...editorProps} pack={published} onSaved={onSaved} onCommunityChange={onCommunityChange} />);
    fireEvent.change(screen.getByLabelText("Pack title"), { target: { value: updated.title } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your pack was saved");
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Retry refresh" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(onCommunityChange).toHaveBeenCalledTimes(2);
  });
});

describe("Pack viewing and discovery", () => {
  const props = { pack: { ...pack, status: "published" as const }, authenticated: true, owner: true, playback,
    onPlay: vi.fn(), onPlayAll: vi.fn(), onSeek: vi.fn(), onVolume: vi.fn(), onDownloadDub: vi.fn(),
    onRefresh: vi.fn().mockResolvedValue(undefined), onEdit: vi.fn() };
  it.each(["dub", "stems-presets", "vocal"] as const)("uses the shared %s pack playback button to pause and resume the selected file", (kind) => {
    const active = { ...props.pack, kind };
    const onActivateQueue = vi.fn(() => true);
    const { rerender } = render(<PackView {...props} pack={active} activePackId="pack"
      playback={{ ...playback, nowPlayingId: dub.id, isPlaying: true }} onActivateQueue={onActivateQueue} />);
    const pause = screen.getByRole("button", { name: "Pause pack" });
    expect(pause).toHaveClass("button--audio", `media-kind--${kind}`);
    fireEvent.click(pause);
    expect(props.onPlay).toHaveBeenLastCalledWith(dub);
    expect(props.onPlayAll).not.toHaveBeenCalled();
    expect(onActivateQueue).toHaveBeenCalledWith([dub], "pack");
    rerender(<PackView {...props} pack={active} activePackId="pack" playback={{ ...playback, nowPlayingId: dub.id, isPlaying: false }}
      onActivateQueue={onActivateQueue} />);
    fireEvent.click(screen.getByRole("button", { name: "Play all" }));
    expect(props.onPlay).toHaveBeenLastCalledWith(dub);
  });
  it("uses ordered playlist DubCards wired to pack playback, sample keys and downloads", async () => {
    const second = { ...dub, id: "two", title: "Sunrise" };
    render(<PackView {...props} pack={{ ...props.pack, kind: "stems-presets", items: [{ dub, key: "F minor" }, { dub: second }] }}
      playback={{ ...playback, nowPlayingId: dub.id, isPlaying: true, currentTime: 30, duration: 120 }} />);
    const list = screen.getByRole("list", { name: "Bundle files" });
    const cards = within(list).getAllByRole("article");
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual(["Night Drive", "Sunrise"]);
    expect(cards[0]).toHaveClass("dub-card--playlist", "dub-card--current");
    expect(within(cards[0]).getByText("F minor")).toBeVisible();
    fireEvent.click(within(cards[0]).getByRole("button", { name: "Pause" }));
    expect(props.onPlay).toHaveBeenCalledWith(dub);
    fireEvent.keyDown(within(cards[0]).getByRole("slider", { name: "Night Drive playback progress" }), { key: "End" });
    expect(props.onSeek).toHaveBeenCalledWith(1, dub);
    fireEvent.click(within(cards[1]).getByRole("button", { name: "Download · Like" }));
    await waitFor(() => expect(props.onDownloadDub).toHaveBeenCalledWith(second));
    await screen.findByText("Sunrise downloaded.");
  });

  it("routes guest individual downloads through sign-in with the pack return link", () => {
    render(<PackView {...props} authenticated={false} />);
    const card = screen.getByRole("article", { name: "Night Drive" });
    fireEvent.click(within(card).getByRole("button", { name: "Download · Like" }));
    expect(window.location.hash).toBe("#sign-in?pack=pack");
    expect(props.onDownloadDub).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/");
  });

  it("lets owners play drafts without enabling unpublished downloads or sharing", () => {
    render(<PackView {...props} pack={pack} />);
    const card = screen.getByRole("article", { name: "Night Drive" });
    expect(within(card).getByRole("button", { name: "Play" })).toBeEnabled();
    fireEvent.click(within(card).getByRole("button", { name: "Play" }));
    expect(props.onPlay).toHaveBeenCalledWith(dub);
    expect(within(card).getByRole("button", { name: "Download · Like" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Share pack" })).not.toBeInTheDocument();
  });

  it("keeps draft playback disabled for non-owners", () => {
    render(<PackView {...props} pack={pack} owner={false} />);
    expect(within(screen.getByRole("article", { name: "Night Drive" })).getByRole("button", { name: "Play" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Play all" })).not.toBeInTheDocument();
  });

  it("plays files in pack order and offers a manual clipboard fallback", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) } });
    render(<PackView {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Play all" }));
    expect(props.onPlayAll).toHaveBeenCalledWith([dub], "pack");
    fireEvent.click(screen.getByRole("button", { name: "Share pack" }));
    fireEvent.click(screen.getByRole("button", { name: "External link" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Use Select link and copy it manually");
    fireEvent.click(screen.getByRole("button", { name: "Select link" }));
    expect(screen.getByLabelText("Pack share link")).toHaveFocus();
  });

  it("guards duplicate archive requests and only announces confirmed downloads", async () => {
    let finish!: () => void;
    mocks.download.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(<PackView {...props} />);
    const button = screen.getByRole("button", { name: "Download Pack" });
    expect(button).toHaveClass("button--primary");
    expect(button.querySelector("svg")).not.toBeNull();
    fireEvent.click(button); fireEvent.click(button);
    expect(mocks.download).toHaveBeenCalledOnce();
    expect(button).toBeDisabled();
    await act(async () => finish());
    expect(await screen.findByRole("status")).toHaveTextContent("Pack downloaded");
  });

  it("keeps private links out of sharing and exposes direct recipient revocation", async () => {
    const privatePack: Pack = { ...props.pack, distribution: "private", grants: [{ id: "user", username: "holik", displayName: "Holik" }] };
    mocks.request.mockResolvedValue({ pack: privatePack });
    render(<PackView {...props} pack={privatePack} />);
    fireEvent.click(screen.getByRole("button", { name: "Manage access · 1" }));
    expect(screen.queryByRole("button", { name: "External link" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Revoke pack access for Holik" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack/grants/user", "DELETE"));
  });

  it("requires explicit access confirmation before adding more private recipients", async () => {
    const privatePack: Pack = { ...props.pack, distribution: "private", grants: [{ id: "old", username: "old", displayName: "Existing recipient" }] };
    const buddy = { id: "new", userId: "new-user", username: "new", displayName: "New Friend", genre: "", role: "", bio: "", groups: [], presence: "online" as const };
    mocks.request.mockResolvedValue({ pack: privatePack });
    render(<PackView {...props} pack={privatePack} buddies={[buddy]} />);
    fireEvent.click(screen.getByRole("button", { name: "Share pack" }));
    fireEvent.click(screen.getByRole("button", { name: "Share with friends" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /New Friend/ }));
    const send = screen.getByRole("button", { name: "Send pack" });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Grant selected friends access to all current files in this private pack/ }));
    fireEvent.click(send);
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/conversations/new/messages", "POST", {
      text: "Shared a Dub Pack: Night sessions", packId: "pack", confirmPackAccess: true,
    }));
  });

  it("loads saved drafts and filters Dub versus Stems/Presets Bundles", async () => {
    const sample = { ...pack, id: "stems-presets", kind: "stems-presets", title: "Drums" };
    mocks.request.mockImplementation(async (path: string) => path === "/api/packs/stems-presets" ? { pack: sample } : { packs: [pack, sample] });
    render(<PackWorkspace username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()} onDownloadDub={vi.fn()} onCommunityChange={vi.fn()} />);
    await screen.findByRole("heading", { name: "Drums" });
    fireEvent.change(screen.getByLabelText("Pack type filter"), { target: { value: "stems-presets" } });
    expect(screen.queryByRole("heading", { name: pack.title })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open bundle: Drums" }));
    expect(screen.getByRole("article", { name: "Stems/Presets Bundle: Drums" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Continue editing" }));
    expect(await screen.findByLabelText("Pack type")).toHaveValue("stems-presets");
  });

  it("explains empty filtered pack results and clears the filters", async () => {
    mocks.request.mockResolvedValue({ packs: [pack] });
    render(<PackWorkspace username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()} onDownloadDub={vi.fn()} onCommunityChange={vi.fn()} />);
    await screen.findByRole("heading", { name: pack.title });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search packs" }), { target: { value: "nothing" } });
    expect(screen.getByRole("heading", { name: "No matching packs" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("heading", { name: pack.title })).toBeVisible();
  });

  it("prevents adding duplicate or incompatible dubs from the pack picker", async () => {
    mocks.request.mockResolvedValue({ packs: [pack, { ...pack, id: "private", title: "Private pack", distribution: "private", items: [] }] });
    render(<PackWorkspace username="amber" dubs={[dub]} artists={artists} buddies={[]} playback={playback} pendingDub={dub}
      onPlay={vi.fn()} onPlayAll={vi.fn()} onSeek={vi.fn()} onVolume={vi.fn()} onDownloadDub={vi.fn()} onCommunityChange={vi.fn()} />);
    expect(await screen.findByRole("button", { name: "Already in pack" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add selected dub" })).toBeDisabled();
    expect(screen.getByText("This pack has an incompatible media type or audience.")).toBeVisible();
  });
});

describe("Add page audio panels", () => {
  const transfer = (files: File[]) => ({
    dataTransfer: { files, types: ["Files"], dropEffect: "", effectAllowed: "", setData: vi.fn(), getData: vi.fn(() => "") },
  });

  it("swaps the empty audio panel for rows with a compact add-more target", () => {
    render(<PackEditor {...editorProps} pack={{ ...pack, items: [] }} dubs={[]} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    expect(screen.getByText("Drop audio files here")).toBeVisible();
    const zone = screen.getByLabelText("Upload audio files").closest(".dropzone")!;
    fireEvent.drop(zone, transfer([new File(["audio"], "Dropped.wav", { type: "audio/wav" })]));
    expect(screen.queryByText("Drop audio files here")).not.toBeInTheDocument();
    expect(screen.getByTitle("Dropped.wav")).toHaveTextContent("Dropped");
    expect(screen.getByText("Add more files")).toBeVisible();
    expect(screen.getByText("WAV · 0.0 MB")).toBeVisible();
    expect(screen.getByText("1 file staged - 0.0 MB total.")).toBeVisible();
  });

  it("allows the same file again after removing its staged row", () => {
    render(<PackEditor {...editorProps} pack={{ ...pack, items: [] }} dubs={[]} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    const file = new File(["audio"], "Dropped.wav", { type: "audio/wav" });
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [file] } });
    expect(screen.getByTitle("Dropped.wav")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Remove Dropped.wav" }));
    expect(screen.getByText("Drop audio files here")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [file] } });
    expect(screen.getByTitle("Dropped.wav")).toBeVisible();
  });

  it("rejects files picked through the dialog with the same rules as drops", () => {
    render(<PackEditor {...editorProps} pack={{ ...pack, items: [] }} dubs={[]} />);
    fireEvent.click(screen.getByText("Choose existing uploads"));
    fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files: [new File(["x"], "notes.txt", { type: "text/plain" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/not a supported file type/);
    expect(screen.queryByTitle("notes.txt")).not.toBeInTheDocument();
    expect(screen.getByText("Drop audio files here")).toBeVisible();
  });

  it("replaces the bundle panel with file rows and a compact add-more target", () => {
    render(<StemBundleUpload buddies={[{ id: "friend", userId: "user-ben", username: "ben", displayName: "Ben", presence: "online", genre: "", role: "", bio: "", groups: [] }]}
      groups={[]} onSend={vi.fn()} onCreateGroup={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByText("Drop stems or preset ZIPs here")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Audio stems and preset ZIPs"), { target: { files: [new File(["audio"], "stem.wav", { type: "audio/wav" })] } });
    expect(screen.queryByText("Drop stems or preset ZIPs here")).not.toBeInTheDocument();
    expect(screen.getByTitle("stem.wav")).toBeVisible();
    expect(screen.getByText("Add more files")).toBeVisible();
    expect(screen.getByText("Audio stem · 0.0 MB · Ready")).toBeVisible();
  });
});

it("edits a preset-only private bundle without changing files or recipients", async () => {
  const bundle = { ...pack, status: "published" as const, distribution: "private" as const, kind: "stems-presets" as const,
    licence: "", items: [], presets: [{ id: "1", name: "Bass.zip", bytes: 42, downloadUrl: "/preset" }] };
  mocks.request.mockResolvedValue({ pack: bundle });
  render(<PackEditor {...editorProps} pack={bundle} />);
  expect(screen.getByText("Bass.zip")).toBeVisible();
  fireEvent.click(screen.getByLabelText("Allow downloads"));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("/api/packs/pack", "PATCH", { title: pack.title, licence: "", allowDownloads: false }));
});

it("links mobile review to a missing licence without clearing the pack", async () => {
  const vocal = { ...dub, mediaKind: "vocal" as const };
  render(<Modal isOpen presentation="page" hidePageActions title="Add Vocal Pack" onClose={vi.fn()}>
    <PackEditor {...editorProps} dubs={[vocal]} pack={{ ...pack, kind: "vocal", items: [{ dub: vocal }] }} />
  </Modal>);
  fireEvent.click(screen.getByRole("button", { name: "Review · 1" }));
  fireEvent.click(screen.getByRole("button", { name: /Add a usage licence/ }));
  await waitFor(() => expect(screen.getByLabelText("Usage licence")).toHaveFocus());
  fireEvent.change(screen.getByLabelText("Usage licence"), { target: { value: "Credit the vocalist" } });
  expect(screen.getByRole("button", { name: "Review" })).toBeVisible();
  expect(screen.getByLabelText("Pack title")).toHaveValue(pack.title);
});

it("retries just the requested failed file in a multi-file queue", async () => {
  mocks.duration.mockResolvedValue(60);
  mocks.upload.mockRejectedValueOnce(new Error("First failed")).mockRejectedValueOnce(new Error("Second failed"))
    .mockResolvedValueOnce({ uploadId: "second-retry" });
  mocks.request.mockResolvedValue({ pack });
  render(<PackEditor {...editorProps} />);
  const files = ["First.wav", "Second.wav"].map(name => new File(["audio"], name, { type: "audio/wav" }));
  fireEvent.change(screen.getByLabelText("Upload audio files"), { target: { files } });
  fireEvent.click(screen.getByRole("button", { name: "Upload 2 queued files" }));
  await screen.findByText(/2 file uploads failed/);
  fireEvent.click(screen.getByRole("button", { name: "Retry Second.wav" }));
  await screen.findByText("File uploaded and saved.");
  expect(mocks.upload).toHaveBeenCalledTimes(3);
  expect(mocks.upload.mock.calls[2][0]).toBe(files[1]);
  expect(screen.getByRole("button", { name: "Retry First.wav" })).toBeEnabled();
});
