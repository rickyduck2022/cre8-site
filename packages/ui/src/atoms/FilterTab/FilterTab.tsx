import type { ButtonHTMLAttributes } from "react";
import type { ActionDomain } from "../../types/domain";
import "../../foundations/MediaPalette.css";
import "./FilterTab.css";

export interface FilterTabProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  actionDomain?: ActionDomain;
}

export function FilterTab({
  actionDomain,
  active = false,
  children,
  className,
  type = "button",
  ...props
}: FilterTabProps) {
  const classes = ["filter-tab", active && "filter-tab--active", className]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      aria-selected={active}
      data-action-domain={actionDomain}
      className={classes}
      role="tab"
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}
