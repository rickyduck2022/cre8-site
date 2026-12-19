import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DragHandle } from "../../atoms/DragHandle/DragHandle";
import { SortableList } from "./SortableList";

const labels: Record<string, string> = { one: "Night Drive", two: "Sunrise", three: "Midnight" };

function Harness({ disabled = false, onReorder }: { disabled?: boolean; onReorder?: (next: string[]) => void }) {
  const [items, setItems] = useState(["one", "two", "three"]);
  return (
    <SortableList
      items={items}
      ariaLabel="Pack tracks"
      disabled={disabled}
      getItemLabel={(id) => labels[id]}
      onReorder={(next) => { setItems(next); onReorder?.(next); }}
      renderItem={(id, controls) => (
        <span>
          <DragHandle label={`Drag to reorder ${labels[id]}`} {...controls.dragHandleProps} />
          <span>{labels[id]}</span>
          <button type="button" aria-label={`Move ${labels[id]} up`} disabled={!controls.canMoveUp} onClick={controls.moveUp}>Move up</button>
          <button type="button" aria-label={`Move ${labels[id]} down`} disabled={!controls.canMoveDown} onClick={controls.moveDown}>Move down</button>
        </span>
      )}
    />
  );
}

function titles() {
  return within(screen.getByRole("list", { name: "Pack tracks" })).getAllByRole("listitem")
    .map((item) => item.textContent?.replace(/Move up|Move down/g, "").trim());
}

function dataTransfer() {
  return {
    setData: vi.fn(),
    getData: vi.fn(() => ""),
    effectAllowed: "",
    dropEffect: "",
  };
}

function dragOverAt(node: Element, clientY: number, transfer: ReturnType<typeof dataTransfer>) {
  const event = new MouseEvent("dragover", { bubbles: true, cancelable: true, clientY });
  Object.defineProperty(event, "dataTransfer", { value: transfer });
  fireEvent(node, event);
}

function dropAt(node: Element, clientY: number, transfer: ReturnType<typeof dataTransfer>) {
  const event = new MouseEvent("drop", { bubbles: true, cancelable: true, clientY });
  Object.defineProperty(event, "dataTransfer", { value: transfer });
  fireEvent(node, event);
}

afterEach(() => cleanup());

describe("SortableList", () => {
  it("reorders with Move up and Move down buttons and announces the new position", () => {
    const onReorder = vi.fn();
    render(<Harness onReorder={onReorder} />);
    fireEvent.click(screen.getByRole("button", { name: "Move Sunrise up" }));
    expect(titles()).toEqual(["Sunrise", "Night Drive", "Midnight"]);
    expect(onReorder).toHaveBeenLastCalledWith(["two", "one", "three"]);
    expect(screen.getByRole("status")).toHaveTextContent("Sunrise moved to position 1 of 3.");

    fireEvent.click(screen.getByRole("button", { name: "Move Sunrise down" }));
    expect(titles()).toEqual(["Night Drive", "Sunrise", "Midnight"]);
    expect(onReorder).toHaveBeenLastCalledWith(["one", "two", "three"]);
  });

  it("disables Move controls at the edges of the list", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Move Night Drive up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Midnight down" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Sunrise up" })).toBeEnabled();
  });

  it("reorders from the drag handle with ArrowUp, ArrowDown, Home and End, keeping focus on the handle", () => {
    const onReorder = vi.fn();
    render(<Harness onReorder={onReorder} />);
    const handle = screen.getByRole("button", { name: "Drag to reorder Sunrise" });
    handle.focus();
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(titles()).toEqual(["Sunrise", "Night Drive", "Midnight"]);
    expect(onReorder).toHaveBeenLastCalledWith(["two", "one", "three"]);
    expect(screen.getByRole("button", { name: "Drag to reorder Sunrise" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("button", { name: "Drag to reorder Sunrise" }), { key: "End" });
    expect(titles()).toEqual(["Night Drive", "Midnight", "Sunrise"]);
    fireEvent.keyDown(screen.getByRole("button", { name: "Drag to reorder Sunrise" }), { key: "Home" });
    expect(titles()).toEqual(["Sunrise", "Night Drive", "Midnight"]);
    fireEvent.keyDown(screen.getByRole("button", { name: "Drag to reorder Sunrise" }), { key: "ArrowDown" });
    expect(titles()).toEqual(["Night Drive", "Sunrise", "Midnight"]);
  });

  it("reorders on pointer drop after a target and ignores drops on itself", () => {
    const onReorder = vi.fn();
    render(<Harness onReorder={onReorder} />);
    const items = within(screen.getByRole("list", { name: "Pack tracks" })).getAllByRole("listitem");
    const transfer = dataTransfer();
    vi.spyOn(items[2], "getBoundingClientRect").mockReturnValue({
      top: 100, height: 40, bottom: 140, left: 0, right: 200, width: 200, x: 0, y: 100, toJSON: () => ({}),
    } as DOMRect);

    fireEvent.dragStart(screen.getByRole("button", { name: "Drag to reorder Night Drive" }), { dataTransfer: transfer });
    expect(transfer.setData).toHaveBeenCalledWith("text/plain", "one");
    expect(items[0]).toHaveClass("sortable-list__item--dragging");

    dragOverAt(items[2], 135, transfer);
    expect(items[2]).toHaveClass("sortable-list__item--drop-after");

    dropAt(items[2], 135, transfer);
    expect(titles()).toEqual(["Sunrise", "Midnight", "Night Drive"]);
    expect(onReorder).toHaveBeenLastCalledWith(["two", "three", "one"]);
    expect(screen.getByRole("status")).toHaveTextContent("Night Drive moved to position 3 of 3.");

    onReorder.mockClear();
    fireEvent.dragStart(screen.getByRole("button", { name: "Drag to reorder Sunrise" }), { dataTransfer: transfer });
    const current = within(screen.getByRole("list", { name: "Pack tracks" })).getAllByRole("listitem");
    fireEvent.drop(current[0], { dataTransfer: transfer, clientY: 0 });
    expect(onReorder).not.toHaveBeenCalled();
    expect(titles()).toEqual(["Sunrise", "Midnight", "Night Drive"]);
  });

  it("shows a before indicator when dropping on the top half of a target", () => {
    render(<Harness />);
    const items = within(screen.getByRole("list", { name: "Pack tracks" })).getAllByRole("listitem");
    const transfer = dataTransfer();
    vi.spyOn(items[0], "getBoundingClientRect").mockReturnValue({
      top: 0, height: 40, bottom: 40, left: 0, right: 200, width: 200, x: 0, y: 0, toJSON: () => ({}),
    } as DOMRect);
    fireEvent.dragStart(screen.getByRole("button", { name: "Drag to reorder Midnight" }), { dataTransfer: transfer });
    dragOverAt(items[0], 5, transfer);
    expect(items[0]).toHaveClass("sortable-list__item--drop-before");
    fireEvent.dragEnd(screen.getByRole("button", { name: "Drag to reorder Midnight" }), { dataTransfer: transfer });
    expect(items[0]).not.toHaveClass("sortable-list__item--drop-before");
  });

  it("does not reorder when disabled", () => {
    const onReorder = vi.fn();
    render(<Harness disabled onReorder={onReorder} />);
    const handle = screen.getByRole("button", { name: "Drag to reorder Sunrise" });
    expect(handle).toBeDisabled();
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(onReorder).not.toHaveBeenCalled();
    expect(titles()).toEqual(["Night Drive", "Sunrise", "Midnight"]);
  });
});
