import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronDown } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import { Avatar } from "../../atoms/Avatar/Avatar";
import { SectionLabel } from "../../atoms/SectionLabel/SectionLabel";
import { Brand } from "../../molecules/Brand/Brand";
import type { ActionDomain, MediaKind } from "../../types/domain";
import "../../foundations/MediaPalette.css";
import "../../foundations/NavigationPalette.css";
import "../Organisms.css";
import "./Navigation.css";

export interface NavigationItem {
  label: string;
  displayLabel?: string;
  icon: ReactNode;
  href?: string;
  badge?: string;
  variant?: "alist" | "private" | "vaults" | "primary";
  mediaKind?: MediaKind;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export interface NavigationSection {
  directLink?: NavigationItem;
  label?: string;
  mediaKind?: MediaKind;
  variant?: "alist";
  icon?: ReactNode;
  items: NavigationItem[];
  action?: { label: string; displayLabel?: string; actionDomain?: ActionDomain; icon: ReactNode; onClick: () => void };
  footer?: ReactNode;
}

export interface NavigationProps {
  domainActions?: boolean;
  sections: NavigationSection[];
  activeItem?: string;
  defaultExpandedSection?: string;
  userName?: string;
  userAvatarUrl?: string;
  userDetail?: string;
  variant?: "sidebar" | "horizontal" | "icons";
  hideOnMobile?: boolean;
  className?: string;
  logoSrc?: string;
  brandDescriptor?: string;
  onUserProfile?: () => void;
}

function isCollapsible(section: NavigationSection) {
  return Boolean(section.label && (section.mediaKind || section.variant === "alist"));
}

export function Navigation({
  domainActions = false,
  activeItem,
  defaultExpandedSection,
  className,
  sections,
  logoSrc,
  brandDescriptor,
  userDetail = "Member",
  userName,
  userAvatarUrl,
  onUserProfile,
  variant = "sidebar",
  hideOnMobile = false,
}: NavigationProps) {
  const list = useRef<HTMLDivElement>(null);
  const activeSection = sections.find((section) => isCollapsible(section) && section.items.some((item) => item.label === activeItem))?.label ?? null;
  const [expandedSection, setExpandedSection] = useState<string | null>(defaultExpandedSection ?? activeSection);
  useEffect(() => { if (activeSection !== null) setExpandedSection(activeSection); }, [activeSection]);

  const activeRowVisible = !activeSection || expandedSection === activeSection;
  useEffect(() => {
    const menu = list.current;
    if (!menu || variant !== "sidebar" || !activeRowVisible) return;
    const row = menu.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row) return;
    const bounds = menu.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    if (item.top < bounds.top) menu.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) menu.scrollTop += item.bottom - bounds.bottom;
  }, [activeItem, activeRowVisible, variant]);

  return (
    <nav
      aria-label="Main navigation"
      className={[
        "organism-card",
        "navigation",
        domainActions && "navigation--domain-actions",
        `navigation--${variant}`,
        hideOnMobile && "navigation--hide-mobile",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="navigation__brand vault-rack">
        <Brand logoSrc={logoSrc} descriptor={brandDescriptor} />
      </div>
      <div ref={list} className="navigation__sections">
        {sections.map((section, sectionIndex) => (
          <NavigationSectionView
            domainActions={domainActions}
            activeItem={activeItem}
            key={section.label ?? sectionIndex}
            section={section}
            expanded={expandedSection === section.label}
            onToggle={() => setExpandedSection((current) => current === section.label ? null : section.label ?? null)}
          />
        ))}
      </div>
      {userName && (
        <div className="navigation__footer">
          <div className="member-identity">
            {onUserProfile ? <button aria-label={`View ${userName}'s profile`} title={`View ${userName}'s profile`} className="navigation__profile-avatar" onClick={onUserProfile} type="button"><Avatar name={userName} size="small" src={userAvatarUrl} /></button> : <Avatar name={userName} size="small" src={userAvatarUrl} />}
            <span className="member-identity__copy">
              {onUserProfile ? <button className="text-button member-identity__name navigation__profile-name" onClick={onUserProfile} type="button">{userName}</button> : <span className="member-identity__name">{userName}</span>}
              <span className="member-identity__detail">{userDetail}</span>
            </span>
          </div>
        </div>
      )}
    </nav>
  );
}

interface NavigationSectionViewProps {
  domainActions: boolean;
  section: NavigationSection;
  activeItem?: string;
  expanded: boolean;
  onToggle: () => void;
}

function NavigationSectionView({
  domainActions,
  activeItem,
  section,
  expanded,
  onToggle,
}: NavigationSectionViewProps) {
  const itemsId = useId();
  const collapsible = isCollapsible(section);
  if (section.directLink) {
    const item = section.directLink;
    return <div className="navigation__section">
      <a href={item.href} onClick={item.onClick} aria-label={item.label} title={item.label} aria-current={activeItem === item.label ? "page" : undefined}
        data-action-domain={domainActions ? item.mediaKind ?? "general" : undefined}
        className={`button button--medium button--audio-muted navigation__top-item navigation__section-toggle navigation__section-link media-kind--${item.mediaKind}`}>
        <span className="button__icon" aria-hidden="true">{item.icon}</span>
        <span className="button__label">{item.displayLabel ?? item.label}</span>
      </a>
    </div>;
  }
  return (
    <div className="navigation__section">
      {section.variant === "alist" && collapsible ? (
        <button type="button" className="navigation__section-toggle navigation__item navigation__item--alist"
          data-action-domain={domainActions ? section.items.find((item) => item.label === activeItem)?.mediaKind ?? "general" : undefined}
          data-current={section.items.some((item) => item.label === activeItem) ? "true" : undefined}
          aria-label={`${section.label} menu`} title={`${section.label} menu`} aria-expanded={expanded} aria-controls={itemsId} onClick={onToggle}>
          <span aria-hidden="true" className="navigation__icon">{section.icon}</span>
          <span className="navigation__label">{section.label}</span>
          <ChevronDown aria-hidden="true" className="navigation__section-chevron" />
        </button>
      ) : collapsible ? (
        <Button className={`navigation__top-item navigation__section-toggle media-kind--${section.mediaKind}`} variant="audio"
          actionDomain={domainActions ? section.mediaKind ?? "general" : undefined}
          data-current={section.items.some((item) => item.label === activeItem) ? "true" : undefined}
          leadingIcon={section.icon} aria-label={`${section.label} menu`} title={`${section.label} menu`} aria-expanded={expanded} aria-controls={itemsId} onClick={onToggle}>
          <span>{section.label}</span><ChevronDown aria-hidden="true" className="navigation__section-chevron" />
        </Button>
      ) : section.label && (
        <SectionLabel className="navigation__section-label">{section.label}</SectionLabel>
      )}
      <div className={`navigation__items${collapsible ? " navigation__items--nested" : ""}`} id={itemsId} hidden={collapsible && !expanded}>
        {section.items.map((item) => (
          <a
            data-action-domain={domainActions ? item.mediaKind ?? "general" : undefined}
            aria-current={activeItem === item.label ? "page" : undefined}
            aria-label={item.label}
            className={["navigation__item", item.variant === "primary" && "navigation__top-item", item.variant && `navigation__item--${item.variant}`, item.mediaKind && `media-kind--${item.mediaKind}`].filter(Boolean).join(" ")}
            href={item.href ?? "#"}
            key={item.label}
            onClick={item.onClick}
            title={item.label}
          >
            <span aria-hidden="true" className="navigation__icon">
              {item.icon}
            </span>
            <span className="navigation__label">{item.displayLabel ?? item.label}</span>
            {item.badge && (
              <span className="navigation__badge">{item.badge}</span>
            )}
          </a>
        ))}
        {section.action && <Button className="navigation__action" size="small" variant="primary"
          actionDomain={section.action.actionDomain ?? (domainActions ? section.mediaKind ?? "general" : undefined)}
          aria-label={section.action.label} title={section.action.label} leadingIcon={section.action.icon} onClick={section.action.onClick}>
          {section.action.displayLabel ?? section.action.label}
        </Button>}
      </div>
      {section.footer && (
        <div className="navigation__section-footer">{section.footer}</div>
      )}
    </div>
  );
}
