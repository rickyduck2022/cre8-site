import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DragHandle } from "./DragHandle";

describe("DragHandle", () => {
  it("renders a labelled grip button that does not submit forms", () => {
    render(<DragHandle label="Drag to reorder Night Drive" />);
    const handle = screen.getByRole("button", { name: "Drag to reorder Night Drive" });
    expect(handle).toHaveAttribute("type", "button");
    expect(handle).toHaveClass("drag-handle");
    expect(handle.querySelector("svg")).not.toBeNull();
  });

  it("forwards drag, keyboard and disabled props to the button", () => {
    const onDragStart = vi.fn();
    const onKeyDown = vi.fn();
    render(<DragHandle label="Drag to reorder Sunrise" draggable onDragStart={onDragStart} onKeyDown={onKeyDown} />);
    const handle = screen.getByRole("button", { name: "Drag to reorder Sunrise" });
    expect(handle).toHaveAttribute("draggable", "true");
    fireEvent.dragStart(handle);
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(onDragStart).toHaveBeenCalledOnce();
    expect(onKeyDown).toHaveBeenCalledOnce();

    render(<DragHandle label="Drag to reorder Locked" disabled />);
    expect(screen.getByRole("button", { name: "Drag to reorder Locked" })).toBeDisabled();
  });
});
