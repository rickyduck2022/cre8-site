import { useState, type ReactNode } from "react";
import { Button } from "../../atoms/Button/Button";
import "./DismissibleNotice.css";

export interface DismissibleNoticeProps {
  children: ReactNode;
  label: string;
  storageKey: string;
}

export function DismissibleNotice({ children, label, storageKey }: DismissibleNoticeProps) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) === "true";
    } catch (error) {
      console.warn("Unable to read notice preference.", error);
      return false;
    }
  });
  const [saveError, setSaveError] = useState(false);

  function dismiss() {
    try {
      window.localStorage.setItem(storageKey, "true");
      setDismissed(true);
    } catch (error) {
      console.warn("Unable to save notice preference.", error);
      setSaveError(true);
    }
  }

  if (dismissed) return null;

  return <section aria-label={label} className="dismissible-notice" role="note">
    <span className="dismissible-notice__pulse" aria-hidden="true" />
    <div className="dismissible-notice__copy">
      {children}
      {saveError && <span className="dismissible-notice__error" role="alert"> Unable to save your preference. Check browser storage and try again.</span>}
    </div>
    <Button aria-label={`Dismiss ${label}`} className="dismissible-notice__dismiss" onClick={dismiss} size="small" variant="tertiary">
      <span aria-hidden="true">&times;</span>
    </Button>
  </section>;
}
