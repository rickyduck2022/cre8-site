import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatComposer } from "./ChatComposer";

afterEach(cleanup);

describe("ChatComposer", () => {
  it("keeps the send action accessible and submits only nonempty messages", () => {
    const submit = vi.fn((event) => event.preventDefault());
    const props = { recipientName: "Amber", onChange: vi.fn(), onSubmit: submit };
    const { rerender } = render(<ChatComposer {...props} value=" " />);
    const send = screen.getByRole("button", { name: "Send message" });
    expect(send).toHaveClass("button--primary");
    expect(send).toHaveAttribute("data-social", "true");
    expect(send).toHaveAttribute("data-action-domain", "general");
    expect(send).toBeDisabled();
    expect(send).toHaveClass("button--hide-label-mobile");
    expect(send.querySelector(".button__icon svg")).toBeInTheDocument();
    rerender(<ChatComposer {...props} value="Hello" />);
    fireEvent.click(send);
    expect(submit).toHaveBeenCalledOnce();
  });

  it("sends on Enter but preserves Shift+Enter and IME composition", () => {
    const submit = vi.fn((event) => event.preventDefault());
    const change = vi.fn();
    render(<ChatComposer recipientName="Amber" value={"Hello\nAmber"} onChange={change} onSubmit={submit} />);
    const textarea = screen.getByRole("textbox");
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true })).toBe(true);
    fireEvent.keyDown(textarea, { key: "Enter", isComposing: true });
    fireEvent.keyDown(textarea, { key: "Enter", keyCode: 229 });
    expect(submit).not.toHaveBeenCalled();
    fireEvent.change(textarea, { target: { value: "First\nSecond" } });
    expect(change).toHaveBeenCalledWith("First\nSecond");
    expect(fireEvent.keyDown(textarea, { key: "Enter" })).toBe(false);
    expect(submit).toHaveBeenCalledOnce();
  });

  it.each([{ value: "", disabled: false }, { value: " ", disabled: false }, { value: "Hello", disabled: true }, { value: "Hello", readOnly: true }])(
    "does not send an unavailable draft: %j", (state) => {
      const submit = vi.fn((event) => event.preventDefault());
      render(<ChatComposer recipientName="Amber" onChange={vi.fn()} onSubmit={submit} {...state} />);
      fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
      expect(submit).not.toHaveBeenCalled();
    },
  );

  it("grows with multiline drafts and shrinks again after sending", () => {
    const props = { recipientName: "Amber", onChange: vi.fn(), onSubmit: vi.fn() };
    const { rerender } = render(<ChatComposer {...props} value="Hello" />);
    const textarea = screen.getByRole("textbox");
    Object.defineProperty(textarea, "scrollHeight", { configurable: true, get: () => textarea.getAttribute("data-height") === "tall" ? 120 : 44 });
    Object.defineProperties(textarea, { offsetHeight: { value: 46 }, clientHeight: { value: 44 } });
    fireEvent(window, new Event("resize"));
    expect(textarea.style.height).toBe("46px");
    textarea.setAttribute("data-height", "tall");
    rerender(<ChatComposer {...props} value={"Hello\nAmber\nAgain"} />);
    expect(textarea.style.height).toBe("122px");
    textarea.removeAttribute("data-height");
    rerender(<ChatComposer {...props} value="" />);
    expect(textarea.style.height).toBe("46px");
  });
});
