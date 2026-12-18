import type { Buddy, Dub } from "../../types/domain";
import { ShareDialog } from "./ShareDialog";

export function canShareDub(dub: Dub, username: string): boolean {
  return dub.distribution !== "private" || dub.uploader === username;
}

export function canShareDubExternally(dub: Dub): boolean {
  return dub.distribution === "worldwide";
}

export interface ShareDubDialogProps {
  dub: Dub;
  buddies: Buddy[];
  friends?: Buddy[];
  onClose: () => void;
  onFindFriends: () => void;
  onOpenChat: (buddyId: string) => void;
  onOpenProfile?: (username: string) => void;
  onPlay: (dub: Dub) => void;
  onSeekProgress?: (progress: number, dub: Dub) => void;
  isCurrentTrack?: boolean;
  isPlaying?: boolean;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  playbackError?: string | null;
  onSendMessage: (buddyId: string, text: string, dubId: string) => boolean | Promise<boolean>;
  onShared?: (sentIds: string[]) => void;
  initialBuddyIds?: string[];
  initiallySentIds?: string[];
  initialFailure?: boolean;
  externalShareUrl?: string;
  onUpdatePreview?: (seconds: number) => Promise<void>;
}

export function ShareDubDialog({ dub, ...props }: ShareDubDialogProps) {
  return <ShareDialog subject={{ type: "dub", dub }} {...props} />;
}
