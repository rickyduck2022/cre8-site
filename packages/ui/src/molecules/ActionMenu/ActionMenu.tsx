import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../atoms/Button/Button";
import { useMenuKeyboard } from "../../utils/useMenuKeyboard";
import type { ActionDomain, MediaKind } from "../../types/domain";
import "./ActionMenu.css";

export interface ActionMenuProps {
  activeMediaKind?: MediaKind;
  iconOnly?: boolean;
  social?: boolean;
  actionDomain?: ActionDomain;
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  items: Array<{ id: string; label: string; icon: ReactNode; mediaKind?: MediaKind }>;
  onSelect: (id: string, trigger: HTMLButtonElement) => void;
}

export function ActionMenu({ iconOnly = false, social, activeMediaKind, actionDomain, label, icon, disabled = false, items, onSelect }: ActionMenuProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties>({});
  const focusLast = useRef(false);
  const { onKeyDown, setMenuRef } = useMenuKeyboard();

  function show(last = false) {
    if (disabled || !trigger.current) return;
    const bounds = trigger.current.getBoundingClientRect();
    setPosition({
      left: Math.max(8, Math.min(window.innerWidth - 232, bounds.right - 224)),
      ...(bounds.top > window.innerHeight / 2
        ? { bottom: window.innerHeight - bounds.top + 8, maxHeight: bounds.top - 16 }
        : { top: bounds.bottom + 8, maxHeight: window.innerHeight - bounds.bottom - 16 }),
    });
    focusLast.current = last;
    setOpen(true);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const options = menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    options?.item(focusLast.current ? options.length - 1 : 0)?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target) && !trigger.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    const resize = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", resize);
    };
  }, [open]);

  return <div className="action-menu">
    <Button social={social} title={iconOnly ? label : undefined} actionDomain={actionDomain} ref={trigger} aria-label={label} aria-haspopup="menu" aria-expanded={open}
      className={activeMediaKind ? `action-menu__active-media media-kind--${activeMediaKind}` : undefined}
      aria-controls={open ? id : undefined} disabled={disabled} leadingIcon={icon} hideLabelOnMobile size="small" variant={actionDomain && !iconOnly ? "primary" : "secondary"}
      onClick={() => open ? setOpen(false) : show()} onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); show(event.key === "ArrowUp"); }
      }}>{!iconOnly && label}</Button>
    {open && !disabled && createPortal(<div id={id} role="menu" aria-label={`${label} options`} className="action-menu__popover" style={position}
      data-window-system={trigger.current?.closest("[data-window-system]") ? "" : undefined}
      ref={(node) => { menu.current = node; if (node) setMenuRef(node); }} onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) setOpen(false);
      }}>
      {items.map((item) => <Button key={item.id} role="menuitem" leadingIcon={item.icon} size="small" variant="audio-muted"
        className={item.mediaKind ? `media-kind--${item.mediaKind}` : undefined} onClick={() => {
          setOpen(false);
          if (trigger.current) onSelect(item.id, trigger.current);
        }}>{item.label}</Button>)}
    </div>, trigger.current?.closest("dialog") ?? document.body)}
  </div>;
}
