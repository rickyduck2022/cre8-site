import { useId, useState } from "react";
import { FriendPicker } from "../FriendPicker/FriendPicker";
import { Button } from "../../atoms/Button/Button";
import type { Buddy, PrivateDeliverySelection } from "../../types/domain";
import "./PrivateDeliveryField.css";

export function privateDeliveryValid(value: PrivateDeliverySelection): boolean {
  return value.mode === "none" || (value.buddyIds.length > 0 && (value.mode === "individual"
    || (value.buddyIds.length >= 2 && value.buddyIds.length <= 19 && Boolean(value.name.trim()) && value.name.trim().length <= 80)));
}

export function PrivateDeliveryResult({ title, pending, groupName, invited, sent, failed, onRetry, onOpen, onDismiss }: {
  title: string; pending: boolean; groupName?: string; invited?: number; sent: number; failed: number;
  onRetry: () => void; onOpen?: () => void; onDismiss: () => void;
}) {
  return <section className="private-delivery audience--private" aria-label={`Delivery for ${title}`} aria-busy={pending}>
    <strong>{title} is published</strong>
    <p role={failed ? "alert" : "status"}>{pending ? (groupName ? "Creating your conversation and sending invitations..." : "Sending individual messages...")
      : failed ? `${sent ? `${sent} sent. ` : ""}Delivery could not be completed. Retry without publishing or uploading again.`
      : groupName ? `"${groupName}" is ready. ${invited} friends invited. They can access this release now; conversation history requires acceptance.`
      : `Sent separately to ${sent} ${sent === 1 ? "friend" : "friends"}.`}</p>
    <div className="private-delivery__actions">
      {!pending && failed > 0 && <Button onClick={onRetry}>Retry delivery</Button>}
      {!pending && onOpen && <Button onClick={onOpen} variant="secondary">{groupName || sent === 1 ? "Open conversation" : "Open Messenger"}</Button>}
      {!pending && <Button onClick={onDismiss} variant="tertiary">Dismiss</Button>}
    </div>
  </section>;
}

export function privateDeliverySummary(value: PrivateDeliverySelection): string {
  if (value.mode === "none") return "Keep private. No messages or invitations will be sent.";
  if (value.mode === "individual") return `Send separately to ${value.buddyIds.length} ${value.buddyIds.length === 1 ? "friend" : "friends"} after publishing.`;
  return `Create "${value.name.trim()}" and invite ${value.buddyIds.length} friends after publishing.`;
}

export function PrivateDeliveryField({ value, onChange, buddies, title, pack = false, disabled = false }: {
  value: PrivateDeliverySelection; onChange: (value: PrivateDeliverySelection) => void;
  buddies: Buddy[]; title: string; pack?: boolean; disabled?: boolean;
}) {
  const id = useId();
  const [savedIds, setSavedIds] = useState(value.mode === "none" ? [] : value.buddyIds);
  const [savedName, setSavedName] = useState(value.mode === "group" ? value.name : "");
  const friends = buddies.filter((buddy) => buddy.userId);
  const selected = value.mode === "none" ? savedIds : value.buddyIds;
  const groupName = value.mode === "group" ? value.name : savedName || title.slice(0, 80);
  return <section className="private-delivery audience--private" aria-label="Private delivery">
    <fieldset className="private-delivery__choices" disabled={disabled} aria-describedby={`${id}-help`}>
      <legend>Share after publishing</legend>
      {([
        ["none", "Keep private", "Publish for yourself without sending."],
        ["group", "Create group conversation", "Invite friends to one shared conversation."],
        ["individual", "Send individually", "Send a separate message to each friend."],
      ] as const).map(([mode, label, description]) => <label key={mode} className="private-delivery__choice">
        <input type="radio" name={`${id}-mode`} value={mode} checked={value.mode === mode} onChange={() => {
          const buddyIds = selected.filter((entry) => friends.some((buddy) => buddy.id === entry));
          onChange(mode === "none" ? { mode } : mode === "individual" ? { mode, buddyIds } : { mode, buddyIds: buddyIds.slice(0, 19), name: groupName });
        }} />
        <span><strong>{label}</strong><small>{description}</small></span>
      </label>)}
    </fieldset>
    <p id={`${id}-help`}>Only publishing sends. Uploading files or saving a draft does not share them.</p>
    {!friends.length && value.mode === "none" && <p>No friends yet. Keep this private and share later after adding friends.</p>}
    {value.mode !== "none" && <>
      {value.mode === "group" && <label className="private-delivery__field">Group name
        <input required maxLength={80} value={value.name} disabled={disabled} onChange={(event) => {
          setSavedName(event.currentTarget.value); onChange({ ...value, name: event.currentTarget.value });
        }} />
      </label>}
      <FriendPicker buddies={friends} selectedIds={value.buddyIds} disabled={disabled}
        selectionLimit={value.mode === "group" ? 19 : undefined}
        onChange={(buddyIds) => { setSavedIds(buddyIds); onChange({ ...value, buddyIds }); }} />
      {value.mode === "group" && <p>{value.buddyIds.length + 1} / 20 places, including you. Choose at least two friends. They must accept to read the conversation.</p>}
      <p>Publishing and sending grants these friends access to {pack ? "all current files in this private pack" : "this private track"}{value.mode === "group" ? ", even before they accept the conversation invitation" : ""}. It does not grant access to other private media. Downloaded files cannot be recalled.</p>
    </>}
    <p role="status">{privateDeliverySummary(value)}</p>
  </section>;
}
