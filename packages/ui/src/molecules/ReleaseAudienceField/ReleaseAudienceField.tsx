import { useId } from "react";
import type { Dub } from "../../types/domain";

type Audience = NonNullable<Dub["distribution"]>;

interface ReleaseAudienceFieldProps {
  value: Audience;
  onChange: (value: Audience) => void;
  disabled?: boolean;
  className?: string;
  description?: string;
}

const descriptions: Record<Audience, string> = {
  worldwide: "Appears in Worldwide. Visible to all members, with public share previews.",
  private: "Only you and the recipients you grant access can listen.",
  alist: "Appears in A-List only. Approved A-List members can listen; you keep access to your own release.",
};

export function ReleaseAudienceField({ value, onChange, disabled, className, description }: ReleaseAudienceFieldProps) {
  const helpId = useId();
  return <label className={className}>
    <span>Distribution</span>
    <select name="distribution" aria-label="Distribution" aria-describedby={helpId} value={value} disabled={disabled}
      onChange={(event) => {
        const next = event.currentTarget.value;
        if (next === "worldwide" || next === "private" || next === "alist") onChange(next);
      }}>
      <option value="worldwide">Worldwide</option>
      <option value="private">Private</option>
      <option value="alist">A-List</option>
    </select>
    <small id={helpId}>{description ?? descriptions[value]}</small>
  </label>;
}
