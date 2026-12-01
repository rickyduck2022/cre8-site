import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InfiniteScroll } from "./InfiniteScroll";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("InfiniteScroll", () => {
  it("preserves the reading position without doubling native anchoring when older items arrive", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    let finish: () => void = () => undefined;
    const load = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const props = { hasMore: true, loading: false, onLoadMore: load, label: "Messages" };
    const view = render(<InfiniteScroll {...props} itemCount={2} firstItemKey="second"><p>Second</p></InfiniteScroll>);
    const viewport = screen.getByRole("region", { name: "Messages" });
    Object.defineProperty(viewport, "scrollHeight", { configurable: true, value: 500 });
    viewport.scrollTop = 60;
    fireEvent.scroll(viewport);
    fireEvent.scroll(viewport);
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    Object.defineProperty(viewport, "scrollHeight", { configurable: true, value: 800 });
    viewport.scrollTop = 360;
    view.rerender(<InfiniteScroll {...props} itemCount={3} firstItemKey="first"><p>First</p><p>Second</p></InfiniteScroll>);
    expect(viewport.scrollTop).toBe(360);
    await act(async () => finish());
  });

  it("surfaces a failed history load and retries without a stale prepend offset", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const load = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const props = { hasMore: true, loading: false, onLoadMore: load, label: "Messages" };
    const view = render(<InfiniteScroll {...props} itemCount={1} firstItemKey="second"><p>Second</p></InfiniteScroll>);
    const viewport = screen.getByRole("region", { name: "Messages" });
    fireEvent.scroll(viewport);
    expect(await screen.findByRole("status")).toHaveTextContent("Couldn’t load older Messages");
    Object.defineProperty(viewport, "scrollHeight", { configurable: true, value: 500 });
    viewport.scrollTop = 70;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    Object.defineProperty(viewport, "scrollHeight", { configurable: true, value: 700 });
    view.rerender(<InfiniteScroll {...props} itemCount={2} firstItemKey="first"><p>First</p><p>Second</p></InfiniteScroll>);
    expect(viewport.scrollTop).toBe(270);
  });

  it("scrolls to the bottom when the follow key changes", () => {
    const onLoadMore = vi.fn();
    const { container, rerender } = render(
      <InfiniteScroll
        firstItemKey="first-message"
        hasMore={false}
        itemCount={1}
        label="Messages"
        loading={false}
        onLoadMore={onLoadMore}
        role="log"
        scrollToBottomKey="latest-message-1"
      >
        <p>First message</p>
      </InfiniteScroll>,
    );
    const viewport = container.querySelector<HTMLElement>("[role='log']")!;
    Object.defineProperty(viewport, "scrollHeight", { configurable: true, value: 800 });
    viewport.scrollTop = 240;

    rerender(
      <InfiniteScroll
        firstItemKey="first-message"
        hasMore={false}
        itemCount={2}
        label="Messages"
        loading={false}
        onLoadMore={onLoadMore}
        role="log"
        scrollToBottomKey="latest-message-2"
      >
        <p>First message</p>
        <p>New message</p>
      </InfiniteScroll>,
    );

    expect(viewport.scrollTop).toBe(800);
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("does not force the bottom when only the first item changes", () => {
    const { container, rerender } = render(
      <InfiniteScroll
        firstItemKey="message-2"
        hasMore
        itemCount={2}
        label="Messages"
        loading={false}
        onLoadMore={() => undefined}
        role="log"
        scrollToBottomKey="latest-message"
      >
        <p>Message two</p>
        <p>Message three</p>
      </InfiniteScroll>,
    );
    const viewport = container.querySelector<HTMLElement>("[role='log']")!;
    viewport.scrollTop = 180;

    rerender(
      <InfiniteScroll
        firstItemKey="message-1"
        hasMore
        itemCount={3}
        label="Messages"
        loading={false}
        onLoadMore={() => undefined}
        role="log"
        scrollToBottomKey="latest-message"
      >
        <p>Message one</p>
        <p>Message two</p>
        <p>Message three</p>
      </InfiniteScroll>,
    );

    expect(viewport.scrollTop).toBe(180);
  });
});
