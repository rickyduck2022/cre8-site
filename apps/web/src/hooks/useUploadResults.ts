import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { UploadResult } from "@craft/ui";

export function useUploadResults(notify: (message: string, type: "success" | "error") => void, owner?: string, session = false) {
  const [results, setResults] = useState<UploadResult[]>([]);
  const timers = useRef(new Map<string, number>());
  const account = useRef(owner);

  const publish = useRef(notify);
  publish.current = notify;
  useLayoutEffect(() => {
    account.current = owner;
    setResults([]);
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current.clear();
    };
  }, [owner]);
  // Editors own transfers. Only store serializable display data here.
  const reportUpload = useCallback((item: UploadResult) => {
    if (account.current !== owner) return;
    setResults(previous => {
      const index = previous.findIndex(entry => entry.id === item.id);
      if (index < 0) return [...previous, item];
      const next = [...previous];
      next[index] = item;
      return next;
    });
  }, [owner]);
  function finish(message: string, type: UploadResult["type"] = "success", details?: Pick<UploadResult, "domain" | "destination" | "skipped">) {
    if (account.current !== owner) return;
    const id = crypto.randomUUID();
    setResults((previous) => [...previous, { id, message, type, ...details }]);
    if (session) return;
    timers.current.set(id, window.setTimeout(() => {
      timers.current.delete(id);
      setResults((previous) => previous.filter((result) => result.id !== id));
      publish.current(message, type);
    }, 30000));
  }
  function dismiss(id: string) {
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
    setResults((previous) => previous.filter((result) => result.id !== id));
  }
  return { reportUpload, uploadResults: account.current === owner ? results : [], finishUpload: finish, dismissUploadResult: dismiss };
}
