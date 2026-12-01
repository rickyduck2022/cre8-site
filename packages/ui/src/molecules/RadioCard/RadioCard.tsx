import { useId, type ComponentPropsWithoutRef } from "react";
import "./RadioCard.css";
import type { ActionDomain } from "../../types/domain";

export interface RadioCardProps extends Omit<ComponentPropsWithoutRef<"input">, "type" | "children" | "aria-labelledby"> {
  label: string;
  description?: string;
  actionDomain?: ActionDomain;
}

export function RadioCard({ label, description, actionDomain, className, "aria-describedby": describedBy, ...props }: RadioCardProps) {
  const id = useId();
  return (
    <label className="radio-card" data-action-domain={actionDomain}>
      <input {...props} type="radio" className={className ? `radio-card__input ${className}` : "radio-card__input"}
        aria-labelledby={`${id}-label`}
        aria-describedby={[description && `${id}-description`, describedBy].filter(Boolean).join(" ") || undefined} />
      <span className="radio-card__content">
        <strong id={`${id}-label`}>{label}</strong>
        {description && <small id={`${id}-description`}>{description}</small>}
      </span>
    </label>
  );
}
