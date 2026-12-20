import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dropzone } from "./Dropzone";
import { FileName } from "./FileName";

function dragEvent(files: File[]) {
  return {
    dataTransfer: {
      files,
      types: ["Files"],
      dropEffect: "",
      effectAllowed: "",
      setData: vi.fn(),
      getData: vi.fn(() => ""),
    },
  };
}

const wav = (name = "track.wav", size = 5) => new File([new Uint8Array(size)], name, { type: "audio/wav" });

afterEach(cleanup);

describe("Dropzone", () => {
  it("activates the drag-over state on dragenter, keeps it over children, and clears it on dragleave and drop", () => {
    const onFiles = vi.fn();
    render(<Dropzone label="Drop audio here" accept={["audio/*"]} onFiles={onFiles}><p>Upload area</p></Dropzone>);
    const zone = screen.getByText("Upload area").closest(".dropzone")!;
    fireEvent.dragEnter(zone, dragEvent([wav()]));
    expect(zone).toHaveClass("dropzone--active");
    expect(screen.getByText("Drop audio here")).toBeVisible();
    fireEvent.dragOver(zone, dragEvent([wav()]));
    expect(zone).toHaveClass("dropzone--active");
    fireEvent.dragLeave(zone);
    expect(zone).not.toHaveClass("dropzone--active");
    fireEvent.dragEnter(zone, dragEvent([wav()]));
    fireEvent.drop(zone, dragEvent([wav()]));
    expect(zone).not.toHaveClass("dropzone--active");
    expect(onFiles).toHaveBeenCalledWith([expect.objectContaining({ name: "track.wav" })]);
  });

  it("distinguishes idle, drag-over, uploading and complete states", () => {
    const { rerender } = render(<Dropzone label="Drop audio here" onFiles={vi.fn()}><p>Upload area</p></Dropzone>);
    const zone = screen.getByText("Upload area").closest(".dropzone")!;
    expect(zone).toHaveAttribute("data-dropzone-state", "idle");
    expect(zone).toHaveClass("dropzone--idle");
    fireEvent.dragEnter(zone, dragEvent([wav()]));
    expect(zone).toHaveAttribute("data-dropzone-state", "drag-over");
    expect(zone).toHaveClass("dropzone--active");
    fireEvent.dragLeave(zone);
    rerender(<Dropzone label="Drop audio here" status="uploading" onFiles={vi.fn()}><p>Upload area</p></Dropzone>);
    expect(zone).toHaveAttribute("data-dropzone-state", "uploading");
    expect(zone).toHaveAttribute("aria-busy", "true");
    // Drag-over wins over the caller-owned activity state.
    fireEvent.dragEnter(zone, dragEvent([wav()]));
    expect(zone).toHaveAttribute("data-dropzone-state", "drag-over");
    fireEvent.dragLeave(zone);
    rerender(<Dropzone label="Drop audio here" status="complete" onFiles={vi.fn()}><p>Upload area</p></Dropzone>);
    expect(zone).toHaveAttribute("data-dropzone-state", "complete");
    expect(zone).toHaveClass("dropzone--complete");
    expect(zone).not.toHaveAttribute("aria-busy");
  });

  it("rejects unsupported types and oversized files with standardized error feedback and still delivers valid files", () => {
    const onFiles = vi.fn();
    const onIssues = vi.fn();
    render(<Dropzone label="Drop audio here" accept={[".wav"]} maxSizeBytes={10} onFiles={onFiles} onIssues={onIssues}><p>Upload area</p></Dropzone>);
    const zone = screen.getByText("Upload area").closest(".dropzone")!;
    const bad = new File(["hello"], "notes.txt", { type: "text/plain" });
    const big = wav("big.wav", 50);
    const good = wav("good.wav", 5);
    fireEvent.drop(zone, dragEvent([bad, big, good]));
    expect(screen.getByRole("alert")).toHaveTextContent(/not a supported file type/);
    expect(screen.getByRole("alert")).toHaveTextContent(/larger than the size limit/);
    expect(onIssues).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ reason: "type" }),
      expect.objectContaining({ reason: "size" }),
    ]));
    expect(onFiles).toHaveBeenCalledWith([good]);
  });

  it("ignores non-file drags and does nothing while disabled", () => {
    const onFiles = vi.fn();
    render(<Dropzone label="Drop audio here" disabled onFiles={onFiles}><p>Upload area</p></Dropzone>);
    const zone = screen.getByText("Upload area").closest(".dropzone")!;
    fireEvent.dragEnter(zone, { dataTransfer: { files: [], types: ["text/plain"] } });
    expect(zone).not.toHaveClass("dropzone--active");
    fireEvent.drop(zone, dragEvent([wav()]));
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("clears the error when a later valid drop succeeds", () => {
    const onFiles = vi.fn();
    render(<Dropzone label="Drop audio here" accept={[".wav"]} onFiles={onFiles}><p>Upload area</p></Dropzone>);
    const zone = screen.getByText("Upload area").closest(".dropzone")!;
    fireEvent.drop(zone, dragEvent([new File(["x"], "a.txt", { type: "text/plain" })]));
    expect(screen.getByRole("alert")).toBeVisible();
    fireEvent.drop(zone, dragEvent([wav()]));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps a local drop from reaching a window-level uploader", () => {
    const onFiles = vi.fn();
    const onWindowDrop = vi.fn();
    window.addEventListener("drop", onWindowDrop);
    render(<Dropzone label="Drop audio here" accept={["audio/*"]} onFiles={onFiles}><p>Upload area</p></Dropzone>);
    const zone = screen.getByText("Upload area").closest(".dropzone")!;
    fireEvent.drop(zone, dragEvent([wav()]));
    expect(onFiles).toHaveBeenCalledOnce();
    expect(onWindowDrop).not.toHaveBeenCalled();
    fireEvent.drop(document.body, dragEvent([wav()]));
    expect(onWindowDrop).toHaveBeenCalledOnce();
    window.removeEventListener("drop", onWindowDrop);
  });
});

describe("Dropzone audio presentation", () => {
  const audioProps = {
    tone: "audio" as const,
    label: "Drop audio files",
    inputLabel: "Upload audio files",
    accept: ["audio/*", ".wav"],
    maxSizeBytes: 10 * 1024 * 1024,
    onFiles: vi.fn(),
  };

  it.each([false, true])("applies the dub palette to audio panels (compact=%s)", (compact) => {
    const { container } = render(<Dropzone {...audioProps} accent="dub" compact={compact} onFiles={vi.fn()} />);
    expect(container.querySelector(".dropzone")).toHaveClass("media-kind--dub");
  });

  it("renders one panel with a heading, a browse action and rule-derived guidance", () => {
    render(<Dropzone {...audioProps} onFiles={vi.fn()} heading="Drop your dub here" touchHeading="Choose your dub" onIssues={vi.fn()} />);
    expect(screen.getByText("Drop your dub here")).toBeVisible();
    expect(screen.getByText("Browse files")).toBeVisible();
    expect(screen.getByText(/WAV.*up to 10 MB/)).toBeVisible();
    expect(screen.queryByText("Choose your dub")).not.toBeInTheDocument();
    const input = screen.getByLabelText("Upload audio files");
    expect(input.closest(".dropzone")).toHaveClass("dropzone--audio", "dropzone--idle");
    expect(input).toHaveAttribute("aria-describedby", expect.stringMatching(/.+/));
    const hint = document.getElementById(input.getAttribute("aria-describedby")!);
    expect(hint).toHaveTextContent(/WAV.*up to 10 MB/);
  });

  it("opens the native picker exactly once from anywhere on the panel", () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    render(<Dropzone {...audioProps} onFiles={vi.fn()} heading="Drop your dub here" onIssues={vi.fn()} />);
    fireEvent.click(screen.getByText("Drop your dub here"));
    expect(click).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Browse files"));
    expect(click).toHaveBeenCalledTimes(2);
    click.mockRestore();
  });

  it("keeps the single file control keyboard-focusable", () => {
    render(<Dropzone {...audioProps} onFiles={vi.fn()} heading="Drop your dub here" onIssues={vi.fn()} />);
    const input = screen.getByLabelText("Upload audio files");
    input.focus();
    expect(document.activeElement).toBe(input);
  });

  it("shows the touch-first heading on coarse pointers", () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    render(<Dropzone {...audioProps} onFiles={vi.fn()} heading="Drop your dub here" touchHeading="Choose your dub" onIssues={vi.fn()} />);
    expect(screen.getByText("Choose your dub")).toBeVisible();
    expect(screen.queryByText("Drop your dub here")).not.toBeInTheDocument();
    window.matchMedia = original;
  });

  it("tints the surface and names the release action while dragging over", () => {
    render(<Dropzone {...audioProps} onFiles={vi.fn()} heading="Drop your dub here" dropActiveLabel="Release to add" onIssues={vi.fn()} />);
    const zone = screen.getByText("Drop your dub here").closest(".dropzone")!;
    fireEvent.dragEnter(zone, dragEvent([wav()]));
    expect(zone).toHaveClass("dropzone--active");
    expect(zone).toHaveAttribute("data-dropzone-state", "drag-over");
    expect(screen.getByRole("status")).toHaveTextContent("Release to add");
    fireEvent.drop(zone, dragEvent([wav()]));
    expect(zone).not.toHaveClass("dropzone--active");
  });

  it("enforces identical type and size rules for picked files as for drops", () => {
    const onFiles = vi.fn();
    const onIssues = vi.fn();
    render(<Dropzone {...audioProps} maxSizeBytes={10} onFiles={onFiles} onIssues={onIssues} heading="Drop your dub here" />);
    const input = screen.getByLabelText("Upload audio files");
    fireEvent.change(input, { target: { files: [new File(["hello"], "notes.txt", { type: "text/plain" })] } });
    expect(onFiles).not.toHaveBeenCalled();
    expect(onIssues).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ reason: "type" })]));
    fireEvent.change(input, { target: { files: [wav("big.wav", 50)] } });
    expect(onFiles).not.toHaveBeenCalled();
    expect(onIssues).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ reason: "size" })]));
    fireEvent.change(input, { target: { files: [wav()] } });
    expect(onFiles).toHaveBeenCalledWith([expect.objectContaining({ name: "track.wav" })]);
  });

  it("explains why a disabled target is unavailable and never opens the picker", () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    render(<Dropzone {...audioProps} onFiles={vi.fn()} heading="Drop your dub here" disabled disabledReason="Saving your release…" onIssues={vi.fn()} />);
    expect(screen.getByText("Saving your release…")).toBeVisible();
    expect(screen.getByLabelText("Upload audio files")).toBeDisabled();
    fireEvent.click(screen.getByText("Drop your dub here"));
    expect(click).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it("renders a compact add-more target with the same behavior", () => {
    const onFiles = vi.fn();
    render(<Dropzone {...audioProps} onFiles={onFiles} compact heading="Drop your dub here" onIssues={vi.fn()} />);
    const zone = screen.getByLabelText("Upload audio files").closest(".dropzone")!;
    expect(zone).toHaveClass("dropzone--compact");
    expect(screen.getByText("Add more files")).toBeVisible();
    expect(screen.queryByText("Drop your dub here")).not.toBeInTheDocument();
    fireEvent.drop(zone, dragEvent([wav()]));
    expect(onFiles).toHaveBeenCalledWith([expect.objectContaining({ name: "track.wav" })]);
  });
});

describe("FileName", () => {
  it("keeps the extension visible while shortening the base and exposes the full name", () => {
    render(<FileName name="a very long take that keeps going and going.wav" />);
    const full = screen.getByTitle("a very long take that keeps going and going.wav");
    expect(full).toHaveTextContent("a very long take that keeps going and going");
    expect(full).toHaveTextContent(".wav");
  });

  it("renders extensionless names without an empty extension node", () => {
    render(<FileName name="README" />);
    expect(screen.getByTitle("README")).toHaveTextContent("README");
    expect(screen.queryByText(".", { exact: true })).not.toBeInTheDocument();
  });
});
