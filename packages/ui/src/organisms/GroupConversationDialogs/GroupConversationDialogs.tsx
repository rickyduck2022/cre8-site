import { useId, useState } from "react";
import { Button } from "../../atoms/Button/Button";
import { Avatar } from "../../atoms/Avatar/Avatar";
import { FriendPicker } from "../../molecules/FriendPicker/FriendPicker";
import { ModalFooter } from "../../molecules/ModalFooter/ModalFooter";
import { Modal } from "../Modal/Modal";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import type { Buddy, GroupAction, GroupConversation } from "../../types/domain";
import "./GroupConversationDialogs.css";

export function CreateGroupDialog({ buddies, initialBuddyIds = [], onCreate, onClose }: {
  buddies: Buddy[]; initialBuddyIds?: string[];
  onCreate: (name: string, userIds: string[], requestId: string) => Promise<boolean>; onClose: () => void;
}) {
  const [name, setName] = useState("");
  const formId = useId();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [selected, setSelected] = useState(initialBuddyIds);
  const submission = useAsyncSubmission("The group could not be created. Your selections are saved. Try again.");
  const eligible = buddies.filter((buddy) => buddy.userId);
  return <Modal isOpen className="group-conversation-dialog" title="New group conversation" onClose={() => submission.requestClose(onClose)}>
    <form id={formId} onSubmit={(event) => {
      event.preventDefault();
      const userIds = eligible.filter((buddy) => selected.includes(buddy.id)).flatMap((buddy) => buddy.userId ? [buddy.userId] : []);
      void submission.run(() => onCreate(name.trim(), userIds, requestId));
    }}>
      <label className="group-conversation-dialog__field">Group name<input autoFocus placeholder="Name your conversation" required maxLength={80} value={name} disabled={submission.pending} onChange={(event) => { setName(event.currentTarget.value); setRequestId(crypto.randomUUID()); }} /></label>
      <p>One conversation, together. Invite at least two friends; they must accept before reading its history. Your direct conversations stay unchanged.</p>
      {eligible.length < 2 && <p role="status">Add at least two friends before creating a group.</p>}
      <FriendPicker buddies={eligible} selectedIds={selected} onChange={(ids) => { setSelected(ids); setRequestId(crypto.randomUUID()); }} disabled={submission.pending} selectionLimit={19} />
      <p role="status">{selected.length + 1} / 20 places, including you and pending invitations.</p>
      {submission.error && <p role="alert">{submission.error}</p>}
      <ModalFooter>
        <Button variant="secondary" disabled={submission.pending} onClick={onClose}>Cancel</Button>
        <Button type="submit" form={formId} loading={submission.pending} disabled={submission.pending || !name.trim() || selected.length < 2 || selected.length > 19}>Create group &amp; invite</Button>
      </ModalFooter>
    </form>
  </Modal>;
}

export function GroupDetailsDialog({ group, currentUserId, buddies, onAction, onOpenProfile, onClose }: {
  group: GroupConversation; currentUserId: string; buddies: Buddy[];
  onAction: (action: GroupAction, input?: { userId?: string; invitationId?: string; name?: string; confirm?: boolean }) => Promise<boolean>;
  onOpenProfile: (username: string) => void; onClose: () => void;
}) {
  const creator = group.creatorId === currentUserId;
  const [name, setName] = useState(group.name);
  const [inviting, setInviting] = useState<string[]>([]);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const submission = useAsyncSubmission("The group could not be updated. Try again.");
  const available = buddies.filter((buddy) => buddy.userId && !group.members.some((member) => member.userId === buddy.userId)
    && !group.invitations.some((invite) => invite.userId === buddy.userId));
  const slots = 20 - group.members.length - group.invitations.length;
  return <Modal isOpen className="group-conversation-dialog" title="Group details" onClose={() => submission.requestClose(onClose)}>
    <header className="group-conversation-dialog__identity"><Avatar name={group.name} size="medium" /><div><h3>{group.name}</h3><p>{group.members.length} joined{creator && group.invitations.length > 0 ? ` · ${group.invitations.length} invited` : ""}</p></div></header>
    {group.archived && <p role="status">Archived — this conversation is read-only.</p>}
    {creator && !group.archived && <form onSubmit={(event) => { event.preventDefault(); void submission.run(() => onAction("rename", { name: name.trim() })); }}>
      <label className="group-conversation-dialog__field">Group name<input required maxLength={80} value={name} disabled={submission.pending} onChange={(event) => setName(event.currentTarget.value)} /></label>
      <Button type="submit" disabled={submission.pending || !name.trim() || name.trim() === group.name}>Rename group</Button>
    </form>}
    <h4>Joined members · {group.members.length}</h4>
    <ul>{group.members.map((member) => <li key={member.userId}>
      <Button variant="tertiary" leadingIcon={<Avatar name={member.displayName} size="small" src={member.avatarUrl} />} onClick={() => onOpenProfile(member.username)}>{member.displayName}</Button>
      {member.userId === group.creatorId && <span>Creator</span>}
      {creator && !group.archived && member.userId !== currentUserId && <Button size="small" variant="secondary" disabled={submission.pending}
        aria-label={`Remove ${member.displayName}`} onClick={() => void submission.run(() => onAction("remove", { userId: member.userId }))}>Remove</Button>}
    </li>)}</ul>
    {creator && !group.archived && <>
      <h4>Pending invitations · {group.invitations.length}</h4>
      <ul>{group.invitations.map((invite) => <li key={invite.id}>{invite.displayName} <Button size="small" variant="tertiary" disabled={submission.pending}
        aria-label={`Cancel invitation for ${invite.displayName}`} onClick={() => void submission.run(() => onAction("cancel", { invitationId: invite.id }))}>Cancel invite</Button></li>)}</ul>
      {!group.invitations.length && <p>No invitations waiting for a response.</p>}
      <p>{slots} / 20 places available. New members can read the full history, but old media permissions stay unchanged.</p>
      {slots > 0 && <form onSubmit={(event) => {
        event.preventDefault();
        void submission.run(async () => {
          for (const id of inviting) {
            const userId = available.find((buddy) => buddy.id === id)?.userId;
            if (!userId || !await onAction("invite", { userId })) return false;
            setInviting((current) => current.filter((entry) => entry !== id));
          }
          return true;
        });
      }}>
        <h4>Invite more friends</h4>
        <FriendPicker buddies={available} selectedIds={inviting} onChange={setInviting} disabled={submission.pending} selectionLimit={slots} />
        <Button social type="submit" disabled={submission.pending || !inviting.length || inviting.length > slots}>Invite selected friends</Button>
      </form>}
    </>}
    {submission.error && <p role="alert">{submission.error}</p>}
    {(!creator || !group.archived) && <div className="group-conversation-dialog__leave">
      {confirmLeave ? <>
        <p>{creator ? "Close this group for everyone? Its history stays available read-only to current members. All pending invitations will be cancelled." : "Leave this group? You will lose access to its conversation history."}</p>
        <Button variant="secondary" disabled={submission.pending} onClick={() => setConfirmLeave(false)}>Cancel</Button>
        <Button disabled={submission.pending} onClick={() => void submission.run(async () => {
          const result = await onAction("leave", { confirm: true });
          if (result) onClose();
          return result;
        })}>{creator ? "Confirm close group" : "Confirm leave group"}</Button>
      </> : <Button variant="secondary" disabled={submission.pending} onClick={() => setConfirmLeave(true)}>{creator ? "Close group" : "Leave group"}</Button>}
    </div>}
    <ModalFooter><Button disabled={submission.pending} variant="secondary" onClick={onClose}>Done</Button></ModalFooter>
  </Modal>;
}
