import { useLayoutEffect, useRef, useState } from "react";

export interface AccountLink {
  mode: "reset-password" | "verify-email";
  token: string;
}

export function readAccountLink(hash: string): AccountLink | null {
  const [route, query] = hash.split("?");
  const mode = route.replace(/^#\/?/, "");
  if (mode !== "reset-password" && mode !== "verify-email") return null;
  const value = new URLSearchParams(query).get("token") ?? "";
  return { mode, token: /^[a-f0-9]+$/i.test(value) ? value : "" };
}

export function useAccountLink() {
  const [link, setLink] = useState(() => readAccountLink(window.location.hash));
  const lastHash = useRef("");
  useLayoutEffect(() => {
    function stripToken() {
      const current = readAccountLink(window.location.hash);
      if (!current) return;
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#/${current.mode}`);
    }
    stripToken();
    lastHash.current = window.location.hash;
    function capture() {
      if (lastHash.current === window.location.hash) return;
      setLink(readAccountLink(window.location.hash));
      stripToken();
      lastHash.current = window.location.hash;
    }
    window.addEventListener("hashchange", capture);
    window.addEventListener("popstate", capture);
    return () => {
      window.removeEventListener("hashchange", capture);
      window.removeEventListener("popstate", capture);
    };
  }, []);

  return {
    link,
    clear: () => {
      setLink(null);
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#sign-in`);
      lastHash.current = window.location.hash;
    },
  };
}
