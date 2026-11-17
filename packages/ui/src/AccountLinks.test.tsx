import { StrictMode, type ReactNode } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { readAccountLink, useAccountLink } from "../../../apps/web/src/hooks/useAccountLink";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

it("retains a link in memory through StrictMode while removing it from history", () => {
  window.history.replaceState({ preserved: true }, "", "/#/reset-password?token=abcdef1234");
  const { result } = renderHook(() => useAccountLink(), { wrapper: ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode> });
  expect(result.current.link).toEqual({ mode: "reset-password", token: "abcdef1234" });
  expect(window.location.hash).toBe("#/reset-password");
  expect(window.history.state).toEqual({ preserved: true });
  act(() => result.current.clear());
  expect(result.current.link).toBeNull();
  expect(window.location.hash).toBe("#sign-in");
});

it("captures a new link while already mounted without losing it to paired history events", () => {
  const { result } = renderHook(() => useAccountLink());
  act(() => {
    window.history.replaceState(null, "", "/#/verify-email?token=1234abcd");
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  expect(result.current.link).toEqual({ mode: "verify-email", token: "1234abcd" });
  expect(window.location.hash).toBe("#/verify-email");
});

it("recognizes missing/malformed tokens as unusable and ignores external return parameters", () => {
  expect(readAccountLink("#/verify-email?token=not-a-token")).toEqual({ mode: "verify-email", token: "" });
  expect(readAccountLink("#/reset-password")).toEqual({ mode: "reset-password", token: "" });
  expect(readAccountLink("#sign-in?return=https://example.test")).toBeNull();
});
