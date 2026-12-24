import { ReviewPageContext } from "../../molecules/ReleaseReview/ReleaseReview";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ScrollViewport } from "../../atoms/ScrollViewport/ScrollViewport";
import { Button } from "../../atoms/Button/Button";
import { ModalFooterOutlet } from "../../molecules/ModalFooter/ModalFooter";
import { cn } from "../../utils/cn";
import { FloatingWindow, useFeatureWindowSystem, type FeatureWindowSystem } from "../Window/Window";
import { useAppMode, useModeChangeGuard } from "../../foundations/AppModeContext";
import "../Organisms.css";

/**
 * Mobile dialogs use dark, shadowed header/footer surfaces around scrollable content.
 * Place actions in ModalFooter; submit buttons must reference their form's id.
 * Use closeDisabled for non-cancellable submissions, with guarded onClose handlers.
 */
export interface ModalProps {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  closeDisabled?: boolean;
  presentation?: "feature" | "modal" | "page";
  nonModal?: boolean;
  openRequest?: number;
  guardModeChange?: boolean;
  onModeChangeClose?: () => void;
  /** Editor pages only: return to the originating section. Rendered as a Back action beside Close. */
  onBack?: () => void;
  /** For pages with their own exit actions. Escape still uses onClose. */
  hidePageActions?: boolean;
}

function FeatureDialogWindow({ title, onClose, closeDisabled, className, children, system, openRequest = 1 }: Omit<ModalProps, "isOpen"> & { system: FeatureWindowSystem }) {
  const generatedId = useId();
  const id = `dialog:${generatedId}`;
  const { onActivate, onRemove, stack } = system;
  const remove = useRef(onRemove);
  remove.current = onRemove;
  useEffect(() => { if (!stack.includes(id)) onActivate(id); });
  useEffect(() => () => remove.current(id), [id]);
  if (!stack.includes(id)) return null;
  return <FloatingWindow windowId={id} title={title} kind="dialog" autoGroup persistent={false} openRequest={openRequest}
    className={cn("feature-window", className)} active={stack.at(-1) === id} order={Math.max(0, stack.indexOf(id))}
    onActivate={() => onActivate(id)} onClose={onClose} closeDisabled={closeDisabled}>
    <ModalFooterOutlet>
      <div className="feature-window__body">
      {closeDisabled && <p role="status">Please wait for the current action to finish before closing.</p>}
      {children}
      </div>
    </ModalFooterOutlet>
  </FloatingWindow>;
}

export function Modal(props: ModalProps) {
  const system = useFeatureWindowSystem();
  const mode = useAppMode();
  useModeChangeGuard(props.isOpen && props.guardModeChange !== false, Boolean(props.closeDisabled), props.onModeChangeClose ?? props.onClose);
  if (props.presentation === "page") return props.isOpen ? <EditorPage {...props} /> : null;
  if (mode === "explorer" && system && props.presentation !== "modal") {
    return props.isOpen ? <FeatureDialogWindow {...props} system={system} /> : null;
  }
  return <BlockingModal key={props.nonModal ? "non-modal" : "modal"} {...props} />;
}

function EditorPage({ title, children, className, onBack, onClose, closeDisabled, openRequest, hidePageActions }: ModalProps) {
  const titleId = useId();
  const mode = useAppMode();
  const heading = useRef<HTMLHeadingElement>(null);
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const formTop = useRef(0);
  const toggleReview = useCallback((next: boolean) => {
    if (next) formTop.current = scroll.current?.scrollTop ?? 0;
    setOpen(next);
    requestAnimationFrame(() => { if (scroll.current) scroll.current.scrollTop = next ? 0 : formTop.current; });
  }, []);
  useEffect(() => {
    const source = document.activeElement;
    heading.current?.focus();
    return () => {
      if (source instanceof HTMLElement && source.isConnected && document.activeElement === document.body) source.focus();
    };
  }, [openRequest]);
  return <dialog open className={cn("modal", "editor-page", className)} aria-labelledby={titleId}
    onKeyDown={(event) => {
      if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
      event.stopPropagation();
      if (open) { toggleReview(false); header?.querySelector("button")?.focus(); return; }
      if (!closeDisabled) onClose();
    }}>
    <header className="editor-page__heading">
      <h1 id={titleId} tabIndex={-1} ref={heading}>{title}</h1>
      <div ref={setHeader} className="editor-page__review-toggle" />
      {!hidePageActions && onBack && <Button aria-label="Back" disabled={closeDisabled} onClick={onBack} size="small" variant="tertiary">Back</Button>}
      {!hidePageActions && <Button aria-label={mode === "explorer" && title !== "Upload Stems/Presets" ? `Close ${title}` : "Close"} disabled={closeDisabled} onClick={onClose} size="small" variant="tertiary">Close</Button>}
    </header>
    <ModalFooterOutlet>
      <ScrollViewport ref={scroll} className="editor-page__scroll" role="region" aria-labelledby={titleId} tabIndex={0}>
        <div className="editor-page__content" hidden={open} onInvalidCapture={() => setOpen(false)}>
          <ReviewPageContext.Provider value={{ header, panel, open, setOpen: toggleReview }}>
            {children}
          </ReviewPageContext.Provider>
        </div>
        <div className="editor-page__review" ref={setPanel} hidden={!open} />
      </ScrollViewport>
    </ModalFooterOutlet>
  </dialog>;
}

function BlockingModal({
  children,
  className,
  isOpen,
  onClose,
  title,
  closeDisabled = false,
  nonModal = false,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  function requestClose() {
    if (!closeDisabled) onClose();
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) { if (nonModal) dialog.show(); else dialog.showModal(); }
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen, nonModal]);

  const content = (
    <dialog
      aria-labelledby={titleId}
      className={cn("modal", nonModal && "modal--non-modal", className)}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); requestClose(); }
      }}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
      onClose={requestClose}
      ref={dialogRef}
    >
      <div className="modal__surface">
        <header className="modal__header">
          <h2 id={titleId}>{title}</h2>
          <Button disabled={closeDisabled} onClick={requestClose} size="small" variant="tertiary">
            Close
          </Button>
        </header>
        <ModalFooterOutlet>
          <div className="modal__content">
            {closeDisabled && <p role="status">Please wait for the current action to finish before closing.</p>}
            {children}
          </div>
        </ModalFooterOutlet>
      </div>
    </dialog>
  );
  return nonModal ? createPortal(content, document.body) : content;
}
