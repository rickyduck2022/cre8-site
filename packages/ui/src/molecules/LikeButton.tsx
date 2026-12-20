import { createContext, useContext, useState } from "react";
import { Heart } from "@craft/icons";
import { Button } from "../atoms/Button/Button";
import type { Dub, DubPack } from "../types/domain";

type SetLike = (collection: "packs" | "dubs", id: string, liked: boolean) => Promise<void>;
export const LikeContext = createContext<SetLike | null>(null);

export function LikeButton({ entry, disabled, liked = entry.likedByCurrentUser === true }: {
  entry: Dub | DubPack; disabled?: boolean; liked?: boolean;
}) {
  const setLike = useContext(LikeContext);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const pack = "items" in entry;
  return <>
    <Button actionDomain={pack ? entry.kind : entry.mediaKind ?? "dub"} size="small"
      leadingIcon={<Heart />} aria-pressed={liked} loading={pending} disabled={disabled || pending || !setLike}
      onClick={async () => {
        if (!setLike || pending) return;
        setPending(true);
        setError("");
        try { await setLike(pack ? "packs" : "dubs", entry.id, !liked); }
        catch { setError("Could not update your like. Try again."); }
        finally { setPending(false); }
      }}>{liked ? "Liked" : "Like"}</Button>
    {error && <span role="alert">{error}</span>}
  </>;
}
