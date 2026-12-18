import { ShareDialog } from "../ShareDubDialog/ShareDialog";
import { isPublicPack } from "../../utils/mediaCollection";
import type { Buddy, DubPack } from "../../types/domain";

export function canSharePack(pack: DubPack, username: string) {
  return isPublicPack(pack) && (pack.distribution !== "private" || pack.ownerUsername === username);
}

export interface SharePackDialogProps {
  pack: DubPack;
  buddies: Buddy[];
  onClose: () => void;
  onSend: (buddyId: string, pack: DubPack, confirmAccess: boolean) => Promise<boolean>;
  onOpenChat?: (buddyId: string) => void;
  onShared?: (sentIds: string[]) => void;
  initialBuddyIds?: string[];
}

export function SharePackDialog({ pack, buddies, onClose, onSend, onOpenChat, onShared, initialBuddyIds = [] }: SharePackDialogProps) {
  return <ShareDialog subject={{ type: "pack", pack }} buddies={buddies} onClose={onClose}
    onSendPack={onSend} onOpenChat={onOpenChat} onShared={onShared} initialBuddyIds={initialBuddyIds} />;
}
