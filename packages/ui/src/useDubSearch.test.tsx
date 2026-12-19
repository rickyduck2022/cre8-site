import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createEmptyDubSearchFilters } from "./organisms/DubSearch/DubSearch";
import { useDubSearch } from "../../../apps/web/src/hooks/useDubSearch";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it("scopes server search by media kind and cancels in-flight requests when switching vaults", async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ dubs: [] }) });
  vi.stubGlobal("fetch", fetcher);
  const filters = createEmptyDubSearchFilters();
  const { rerender } = renderHook(({ kind }: { kind: "dub" | "stems-presets" }) => useDubSearch("Break", filters, true, "feed", kind), {
    initialProps: { kind: "dub" },
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  expect(fetcher.mock.calls[0][0]).toContain("mediaKind=dub");
  const signal = fetcher.mock.calls[0][1].signal;
  rerender({ kind: "stems-presets" });
  expect(signal.aborted).toBe(true);
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  expect(fetcher.mock.calls[1][0]).toContain("mediaKind=stems-presets");
  expect(fetcher.mock.calls[1][0]).toContain("distributionType=worldwide");
});
it("sends multiple quick styles through the existing tag filters without losing other criteria", async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ dubs: [] }) });
  vi.stubGlobal("fetch", fetcher);
  const filters = { ...createEmptyDubSearchFilters(), tags: ["Jungle", "Liquid"], minBpm: "170", fileType: "WAV" };
  const { rerender } = renderHook(({ tags }) => useDubSearch("Break", { ...filters, tags }, true, "feed", "dub"), {
    initialProps: { tags: filters.tags },
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  const params = new URL(fetcher.mock.calls[0][0], "http://localhost").searchParams;
  expect(params.getAll("tag")).toEqual(["Jungle", "Liquid"]);
  expect(params.get("q")).toBe("Break");
  expect(params.get("minBpm")).toBe("170");
  expect(params.get("fileType")).toBe("WAV");
  rerender({ tags: [] });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  expect(new URL(fetcher.mock.calls[1][0], "http://localhost").searchParams.getAll("tag")).toEqual([]);
});
