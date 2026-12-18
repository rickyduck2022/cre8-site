import { forwardRef, type ButtonHTMLAttributes } from "react";
import { GripVertical } from "@craft/icons";
import "./DragHandle.css";

export interface DragHandleProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

export const DragHandle = forwardRef<HTMLButtonElement, DragHandleProps>(function DragHandle(
  { label, className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={className ? `drag-handle ${className}` : "drag-handle"}
      {...props}
    >
      <GripVertical aria-hidden="true" size={20} />
    </button>
  );
});
