import { useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { moveItem, reorderByDrop, swapAdjacent } from "../../utils/reorder";
import "./SortableList.css";

export type DropPosition = "before" | "after";

export interface SortableItemControls {
  index: number;
  isDragging: boolean;
  dropPosition: DropPosition | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  moveUp: () => void;
  moveDown: () => void;
  dragHandleProps: {
    draggable: boolean;
    disabled: boolean;
    onDragStart: (event: DragEvent) => void;
    onDragEnd: () => void;
    onKeyDown: (event: KeyboardEvent) => void;
  };
  itemProps: {
    onDragOver: (event: DragEvent) => void;
    onDragLeave: () => void;
    onDrop: (event: DragEvent) => void;
  };
}

export interface SortableListProps {
  items: string[];
  onReorder: (next: string[]) => void;
  renderItem: (id: string, controls: SortableItemControls) => ReactNode;
  getItemLabel?: (id: string) => string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function SortableList({ items, onReorder, renderItem, getItemLabel, disabled = false, ariaLabel, className }: SortableListProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; position: DropPosition } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const liveRegion = useRef<HTMLSpanElement>(null);

  function announce(id: string, next: string[]) {
    const label = getItemLabel?.(id) ?? id;
    setAnnouncement(`${label} moved to position ${next.indexOf(id) + 1} of ${next.length}.`);
  }

  function applyMove(id: string, next: string[]) {
    if (next.every((item, index) => item === items[index])) return;
    onReorder(next);
    announce(id, next);
  }

  function endDrag() {
    setDraggedId(null);
    setDropTarget(null);
  }

  return (
    <>
      <ol
        className={className ? `sortable-list ${className}` : "sortable-list"}
        aria-label={ariaLabel}
        onDragOver={(event) => {
          if (draggedId && event.target === event.currentTarget) event.preventDefault();
        }}
        onDrop={(event) => {
          if (event.target === event.currentTarget) endDrag();
          event.preventDefault();
        }}
      >
        {items.map((id, index) => {
          const isDragging = draggedId === id;
          const position = dropTarget?.id === id && draggedId !== id ? dropTarget.position : null;
          const controls: SortableItemControls = {
            index,
            isDragging,
            dropPosition: position,
            canMoveUp: index > 0,
            canMoveDown: index < items.length - 1,
            moveUp: () => applyMove(id, swapAdjacent(items, index, -1)),
            moveDown: () => applyMove(id, swapAdjacent(items, index, 1)),
            dragHandleProps: {
              draggable: !disabled,
              disabled,
              onDragStart: (event) => {
                if (disabled) return;
                event.dataTransfer.setData("text/plain", id);
                event.dataTransfer.effectAllowed = "move";
                setDraggedId(id);
              },
              onDragEnd: endDrag,
              onKeyDown: (event) => {
                if (disabled) return;
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  applyMove(id, swapAdjacent(items, index, -1));
                } else if (event.key === "ArrowDown") {
                  event.preventDefault();
                  applyMove(id, swapAdjacent(items, index, 1));
                } else if (event.key === "Home") {
                  event.preventDefault();
                  applyMove(id, moveItem(items, index, 0));
                } else if (event.key === "End") {
                  event.preventDefault();
                  applyMove(id, moveItem(items, index, items.length - 1));
                }
              },
            },
            itemProps: {
              onDragOver: (event) => {
                if (!draggedId || draggedId === id || disabled) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                const rect = event.currentTarget instanceof HTMLElement
                  ? event.currentTarget.getBoundingClientRect()
                  : { top: 0, height: 0 };
                const hasPoint = rect.height > 0 && typeof event.clientY === "number" && Number.isFinite(event.clientY);
                const nextPosition: DropPosition = hasPoint
                  ? (event.clientY >= rect.top + rect.height / 2 ? "after" : "before")
                  : (index >= items.indexOf(draggedId) ? "after" : "before");
                setDropTarget((current) => (current?.id === id && current.position === nextPosition
                  ? current
                  : { id, position: nextPosition }));
              },
              onDragLeave: () => {
                setDropTarget((current) => (current?.id === id ? null : current));
              },
              onDrop: (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (!draggedId || draggedId === id) { endDrag(); return; }
                const rect = event.currentTarget instanceof HTMLElement
                  ? event.currentTarget.getBoundingClientRect()
                  : { top: 0, height: 0 };
                const hasPoint = rect.height > 0 && typeof event.clientY === "number" && Number.isFinite(event.clientY);
                const dropPosition: DropPosition = dropTarget?.id === id
                  ? dropTarget.position
                  : hasPoint
                    ? (event.clientY >= rect.top + rect.height / 2 ? "after" : "before")
                    : (index >= items.indexOf(draggedId) ? "after" : "before");
                const next = reorderByDrop(items, draggedId, id, dropPosition);
                endDrag();
                applyMove(draggedId, next);
              },
            },
          };
          return (
            <li
              key={id}
              data-sortable-id={id}
              className={[
                "sortable-list__item",
                isDragging && "sortable-list__item--dragging",
                position === "before" && "sortable-list__item--drop-before",
                position === "after" && "sortable-list__item--drop-after",
              ].filter(Boolean).join(" ")}
              {...controls.itemProps}
            >
              {renderItem(id, controls)}
            </li>
          );
        })}
      </ol>
      <span ref={liveRegion} className="sortable-list__announcer" role="status" aria-live="polite">
        {announcement}
      </span>
    </>
  );
}
