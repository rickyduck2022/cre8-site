import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dropzone } from "./Dropzone";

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
});
