import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DubUploadForm, type DubUploadFormValues } from "./DubUploadForm";
import type { Buddy, Dub } from "../../types/domain";

const buddies: Buddy[] = [
  { id: "friend-1", userId: "user-1", username: "meladee", displayName: "Meladee", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] },
  { id: "friend-2", userId: "user-2", username: "holik", displayName: "Holik", presence: "offline", genre: "Jungle", role: "DJ", bio: "", groups: [] },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DubUploadForm", () => {
  it("accepts a dropped audio file, fills an empty title, and rejects unsupported drops", () => {
    render(<DubUploadForm artists={[{ id: "artist", name: "Artist" }]} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const zone = screen.getByLabelText(/Audio file/).closest(".dropzone")!;
    const transfer = (files: File[]) => ({
      dataTransfer: { files, types: ["Files"], dropEffect: "", effectAllowed: "", setData: vi.fn(), getData: vi.fn(() => "") },
    });
    fireEvent.drop(zone, transfer([new File(["x"], "notes.txt", { type: "text/plain" })]));
    expect(screen.getByText(/not a supported file type/)).toBeVisible();
    fireEvent.drop(zone, transfer([new File(["audio"], "Night Drive.wav", { type: "audio/wav" })]));
    expect(screen.queryByText(/not a supported file type/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Track title")).toHaveValue("Night Drive");
  });

  it("seeds the audio file from an initially dropped file", () => {
    const seeded = new File(["audio"], "Seeded Take.wav", { type: "audio/wav" });
    render(<DubUploadForm artists={[{ id: "artist", name: "Artist" }]} initialAudioFile={seeded} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText("Track title")).toHaveValue("Seeded Take");
  });

  it("keeps uploads general while the summary follows its media subject", () => {
    render(<DubUploadForm artists={[{ id: "artist", name: "Artist" }]} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Share dub" })).toHaveAttribute("data-action-domain", "general");
    fireEvent.change(screen.getByRole("combobox", { name: "Media type" }), { target: { value: "vocal" } });
    expect(screen.getByRole("region", { name: "Release summary" })).toHaveClass("media-kind--vocal");
    expect(screen.getByRole("button", { name: "Share vocal" })).toHaveAttribute("data-action-domain", "general");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveClass("button--secondary");
  });
  it.each(["friend-1", "group:studio"])("locks new vocal uploads to the private %s conversation without buddy pre-grants", async (id) => {
    const file = new File(["audio"], "take.wav", { type: "audio/wav" });
    vi.stubGlobal("FormData", class {
      get(name: string) { return ({ title: "Take", artistId: "artist-1", audioFile: file } as Record<string, unknown>)[name] ?? ""; }
    });
    const submit = vi.fn(async (_values: DubUploadFormValues) => false);
    const { container } = render(<DubUploadForm initialMediaKind="vocal" lockMediaKind conversation={{ id, name: "Studio" }}
      artists={[{ id: "artist-1", name: "Artist" }]} buddies={buddies} onSubmit={submit} onCancel={vi.fn()} />);
    expect(screen.getByText(/will be sent automatically to/)).toHaveTextContent("Studio");
    expect(screen.queryByRole("combobox", { name: "Distribution" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Send individually/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upload and send" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Upload and send" })).toHaveAttribute("data-action-domain", "general");
    fireEvent.submit(container.querySelector("form")!);
    await act(async () => {});
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ distribution: "private", mediaKind: "vocal", buddyIds: [] }));
    expect(submit.mock.lastCall?.[0].privateDelivery).toBeUndefined();
  });

  it("creates and edits individual vocals with explicit type and unchanged audience controls", async () => {
    const file = new File(["audio"], "vocal.wav", { type: "audio/wav" });
    vi.stubGlobal("FormData", class {
      get(name: string) { return ({ title: "Vocal take", artistId: "artist-1", audioFile: file } as Record<string, unknown>)[name] ?? ""; }
    });
    const onSubmit = vi.fn().mockResolvedValue(false);
    const { container, unmount } = render(<DubUploadForm initialMediaKind="vocal" artists={[{ id: "artist-1", name: "Artist" }]}
      buddies={buddies} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.queryByLabelText("Artist profile")).not.toBeInTheDocument();
    expect(container.querySelector('input[type="hidden"][name="artistId"]')).toHaveValue("artist-1");
    expect(screen.getByRole("combobox", { name: "Media type" })).toHaveValue("vocal");
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "private" } });
    fireEvent.submit(container.querySelector("form")!);
    await act(async () => {});
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ mediaKind: "vocal", distribution: "private", audioFile: file }));
    unmount();
    const dub: Dub = { id: "vocal", title: "Vocal", artist: "Artist", artistId: "artist-1", mediaKind: "vocal", uploader: "artist",
      uploaderDisplayName: "Artist", uploadedAt: "", bpm: 0, genre: "Vocal", duration: "1:00", likes: 0, downloads: 0, artwork: "", message: "" };
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ artistId: "artist-1" }));
    const edit = render(<DubUploadForm initialDub={dub} artists={[{ id: "different", name: "Other" }]} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.getByRole("combobox", { name: "Media type" })).toHaveValue("vocal");
    expect(screen.queryByLabelText("Artist profile")).not.toBeInTheDocument();
    expect(edit.container.querySelector('input[type="hidden"][name="artistId"]')).toHaveValue(dub.artistId);
    fireEvent.submit(edit.container.querySelector("form")!);
    await act(async () => {});
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ artistId: "artist-1" }));
    expect(onSubmit.mock.lastCall?.[0]).not.toHaveProperty("mediaKind");
    fireEvent.change(screen.getByRole("combobox", { name: "Media type" }), { target: { value: "dub" } });
    fireEvent.submit(edit.container.querySelector("form")!);
    await act(async () => {});
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ mediaKind: "dub" }));
  });

  it.each(["false", "rejection"])("preserves metadata, tags and selected files after %s", async (failure) => {
    const file = new File(["audio"], "keep.wav", { type: "audio/wav" });
    vi.stubGlobal("FormData", class {
      constructor(private form: HTMLFormElement) {}
      get(name: string) {
        if (name === "audioFile") return file;
        const field = this.form.elements.namedItem(name);
        return field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement
          ? field.value : null;
      }
    });
    const onSubmit = vi.fn()
      .mockImplementationOnce(() => failure === "false" ? false : Promise.reject(new Error("Upload unavailable.")))
      .mockResolvedValueOnce(true);
    const { container } = render(<DubUploadForm
      artists={[{ id: "artist-1", name: "Artist" }]} onCancel={vi.fn()} onSubmit={onSubmit}
    />);
    fireEvent.change(screen.getByLabelText("Track title"), { target: { value: "Keep title" } });
    fireEvent.click(screen.getByRole("button", { name: "Jungle" }));
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(failure === "false" ? "The dub could not be shared" : "Upload unavailable.");
    expect(screen.getByLabelText("Track title")).toHaveValue("Keep title");
    expect(screen.getByRole("button", { name: "Jungle" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.submit(container.querySelector("form")!);
    await act(async () => {});
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ title: "Keep title", tags: ["Jungle"], audioFile: file }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lets an artist publish exclusive A-List files and restricts edit recipients to members", async () => {
    const file = new File(["audio"], "track.wav", { type: "audio/wav" });
    vi.stubGlobal("FormData", class {
      get(name: string) {
        const values: Record<string, FormDataEntryValue | null> = { title: "Track", artistId: "artist-1", bpm: "", message: "", audioFile: file };
        return values[name] ?? null;
      }
    });
    const onSubmit = vi.fn().mockResolvedValue(false);
    const members = [{ ...buddies[1], id: "member:user-2", aListApproved: true }];
    const props = { artists: [{ id: "artist-1", name: "Artist" }], buddies, aListMembers: members, onCancel: vi.fn(), onSubmit };
    const { container, unmount } = render(<DubUploadForm {...props} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "alist" } });
    expect(screen.queryByRole("checkbox", { name: /Public/ })).not.toBeInTheDocument();
    fireEvent.submit(container.querySelector("form")!);
    await act(async () => {});
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ distribution: "alist", aListPublic: false }));
    unmount();
    const dub: Dub = { id: "dub", title: "Track", artist: "Artist", artistId: "artist-1", uploader: "artist", uploaderDisplayName: "Artist", uploadedAt: "", bpm: 0, genre: "Jungle", duration: "1:00", likes: 0, downloads: 0, artwork: "", message: "", distribution: "alist" };
    const edit = render(<DubUploadForm {...props} initialDub={dub} />);
    expect(screen.getByRole("checkbox", { name: /Holik/ })).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: /Meladee/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /Holik/ }));
    fireEvent.submit(edit.container.querySelector("form")!);
    await act(async () => {});
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ aListPublic: false, buddyIds: ["member:user-2"] }));
  });
  it("offers every audience without requiring publishing artists to be A-List members", () => {
    const props = { artists: [{ id: "artist-1", name: "Artist" }], onCancel: vi.fn(), onSubmit: vi.fn() };
    render(<DubUploadForm {...props} />);
    expect(screen.getByRole("combobox", { name: "Distribution" })).toHaveValue("worldwide");
    expect(screen.getByRole("option", { name: /Private/ })).toBeEnabled();
    expect(screen.getByRole("option", { name: /A-List/ })).toBeEnabled();
  });

  it("submits the selected private distribution", async () => {
    const onSubmit = vi.fn().mockResolvedValue(false);
    const file = new File(["audio"], "secret.wav", { type: "audio/wav" });
    vi.stubGlobal("FormData", class {
      constructor(private form: HTMLFormElement) {}
      get(name: string) {
        if (name === "audioFile") return file;
        const field = this.form.elements.namedItem(name);
        return field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement
          ? field.value : null;
      }
    });
    const { container } = render(<DubUploadForm artists={[{ id: "artist-1", name: "Artist" }]} buddies={buddies} initialBuddyIds={["friend-1"]} onCancel={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText("Track title"), { target: { value: "Secret dub" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "private" } });
    expect(screen.getByRole("checkbox", { name: /Meladee/ })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: /Holik/ }));
    expect(screen.getByText("2 friends selected")).toBeVisible();
    fireEvent.submit(container.querySelector("form")!);
    await act(async () => {});
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: "Secret dub", distribution: "private", buddyIds: ["friend-1", "friend-2"] }));
  });

  it("only offers friends for private uploads and preserves private selection when changing distribution", () => {
    render(<DubUploadForm artists={[{ id: "artist-1", name: "Artist" }]} buddies={buddies} onCancel={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.queryByRole("searchbox", { name: "Search friends" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "private" } });
    fireEvent.click(screen.getByRole("radio", { name: /Send individually/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "worldwide" } });
    expect(screen.queryByRole("searchbox", { name: "Search friends" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "private" } });
    expect(screen.getByRole("checkbox", { name: /Meladee/ })).toBeChecked();
  });

  it("explains that a private upload can be shared later if there are no friends", () => {
    render(<DubUploadForm artists={[{ id: "artist-1", name: "Artist" }]} onCancel={vi.fn()} onSubmit={vi.fn()} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Distribution" }), { target: { value: "private" } });
    expect(screen.getByText(/No friends yet/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Share dub" })).toBeEnabled();
  });

  it("keeps the form open and disabled while sharing, then resets on success", async () => {
    let finishSubmission: (result: boolean) => void = () => undefined;
    const file = new File(["audio"], "track.wav", { type: "audio/wav" });
    vi.stubGlobal("FormData", class {
      get(name: string) {
        const values: Record<string, FormDataEntryValue | null> = {
          title: "New track",
          artistId: "artist-1",
          bpm: "",
          message: "",
          audioFile: file,
          artworkFile: null,
        };
        return values[name] ?? null;
      }
    });
    const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => {
      finishSubmission = resolve;
    }));
    const { container } = render(
      <DubUploadForm
        artists={[{ id: "artist-1", name: "Artist" }]}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
        uploadProgress={{ phase: "uploading", fileName: "track.wav", progress: 24 }}
      />,
    );

    fireEvent.submit(container.querySelector("form")!);

    expect(await screen.findByText("Uploading track.wav")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sharing dub" })).toBeDisabled();
    expect(container.querySelector("fieldset")).toBeDisabled();
    await act(async () => finishSubmission(true));
    await screen.findByRole("button", { name: "Share dub" });
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      title: "New track",
      audioFile: file,
      tags: [],
    }));
  });

  it("supports selecting multiple predefined track tags", () => {
    const { container } = render(
      <DubUploadForm artists={[{ id: "artist-1", name: "Artist" }]} onCancel={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(container.querySelector(".dub-upload-form__field--bpm input")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Jump Up" }));
    fireEvent.click(screen.getByRole("button", { name: "Jungle" }));
    expect(screen.getByRole("button", { name: "Jump Up" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Jungle" })).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelectorAll(".tag-selector__options button[aria-pressed='true']")).toHaveLength(2);
  });
});

describe("DubUploadForm audio panel", () => {
  const transfer = (files: File[]) => ({
    dataTransfer: { files, types: ["Files"], dropEffect: "", effectAllowed: "", setData: vi.fn(), getData: vi.fn(() => "") },
  });
  const props = { artists: [{ id: "artist", name: "Artist" }], onSubmit: vi.fn(), onCancel: vi.fn() };

  it.each(["drop", "picker", "seed"])("submits the accepted MP3 through Upload and send after %s", async (source) => {
    const file = new File(["track"], "Night Drive.mp3", { type: "audio/mpeg" });
    const onSubmit = vi.fn(async (_values: DubUploadFormValues) => false);
    render(<DubUploadForm {...props} onSubmit={onSubmit} lockMediaKind conversation={{ id: "friend-1", name: "Studio" }}
      initialAudioFile={source === "seed" ? file : undefined} />);
    const input = screen.getByLabelText("Audio file");
    if (source === "drop") fireEvent.drop(input.closest(".dropzone")!, transfer([file]));
    if (source === "picker") fireEvent.change(input, { target: { files: [file] } });
    const send = screen.getByRole("button", { name: "Upload and send" });
    await act(async () => { fireEvent.click(send); });
    expect(onSubmit.mock.calls[0][0].audioFile).toBe(file);
    const replacement = new File(["next"], "Remix.wav", { type: "audio/wav" });
    fireEvent.change(screen.getByLabelText("Audio file"), { target: { files: [replacement] } });
    await act(async () => { fireEvent.click(send); });
    expect(onSubmit.mock.calls[1][0].audioFile).toBe(replacement);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByLabelText("Audio file")).toBeRequired();
    fireEvent.click(send);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("replaces the empty panel with a file row showing name, size and status", () => {
    render(<DubUploadForm {...props} />);
    const zone = screen.getByLabelText("Audio file").closest(".dropzone")!;
    fireEvent.drop(zone, transfer([new File(["audio"], "Night Drive.wav", { type: "audio/wav" })]));
    expect(screen.queryByText("Drop your dub here")).not.toBeInTheDocument();
    expect(screen.getByTitle("Night Drive.wav")).toHaveTextContent("Night Drive");
    expect(screen.getByText("0.0 MB · Ready")).toBeVisible();
    expect(screen.getByLabelText("Track title")).toHaveValue("Night Drive");
  });

  it("removes the selection, restores focus and allows same-file reselection", () => {
    const file = new File(["audio"], "Night Drive.wav", { type: "audio/wav" });
    render(<DubUploadForm {...props} />);
    const zone = screen.getByLabelText("Audio file").closest(".dropzone")!;
    fireEvent.drop(zone, transfer([file]));
    expect(screen.getByLabelText("Track title")).toHaveValue("Night Drive");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByText("Drop your dub here")).toBeVisible();
    expect(screen.getByLabelText("Track title")).toHaveValue("Night Drive");
    expect(document.activeElement).toBe(screen.getByLabelText("Audio file"));
    fireEvent.change(screen.getByLabelText("Audio file"), { target: { files: [file] } });
    expect(screen.queryByText("Drop your dub here")).not.toBeInTheDocument();
    expect(screen.getByTitle("Night Drive.wav")).toBeVisible();
  });

  it("opens the picker from Replace without clearing the selection", () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    render(<DubUploadForm {...props} />);
    const zone = screen.getByLabelText("Audio file").closest(".dropzone")!;
    fireEvent.drop(zone, transfer([new File(["audio"], "Night Drive.wav", { type: "audio/wav" })]));
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByTitle("Night Drive.wav")).toBeVisible();
    click.mockRestore();
  });

  it("rejects files picked through the dialog with the same rules as drops", () => {
    render(<DubUploadForm {...props} />);
    fireEvent.change(screen.getByLabelText("Audio file"), { target: { files: [new File(["x"], "notes.txt", { type: "text/plain" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/not a supported file type/);
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
  });

  it("shows an artwork preview for a picked image and rejects other files", () => {
    const original = URL.createObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:artwork-preview");
    render(<DubUploadForm {...props} />);
    const artwork = screen.getByLabelText("Track artwork");
    fireEvent.change(artwork, { target: { files: [new File(["x"], "cover.txt", { type: "text/plain" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/not a supported file type/);
    fireEvent.change(artwork, { target: { files: [new File(["img"], "cover.png", { type: "image/png" })] } });
    const preview = document.querySelector(".dub-upload-form__artwork-preview");
    expect(preview?.getAttribute("src")).toBe("blob:artwork-preview");
    const summary = screen.getByRole("region", { name: "Release summary" });
    expect(summary.previousElementSibling).toContainElement(artwork);
    expect(summary.previousElementSibling?.querySelector("img")).toHaveAttribute("src", "blob:artwork-preview");
    expect(summary.querySelector("img")).toBe(preview);
    expect(summary.querySelector("img")).toHaveAttribute("src", "blob:artwork-preview");
    expect(summary).toHaveTextContent("cover.png");
    if (original) URL.createObjectURL = original;
    else delete (URL as { createObjectURL?: unknown }).createObjectURL;
  });
});
