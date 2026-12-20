import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dropzone } from "./molecules/Dropzone/Dropzone";
import { useGlobalFileDropPrompt } from "../../../apps/web/src/hooks/useGlobalFileDropPrompt";

afterEach(() => {
  cleanup();
});

function fileTransfer(files: File[]) {
  return {
    dataTransfer: { files, types: ["Files"], dropEffect: "", effectAllowed: "", setData: vi.fn(), getData: vi.fn(() => "") },
  };
}
function textTransfer() {
  return {
    dataTransfer: { files: [], types: ["text/plain"], dropEffect: "", effectAllowed: "", setData: vi.fn(), getData: vi.fn(() => "hello") },
  };
}

function Harness({ onGlobalDrop, onLocalFiles, disabled }: {
  onGlobalDrop: (files: File[]) => void;
  onLocalFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const active = useGlobalFileDropPrompt(onGlobalDrop);
  return (
    <>
      <div data-testid="global-prompt">{active ? "global visible" : "global hidden"}</div>
      <Dropzone tone="audio" accent="dub" label="Drop an audio file to upload it"
        heading="Drop your dub here" inputLabel="Upload audio file"
        accept={["audio/*", ".wav"]} maxSizeBytes={10 * 1024 * 1024}
        disabled={disabled} disabledReason={disabled ? "Saving your release…" : undefined}
        onFiles={onLocalFiles} />
    </>
  );
}

const renderHarness = (props?: { disabled?: boolean }) => {
  const onGlobalDrop = vi.fn();
  const onLocalFiles = vi.fn();
  render(<Harness onGlobalDrop={onGlobalDrop} onLocalFiles={onLocalFiles} disabled={props?.disabled} />);
  return { onGlobalDrop, onLocalFiles };
};

describe("global drop prompt with local priority", () => {
  it("shows the global prompt outside local targets and delivers the drop once", () => {
    const { onGlobalDrop, onLocalFiles } = renderHarness();
    const prompt = screen.getByTestId("global-prompt");
    expect(prompt).toHaveTextContent("global hidden");
    fireEvent.dragEnter(document.body, fileTransfer([]));
    expect(prompt).toHaveTextContent("global visible");
    const file = new File(["audio"], "take.wav", { type: "audio/wav" });
    fireEvent.drop(document.body, fileTransfer([file]));
    expect(onGlobalDrop).toHaveBeenCalledTimes(1);
    expect(onGlobalDrop).toHaveBeenCalledWith([file]);
    expect(onLocalFiles).not.toHaveBeenCalled();
    expect(prompt).toHaveTextContent("global hidden");
    fireEvent.dragEnter(document.body, fileTransfer([]));
    expect(prompt).toHaveTextContent("global visible");
  });

  it("keeps the global prompt hidden over a local target and routes the drop there", () => {
    const { onGlobalDrop, onLocalFiles } = renderHarness();
    const panel = screen.getByText("Drop your dub here");
    fireEvent.dragEnter(panel, fileTransfer([]));
    expect(screen.getByTestId("global-prompt")).toHaveTextContent("global hidden");
    expect(screen.getByRole("status")).toHaveTextContent("Release to add");
    const file = new File(["audio"], "take.wav", { type: "audio/wav" });
    fireEvent.drop(panel.closest(".dropzone")!, fileTransfer([file]));
    expect(onLocalFiles).toHaveBeenCalledTimes(1);
    expect(onLocalFiles).toHaveBeenCalledWith([file]);
    expect(onGlobalDrop).not.toHaveBeenCalled();
    expect(screen.getByTestId("global-prompt")).toHaveTextContent("global hidden");
  });

  it("hides an already visible global prompt when moving onto a local target and restores it after", () => {
    renderHarness();
    const prompt = screen.getByTestId("global-prompt");
    fireEvent.dragEnter(document.body, fileTransfer([]));
    expect(prompt).toHaveTextContent("global visible");
    fireEvent.dragEnter(screen.getByText("Drop your dub here"), fileTransfer([]));
    expect(prompt).toHaveTextContent("global hidden");
    fireEvent.dragEnter(document.body, fileTransfer([]));
    expect(prompt).toHaveTextContent("global visible");
    fireEvent.dragLeave(document.body, fileTransfer([]));
    expect(prompt).toHaveTextContent("global hidden");
  });

  it("ignores text drags everywhere", () => {
    const { onGlobalDrop, onLocalFiles } = renderHarness();
    fireEvent.dragEnter(document.body, textTransfer());
    expect(screen.getByTestId("global-prompt")).toHaveTextContent("global hidden");
    fireEvent.dragEnter(screen.getByText("Drop your dub here"), textTransfer());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    fireEvent.drop(document.body, textTransfer());
    expect(onGlobalDrop).not.toHaveBeenCalled();
    expect(onLocalFiles).not.toHaveBeenCalled();
  });

  it("never falls through to global handling from a disabled local target", () => {
    const { onGlobalDrop, onLocalFiles } = renderHarness({ disabled: true });
    const zone = screen.getByText("Drop your dub here").closest(".dropzone")!;
    fireEvent.dragEnter(zone, fileTransfer([]));
    expect(screen.getByTestId("global-prompt")).toHaveTextContent("global hidden");
    fireEvent.drop(zone, fileTransfer([new File(["audio"], "take.wav", { type: "audio/wav" })]));
    expect(onLocalFiles).not.toHaveBeenCalled();
    expect(onGlobalDrop).not.toHaveBeenCalled();
    expect(screen.getByTestId("global-prompt")).toHaveTextContent("global hidden");
    fireEvent.dragEnter(document.body, fileTransfer([]));
    expect(screen.getByTestId("global-prompt")).toHaveTextContent("global visible");
  });

  it("clears all state on unmount without leaving a stuck prompt", () => {
    const { unmount } = render(<Harness onGlobalDrop={vi.fn()} onLocalFiles={vi.fn()} />);
    fireEvent.dragEnter(document.body, fileTransfer([]));
    expect(screen.getByTestId("global-prompt")).toHaveTextContent("global visible");
    unmount();
    const second = vi.fn();
    const { getByTestId } = render(<Harness onGlobalDrop={second} onLocalFiles={vi.fn()} />);
    expect(getByTestId("global-prompt")).toHaveTextContent("global hidden");
    fireEvent.dragEnter(document.body, fileTransfer([]));
    expect(getByTestId("global-prompt")).toHaveTextContent("global visible");
  });
});

it("keeps the page prompt through rerenders and restores it when leaving a local target", () => {
  const first = vi.fn(), latest = vi.fn();
  const view = render(<Harness onGlobalDrop={first} onLocalFiles={vi.fn()} />);
  fireEvent.dragEnter(document.body, fileTransfer([]));
  view.rerender(<Harness onGlobalDrop={latest} onLocalFiles={vi.fn()} />);
  const prompt = screen.getByTestId("global-prompt");
  expect(prompt).toHaveTextContent("global visible");
  fireEvent.dragOver(screen.getByText("Drop your dub here"), fileTransfer([]));
  expect(prompt).toHaveTextContent("global hidden");
  fireEvent.dragOver(document.body, fileTransfer([]));
  expect(prompt).toHaveTextContent("global visible");
  fireEvent.drop(document.body, fileTransfer([new File(["audio"], "song.wav")]));
  expect(latest).toHaveBeenCalledOnce();
  expect(first).not.toHaveBeenCalled();
  expect(prompt).toHaveTextContent("global hidden");
});
