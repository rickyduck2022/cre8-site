import { Avatar } from "../../atoms/Avatar/Avatar";
import { Button } from "../../atoms/Button/Button";
import type { GroupInvitation } from "../../types/domain";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import "./GroupInvitationCard.css";

export interface GroupInvitationCardProps {
  invite: GroupInvitation;
  onRespond?: (invite: GroupInvitation, accept: boolean) => Promise<boolean>;
  compact?: boolean;
}

export function GroupInvitationCard({ invite, onRespond, compact = false }: GroupInvitationCardProps) {
  const submission = useAsyncSubmission("The invitation could not be updated. Try again.");
  return <article aria-label={invite.name} className={`group-invitation-card${compact ? " group-invitation-card--compact" : ""}`}>
    <Avatar name={invite.name} size="small" />
    <div className="group-invitation-card__identity"><strong>{invite.name}</strong><p>Invited by {invite.inviter}</p></div>
    {!compact && <p>Accept to join and read the conversation history. Joining does not unlock other private media.</p>}
    <div className="group-invitation-card__actions">
      <Button social size="small" loading={submission.pending} disabled={submission.pending || !onRespond} aria-label={`Accept invitation to ${invite.name}`}
        onClick={() => void submission.run(() => onRespond?.(invite, true) ?? false)}>Accept</Button>
      <Button size="small" variant="tertiary" disabled={submission.pending || !onRespond} aria-label={`Decline invitation to ${invite.name}`}
        onClick={() => void submission.run(() => onRespond?.(invite, false) ?? false)}>Decline</Button>
    </div>
    {submission.error && <p role="alert">{submission.error}</p>}
  </article>;
}
