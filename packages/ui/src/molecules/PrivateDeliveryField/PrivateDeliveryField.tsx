import { useId, useState } from "react";
import { FriendPicker } from "../FriendPicker/FriendPicker";
import { RadioCard } from "../RadioCard/RadioCard";
import { Button } from "../../atoms/Button/Button";
import type { Buddy, ConversationRecipient, PrivateDeliverySelection } from "../../types/domain";
import "./PrivateDeliveryField.css";

export function privateDeliveryValid(value: PrivateDeliverySelection): boolean {
  return value.mode === "none" || (value.buddyIds.length > 0 && (value.mode === "individual"
    || (value.buddyIds.length >= 2 && value.buddyIds.length <= 19 && Boolean(value.name.trim()) && value.name.trim().length <= 80)));
}

export function PrivateDeliveryResult({ title, pending, groupName, conversationName, invited, sent, failed, onRetry, onOpen, onDismiss }: {
  title: string; pending: boolean; groupName?: string; invited?: number; sent: number; failed: number;
  onRetry: () => void; onOpen?: () => void; onDismiss: () => void;
  conversationName?: string;
}) {
  return <section className="private-delivery audience--private" aria-label={`Delivery for ${title}`} aria-busy={pending}>
    <strong>{title} is published</strong>
    <p role={failed ? "alert" : "status"}>{pending ? (conversationName ? `Sending to ${conversationName}...` : groupName ? "Creating your conversation and sending invitations..." : "Sending individual messages...")
      : failed ? `${sent ? `${sent} sent. ` : ""}Delivery could not be completed. Retry without publishing or uploading again.`
      : conversationName ? `Sent to ${conversationName}.`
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

export function PrivateDeliveryField({ value, onChange, buddies, title, pack = false, disabled = false, bundleGroups, conversation }: {
  value: PrivateDeliverySelection; onChange: (value: PrivateDeliverySelection) => void;
  buddies: Buddy[]; title: string; pack?: boolean; disabled?: boolean;
  bundleGroups?: { options: Array<{ id: string; name: string }>; selected: string | null | undefined; onSelect: (id: string | null | undefined) => void };
  conversation?: ConversationRecipient;
}) {
  const id = useId();
  const [savedIds, setSavedIds] = useState(value.mode === "none" ? [] : value.buddyIds);
  const [savedName, setSavedName] = useState(value.mode === "group" ? value.name : "");
  const friends = buddies.filter((buddy) => buddy.userId);
  const selected = value.mode === "none" ? savedIds : value.buddyIds;
  const groupName = value.mode === "group" ? value.name : savedName || title.slice(0, 80);
  const existing = bundleGroups != null && typeof bundleGroups.selected === "string";
  const choosingGroup = bundleGroups != null && bundleGroups.selected === undefined;
  const groupSelected = existing || choosingGroup || value.mode === "group";
  if (conversation) return <section className="private-delivery private-delivery--field audience--private" aria-label="Private delivery">
    <fieldset className="private-delivery__choices"><legend>Send to</legend>
      <p><strong>Private only.</strong> {bundleGroups ? "This bundle" : pack ? "This pack" : "This track"} will be sent automatically to <strong>{conversation.name}</strong> after {bundleGroups ? "uploading" : "publishing"}.</p>
      <p>Only this conversation receives the upload. It will not appear in public vaults.</p>
    </fieldset>
  </section>;
  function chooseMode(mode: PrivateDeliverySelection["mode"]) {
    bundleGroups?.onSelect(null);
    const buddyIds = selected.filter((entry) => friends.some((buddy) => buddy.id === entry));
    onChange(mode === "none" ? { mode } : mode === "individual" ? { mode, buddyIds } : { mode, buddyIds: buddyIds.slice(0, 19), name: groupName });
  }
  const release = bundleGroups ? "the files in this private bundle" : pack ? "all current files in this private pack" : "this private track";
  return <section className="private-delivery private-delivery--field audience--private" aria-label="Private delivery">
    <fieldset className="private-delivery__choices" disabled={disabled}>
      <legend>{bundleGroups ? "Send to" : "Share after publishing"}</legend>
      <p id={`${id}-help`}>{bundleGroups ? "The bundle is saved privately before sending." : pack ? "Sharing happens only on publish, not when you upload files or save a draft." : "Sharing happens only after the track is published."}</p>
      <div className="private-delivery__options">
      {([
        ["none", "Keep private", bundleGroups ? "Save without sending." : "Publish for yourself without sending."],
        ["group", bundleGroups ? "Group conversation" : "Create group conversation", bundleGroups ? "Create a group or send to an existing one." : "Invite friends to one shared conversation."],
        ["individual", "Send individually", "Send a separate message to each friend."],
      ] as const).map(([mode, label, description]) => <RadioCard key={mode} label={label} description={description}
        aria-describedby={`${id}-help`} name={`${id}-mode`} value={mode} checked={mode === "group" ? groupSelected : !groupSelected && value.mode === mode} onChange={() => {
          if (bundleGroups && mode === "group") bundleGroups.onSelect(undefined);
          else chooseMode(mode);
        }} />)}
      </div>
    </fieldset>
    {bundleGroups && groupSelected && <fieldset className="private-delivery__choices private-delivery__details" disabled={disabled}>
      <legend>Group destination</legend>
      <div className="private-delivery__group-options">
        <RadioCard label="Create new" name={`${id}-group-mode`} checked={!existing && !choosingGroup} onChange={() => chooseMode("group")} />
        <RadioCard label="Choose existing" name={`${id}-group-mode`} checked={existing}
          disabled={!existing && !bundleGroups.options.length}
          description={!bundleGroups.options.length && !existing ? "No eligible groups available." : undefined}
          onChange={() => bundleGroups.onSelect("")} />
      </div>
    </fieldset>}
    {existing && <div className="private-delivery__details">
      <label className="private-delivery__field">Group conversation
        <select aria-describedby={`${id}-group-access`} value={bundleGroups.selected ?? ""} required disabled={disabled} onChange={(event) => bundleGroups.onSelect(event.currentTarget.value)}>
          <option value="">Choose a group</option>
          {bundleGroups.selected && !bundleGroups.options.some(({ id: groupId }) => groupId === bundleGroups.selected) && <option value={bundleGroups.selected}>Conversation unavailable</option>}
          {bundleGroups.options.map(({ id: groupId, name }) => <option key={groupId} value={groupId}>{name}</option>)}
        </select>
      </label>
      <p id={`${id}-group-access`}>Sending gives current group members access to {release}. Downloaded files cannot be recalled.</p>
    </div>}
    {!groupSelected && !friends.length && value.mode === "none" && <p>No friends yet. Keep this private and share later after adding friends.</p>}
    {!existing && !choosingGroup && value.mode !== "none" && <div className="private-delivery__details">
      {value.mode === "group" && <label className="private-delivery__field">Group name
        <input required maxLength={80} value={value.name} disabled={disabled} onChange={(event) => {
          setSavedName(event.currentTarget.value); onChange({ ...value, name: event.currentTarget.value });
        }} />
      </label>}
      <FriendPicker buddies={friends} selectedIds={value.buddyIds} disabled={disabled}
        description={value.mode === "group" ? "Choose 2 to 19 friends. The group has 20 places, including you." : "Choose at least one friend."}
        selectionLimit={value.mode === "group" ? 19 : undefined}
        onChange={(buddyIds) => { setSavedIds(buddyIds); onChange({ ...value, buddyIds }); }} />
      {friends.length > 0 && <p>Recipients get access to {release} only{value.mode === "group" ? ", even before they accept the invitation. They must accept to read the conversation" : ""}. Downloaded files cannot be recalled.</p>}
    </div>}
  </section>;
}
