import { UserPlus } from "@craft/icons";
import { Button, type ButtonVariant } from "../../atoms/Button/Button";
import "../Organisms.css";

export interface InviteCardProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  actionVariant?: ButtonVariant;
  variant?: "default" | "embedded";
  onInvite?: () => void;
  className?: string;
}

export function InviteCard({
  actionLabel = "Invite a friend",
  actionVariant = "secondary",
  variant = "default",
  className,
  description = "Bring your people together and share new sounds.",
  onInvite,
  title = "Better with your people.",
}: InviteCardProps) {
  return (
    <section
      className={[variant === "default" && "organism-card", "invite-card", variant === "embedded" && "invite-card--embedded", className]
        .filter(Boolean)
        .join(" ")}
    >
      {variant === "default" && <UserPlus className="invite-card__icon" aria-hidden="true" />}
      <div>
        <div className="invite-card__title">{title}</div>
        <p className="invite-card__description">{description}</p>
      </div>
      <Button social
        leadingIcon={<UserPlus aria-hidden="true" />}
        onClick={onInvite}
        size="small"
        variant={actionVariant}
      >
        {actionLabel}
      </Button>
    </section>
  );
}
