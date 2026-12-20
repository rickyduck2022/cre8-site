import { useCallback, useEffect, useRef, useState } from "react";

type Invite = { expiresAt: string | null; verifiedSignups: number };
type History = { revision: number; entries: { dubId: string; packId?: string; playedAt: string }[] };
export type CommunityRailData = {
  onlineFriendIds: string[];
  mutualFriendUsernames: string[];
  sharePresence: boolean;
  invite: Invite;
  history: History;
};

export async function railRequest<T>(path = "", method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/community-rail${path}`, {
    method, signal, cache: "no-store",
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const result = await response.json();
    throw new Error(result.error ?? "Could not update your community activity.");
  }
  return response.status === 204 ? undefined as T : response.json();
}

export async function changeOnlineVisibility(visible: boolean, refresh: () => Promise<void>) {
  await railRequest("/presence", "PATCH", { visible });
  await refresh();
}

export function useCommunityRail(ownerId: string | undefined) {
  const [snapshot, setSnapshot] = useState<{ ownerId: string; data: CommunityRailData }>();
  const [failure, setFailure] = useState<{ ownerId: string; message: string }>();
  const currentOwner = useRef(ownerId);
  currentOwner.current = ownerId;
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!ownerId || currentOwner.current !== ownerId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const data = await railRequest<CommunityRailData>("", "GET", undefined, controller.signal);
      if (!data?.history || !data.invite || !Array.isArray(data.mutualFriendUsernames) || !Array.isArray(data.onlineFriendIds)) {
        throw new Error("The server returned invalid community activity.");
      }
      if (!controller.signal.aborted && currentOwner.current === ownerId) {
        setSnapshot({ ownerId, data });
        setFailure(undefined);
      }
    } catch (error) {
      if (!controller.signal.aborted && currentOwner.current === ownerId) {
        setFailure({ ownerId, message: error instanceof Error ? error.message : "Could not load community activity." });
      }
    }
  }, [ownerId]);
  useEffect(() => {
    void refresh();
    return () => request.current?.abort();
  }, [refresh]);
  const data = snapshot?.ownerId === ownerId ? snapshot?.data : undefined;
  const revision = data?.history.revision;
  function record(dubId: string, packId?: string) {
    if (revision === undefined || !ownerId || currentOwner.current !== ownerId) return;
    void railRequest("/history", "POST", { dubId, packId, revision }).then(refresh, (error: unknown) => {
      if (currentOwner.current === ownerId) {
        setFailure({ ownerId, message: error instanceof Error ? error.message : "Could not sync listening history." });
      }
    });
  }
  return { data, error: failure?.ownerId === ownerId ? failure?.message : undefined, refresh, record };
}
