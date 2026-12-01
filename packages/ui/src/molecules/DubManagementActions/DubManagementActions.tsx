import { Pencil, Trash } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import type { MediaKind } from "../../types/domain";
import "./DubManagementActions.css";

export interface DubManagementActionsProps {
  mediaKind?: MediaKind;
  title: string;
  onEdit: () => void;
  onDelete: () => void;
  size?: "small" | "medium";
  showIcons?: boolean;
}

export function DubManagementActions({
  mediaKind,
  onDelete,
  onEdit,
  size = "small",
  showIcons = false,
  title,
}: DubManagementActionsProps) {
  return (
    <div className="dub-management-actions" aria-label={`Manage ${title}`}>
      <Button actionDomain={mediaKind} aria-label={`Edit ${title}`} leadingIcon={showIcons ? <Pencil /> : undefined} onClick={onEdit} size={size} variant={mediaKind ? "primary" : "secondary"}>
        Edit
      </Button>
      <Button aria-label={`Delete ${title}`} leadingIcon={showIcons ? <Trash /> : undefined} onClick={onDelete} size={size} variant="tertiary">
        Delete
      </Button>
    </div>
  );
}
