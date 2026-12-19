import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UploadToast } from "./UploadToast";

afterEach(cleanup);

describe("UploadToast", () => {
  it("shows progress with no dismiss control while a file is in flight", () => {
    render(<UploadToast
      progress={{ phase: "uploading", fileName: "track.wav", progress: 45 }}
      onDismissResult={vi.fn()}
    />);
    expect(screen.getByText("Uploading track.wav")).toBeVisible();
    expect(screen.getByText("45%")).toBeVisible();
    expect(screen.getByRole("progressbar", { name: "Uploading track.wav" }))
      .toHaveAttribute("aria-valuenow", "45");
    expect(screen.getByRole("status")).toHaveClass("notification-toast--progress");
    expect(screen.queryByRole("button", { name: "Dismiss notification" })).not.toBeInTheDocument();
  });

  it("shows publishing as almost there", () => {
    render(<UploadToast
      progress={{ phase: "publishing", fileName: "", progress: 100 }}
      onDismissResult={vi.fn()}
    />);
    expect(screen.getByText("Publishing your dub")).toBeVisible();
    expect(screen.getByText("Almost there")).toBeVisible();
  });

  it("lets errors wait for a click and announces them as alerts", () => {
    const onDismissResult = vi.fn();
    render(<UploadToast
      results={[{ id: "r1", message: "Upload failed. Try again.", type: "error" }]}
      onDismissResult={onDismissResult}
    />);
    expect(screen.getByRole("alert")).toHaveTextContent("Upload failed. Try again.");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(onDismissResult).toHaveBeenCalledWith("r1");
  });

  it("auto-dismisses success results after the delay", () => {
    vi.useFakeTimers();
    try {
      const onDismissResult = vi.fn();
      render(<UploadToast
        results={[{ id: "r2", message: "Uploaded track.wav", type: "success" }]}
        onDismissResult={onDismissResult}
        autoDismissMs={1000}
      />);
      expect(screen.getByRole("status")).toHaveTextContent("Uploaded track.wav");
      vi.advanceTimersByTime(999);
      expect(onDismissResult).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(onDismissResult).toHaveBeenCalledWith("r2");
    } finally {
      vi.useRealTimers();
    }
  });
});
