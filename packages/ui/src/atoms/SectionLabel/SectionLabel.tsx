import type { HTMLAttributes } from "react";
import "./SectionLabel.css";

export function SectionLabel({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span {...props} className={["section-label", className].filter(Boolean).join(" ")} />;
}
