import { useId, type ReactNode } from "react";
import { SectionLabel } from "../../atoms/SectionLabel/SectionLabel";
import "./SidebarSection.css";

export interface SidebarSectionProps {
  title: string;
  description?: string;
  variant?: "default" | "card";
  icon?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SidebarSection({ title, description, variant = "default", icon, aside, children, className }: SidebarSectionProps) {
  const id = useId();
  return <section className={["sidebar-section", variant === "card" && "sidebar-section--card", className].filter(Boolean).join(" ")} aria-labelledby={id}>
    <header className="sidebar-section__header">
      {icon && <span className="sidebar-section__icon" aria-hidden="true">{icon}</span>}
      <div className="sidebar-section__heading">
        <h3 id={id}><SectionLabel>{title}</SectionLabel></h3>
        {description && <p className="sidebar-section__description">{description}</p>}
      </div>
      {aside}
    </header>
    <div className="sidebar-section__body">{children}</div>
  </section>;
}
