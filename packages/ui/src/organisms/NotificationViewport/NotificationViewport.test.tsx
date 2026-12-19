import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotificationViewport } from "./NotificationViewport";

afterEach(cleanup);

describe("NotificationViewport", () => {
  it("shows upload progress even with no notifications", async () => {
    render(<NotificationViewport
      notifications={[]}
      onDismiss={vi.fn()}
      uploadProgress={{ phase: "uploading", fileName: "track.wav", progress: 30 }}
      onDismissUpload={vi.fn()}
    />);
    expect(await screen.findByRole("progressbar", { name: "Uploading track.wav" }))
      .toHaveAttribute("aria-valuenow", "30");
    expect(screen.getByText("30%")).toBeVisible();
  });

  it("renders nothing when there is nothing to show", () => {
    const { container } = render(<NotificationViewport notifications={[]} onDismiss={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
