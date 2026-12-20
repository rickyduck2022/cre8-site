import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityWindows } from "./ActivityWindows";
import { useNotifications } from "../../../../../apps/web/src/hooks/useNotifications";
import { useUploadResults } from "../../../../../apps/web/src/hooks/useUploadResults";

afterEach(() => { cleanup(); vi.useRealTimers(); });

function Harness() {
  const state = useNotifications();
  const uploads = useUploadResults(state.notify, "test");
  return <>
    <button onClick={() => state.notify("New message", "info")}>Notify</button>
    <button onClick={() => state.notify("Failure", "error")}>Fail</button>
    <button onClick={() => uploads.finishUpload("Dub uploaded")}>Finish upload</button>
    <button onClick={() => uploads.finishUpload("Upload failed", "error")}>Fail upload</button>
    <ActivityWindows notifications={state.notifications} activeNotifications={state.activeNotifications}
      unreadCount={state.unreadNotificationCount} onRead={state.markNotificationsRead} onDismiss={state.dismissNotification}
      onClear={state.clearNotifications} uploadResults={uploads.uploadResults} onDismissUpload={uploads.dismissUploadResult} />
  </>;
}

it("shows each notification for five seconds then retains unread history until opened or dismissed", () => {
  vi.useFakeTimers();
  render(<Harness />);
  fireEvent.click(screen.getByText("Notify"));
  fireEvent.click(screen.getByText("Fail"));
  expect(screen.getAllByRole("dialog", { name: "Notification", exact: true })).toHaveLength(2);
  act(() => vi.advanceTimersByTime(4999));
  expect(screen.getAllByRole("dialog", { name: "Notification", exact: true })).toHaveLength(2);
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByRole("dialog", { name: "Notification", exact: true })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Notifications, 2 unread", exact: true }));
  expect(screen.getByRole("button", { name: "Notifications, 0 unread", exact: true })).toHaveTextContent("[0] notifications");
  const history = screen.getByRole("dialog", { name: "Notification history", exact: true });
  expect(history).toHaveTextContent("New message");
  expect(history).toHaveTextContent("Failure");
  fireEvent.click(within(history).getByRole("button", { name: "Clear all notifications" }));
  expect(history).toHaveTextContent("No notifications.");
});

it.each(["Finish upload", "Fail upload"])("retains upload results for thirty seconds then shows a five-second notification: %s", (action) => {
  vi.useFakeTimers();
  render(<Harness />);
  fireEvent.click(screen.getByText(action));
  const uploads = screen.getByRole("dialog", { name: "Uploads", exact: true });
  expect(uploads).toHaveTextContent(action === "Finish upload" ? "Dub uploaded" : "Upload failed");
  act(() => vi.advanceTimersByTime(29999));
  expect(uploads).toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Notification", exact: true })).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByRole("dialog", { name: "Uploads", exact: true })).not.toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Notification", exact: true })).toBeVisible();
  act(() => vi.advanceTimersByTime(5000));
  expect(screen.queryByRole("dialog", { name: "Notification", exact: true })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Notifications, 1 unread" })).toBeVisible();
});

it("supports minimization and explicit dismissal without reopening a dismissed upload result", () => {
  vi.useFakeTimers();
  render(<Harness />);
  fireEvent.click(screen.getByText("Finish upload"));
  fireEvent.click(screen.getByRole("button", { name: "Minimize Uploads" }));
  expect(screen.queryByText("Dub uploaded")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Restore Uploads" }));
  fireEvent.click(screen.getByRole("button", { name: "Close upload result: Dub uploaded" }));
  act(() => vi.advanceTimersByTime(35000));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("keeps an active upload visible beyond all result timers and does not offer a close action", () => {
  vi.useFakeTimers();
  render(<ActivityWindows notifications={[]} activeNotifications={[]} unreadCount={0} onRead={vi.fn()} onDismiss={vi.fn()}
    onClear={vi.fn()} onDismissUpload={vi.fn()} uploadProgress={{ phase: "uploading", fileName: "dub.wav", progress: 10 }} />);
  act(() => vi.advanceTimersByTime(60000));
  const uploads = screen.getByRole("dialog", { name: "Uploads", exact: true });
  expect(uploads).toHaveTextContent("Uploading dub.wav");
  expect(within(uploads).getByRole("button", { name: "Close Uploads", exact: true })).toBeDisabled();
});

it("cleans up upload-result timers on account changes and unmount", () => {
  vi.useFakeTimers();
  const notify = vi.fn();
  const { result, rerender, unmount } = renderHook(({ owner }) => useUploadResults(notify, owner), { initialProps: { owner: "one" } });
  act(() => result.current.finishUpload("First"));
  rerender({ owner: "two" });
  expect(result.current.uploadResults).toEqual([]);
  act(() => vi.advanceTimersByTime(30000));
  expect(notify).not.toHaveBeenCalled();
  act(() => result.current.finishUpload("Second"));
  unmount();
  act(() => vi.advanceTimersByTime(30000));
  expect(notify).not.toHaveBeenCalled();
});

it("filters session activity and hides it without deleting or cancelling transfers", () => {
  const remove = vi.fn();
  const add = vi.fn();
  render(<ActivityWindows session notifications={[]} activeNotifications={[]} unreadCount={0}
    onRead={vi.fn()} onDismiss={vi.fn()} onClear={vi.fn()} onDismissUpload={remove} onAdd={add}
    uploadResults={[{ id: "1", type: "success", message: "Glass Harbour" }, { id: "2", type: "error", message: "Try again" }]} />);
  fireEvent.click(screen.getByRole("button", { name: "Failed 1" }));
  expect(screen.queryByText("Glass Harbour")).not.toBeInTheDocument();
  expect(screen.getByText("Try again")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Skipped" }));
  expect(screen.getByText("No skipped items.")).toBeVisible();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /^Activity/ }));
  fireEvent.click(screen.getByRole("button", { name: "All 2" }));
  expect(screen.getByText("Glass Harbour")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(add).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Clear results" }));
  expect(remove.mock.calls).toEqual([["1"], ["2"]]);
});

it("labels saved-but-undelivered rows and reports completed, total and unresolved", () => {
  render(<ActivityWindows session notifications={[]} activeNotifications={[]} unreadCount={0}
    onRead={vi.fn()} onDismiss={vi.fn()} onClear={vi.fn()} onDismissUpload={vi.fn()}
    uploadResults={[
      { id: "1", type: "success", message: "Done file" },
      { id: "2", type: "error", message: "Saved privately, not sent.", saved: true },
      { id: "3", type: "error", message: "Network down" },
    ]} />);
  expect(screen.getByText("Saved privately · Delivery failed")).toBeVisible();
  expect(screen.getByText("1 of 3 completed · 2 unresolved")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Failed 2" }));
  expect(screen.queryByText("Done file")).not.toBeInTheDocument();
  expect(screen.getByText("Saved privately · Delivery failed")).toBeVisible();
});

it("retains session results after expiry and ignores a late completion for a previous owner", () => {
  vi.useFakeTimers();
  const notify = vi.fn();
  const { result, rerender } = renderHook(({ owner }) => useUploadResults(notify, owner, true), { initialProps: { owner: "one" } });
  const finish = result.current.finishUpload;
  act(() => finish("Saved"));
  act(() => vi.advanceTimersByTime(60000));
  expect(result.current.uploadResults).toHaveLength(1);
  rerender({ owner: "two" });
  act(() => finish("Late completion"));
  expect(result.current.uploadResults).toEqual([]);
  expect(notify).not.toHaveBeenCalled();
});

it("dismisses the activity control until a new upload without clearing results", () => {
  const remove = vi.fn();
  const view = (progress: number, next = false) => <ActivityWindows session notifications={[]} activeNotifications={[]}
    unreadCount={0} onRead={vi.fn()} onDismiss={vi.fn()} onClear={vi.fn()} onDismissUpload={remove}
    uploadResults={[{ id: "1", type: "success", message: "First", progress },
      ...(next ? [{ id: "2", type: "success" as const, message: "Second" }] : [])]} />;
  const { rerender } = render(view(10));
  fireEvent.click(screen.getByRole("button", { name: "Close Uploads" }));
  fireEvent.click(screen.getByRole("button", { name: "Dismiss upload activity" }));
  rerender(view(50));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Activity/ })).toBeNull();
  expect(remove).not.toHaveBeenCalled();
  rerender(view(50, true));
  expect(screen.getByText("First")).toBeVisible();
  expect(screen.getByText("Second")).toBeVisible();
});
