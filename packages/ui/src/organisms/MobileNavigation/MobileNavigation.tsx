import { useState, type MouseEvent } from "react";
import { Ellipsis } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import { Modal } from "../Modal/Modal";
import { Navigation, type NavigationItem, type NavigationSection } from "../Navigation/Navigation";
import "./MobileNavigation.css";

export interface MobileNavigationProps {
  sections: NavigationSection[];
  activeItem: string;
  primaryHrefs: string[];
}

export function MobileNavigation({ sections, activeItem, primaryHrefs }: MobileNavigationProps) {
  const [menu, setMenu] = useState<string | null | undefined>(undefined);
  const open = menu !== undefined;
  const entries = sections.flatMap((section) => [
    ...(section.directLink ? [{ item: section.directLink, section }] : []),
    ...section.items.map((item) => ({ item, section })),
  ]);
  const primary = primaryHrefs.map((href) => entries.find(({ item }) => item.href === href))
    .filter((entry): entry is { item: NavigationItem; section: NavigationSection } => Boolean(entry));
  const isMediaMenu = (section: NavigationSection) => Boolean(section.label && section.mediaKind && !section.directLink);
  const moreActive = !primary.some(({ item, section }) => isMediaMenu(section)
    ? section.items.some((child) => child.label === activeItem) : item.label === activeItem);
  const menuSections = (menu === null ? sections : sections.filter((section) => section.label === menu)).map((section) => ({
    ...section,
    label: menu === null ? section.label : undefined,
    directLink: section.directLink && {
      ...section.directLink,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => { section.directLink?.onClick?.(event); setMenu(undefined); },
    },
    action: section.action && {
      ...section.action,
      displayLabel: menu === null ? section.action.displayLabel : section.action.label,
      onClick: () => { setMenu(undefined); section.action?.onClick(); },
    },
    items: section.items.map((item) => ({
      ...item,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => { item.onClick?.(event); setMenu(undefined); },
    })),
  }));
  return (
    <>
      <nav className="mobile-tabs mobile-navigation" aria-label="Main sections">
        {primary.map(({ item, section }) => isMediaMenu(section) ? (
          <Button key={item.href} variant="audio" leadingIcon={section.icon ?? item.icon}
            actionDomain={section.mediaKind ?? "general"}
            className={`mobile-navigation__item media-kind--${section.mediaKind}`}
            aria-label={`${section.label} menu`} aria-haspopup="dialog" aria-expanded={open && menu === section.label}
            aria-current={section.items.some((child) => child.label === activeItem) ? "page" : undefined}
            onClick={() => setMenu(section.label)}>
            <span className="mobile-navigation__label">{section.label}</span>
            {item.badge && <span className="mobile-navigation__count" aria-label={`${item.badge} ${section.label}`}>{item.badge}</span>}
          </Button>
        ) : (
          <a aria-current={activeItem === item.label ? "page" : undefined}
            data-action-domain={item.mediaKind ?? "general"}
            className={["mobile-navigation__item", section.directLink && "button--audio-muted", item.variant && `mobile-navigation__item--${item.variant}`, item.mediaKind && `media-kind--${item.mediaKind}`].filter(Boolean).join(" ")}
            href={item.href ?? "#"} key={item.label} onClick={item.onClick}>
            <span className="mobile-navigation__icon" aria-hidden="true">{item.icon}</span>
            <span className="mobile-navigation__label">{item.label}</span>
            {item.badge && <span className="mobile-navigation__count" aria-label={`${item.badge} ${item.label}`}>{item.badge}</span>}
          </a>
        ))}
        <button aria-haspopup="dialog" aria-expanded={open && menu === null} aria-current={moreActive ? "page" : undefined}
          data-action-domain="general"
          className="mobile-navigation__item" onClick={() => setMenu(null)} type="button">
          <span className="mobile-navigation__icon"><Ellipsis aria-hidden="true" /></span>
          <span className="mobile-navigation__label">More</span>
        </button>
      </nav>
      <Modal isOpen={open} onClose={() => setMenu(undefined)} title={menu ?? "Navigation"}
        className={`mobile-navigation__dialog${open && menu !== null ? " mobile-navigation__dialog--sheet" : ""}`} presentation="modal">
        {open && <Navigation domainActions key={menu ?? "all"} sections={menuSections} activeItem={activeItem}
          variant="horizontal" className={`mobile-navigation__menu${menu !== null ? " mobile-navigation__menu--domain" : ""}`} />}
      </Modal>
    </>
  );
}
