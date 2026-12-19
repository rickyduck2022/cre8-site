import type { HTMLAttributes, Ref } from "react";

export type ScrollAxis = "x" | "y" | "both";

export type ScrollViewportProps = Omit<HTMLAttributes<HTMLDivElement>, "defaultValue"> & {
  ref?: Ref<HTMLDivElement>;
  /** Scroll direction owned by this viewport. Defaults to vertical. */
  axis?: ScrollAxis;
  /**
   * When true (default), wheel/touch at the boundary does not chain to an
   * ancestor scroller. Set false for top-level feeds so hitting the end of a
   * nested region never feels sticky against the page.
   */
  contained?: boolean;
  /** Smooth-scroll anchor/focus navigation; ignored with reduced motion. */
  smooth?: boolean;
};

export function ScrollViewport({
  axis = "y",
  className,
  contained = true,
  smooth = false,
  ...props
}: ScrollViewportProps) {
  return (
    <div
      {...props}
      className={["scroll-viewport", className].filter(Boolean).join(" ")}
      data-axis={axis}
      data-contained={contained}
      data-smooth={smooth || undefined}
    />
  );
}
