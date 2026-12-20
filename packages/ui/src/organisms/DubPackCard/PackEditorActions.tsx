import { useState } from "react";
import { Ellipsis, Pencil, Trash } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import { ActionMenu } from "../../molecules/ActionMenu/ActionMenu";
import { CardActions } from "../../molecules/CardActions/CardActions";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import type { MediaKind } from "../../types/domain";
import "./DubPackCard.css";

export function PackEditorActions({ title, mediaKind, onEdit, onDelete, disabled = false }: {
  mediaKind?: MediaKind;
  title: string;
  onEdit?: () => void;
  onDelete?: () => Promise<void>;
  disabled?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const deletion = useAsyncSubmission("The pack could not be deleted.", title);
  if (!onEdit && !onDelete) return null;
  const items = [
    ...(onEdit ? [{ id: "edit", label: "Edit pack", icon: <Pencil aria-hidden="true" /> }] : []),
    ...(onDelete ? [{ id: "delete", label: "Delete pack", icon: <Trash aria-hidden="true" /> }] : []),
  ];
  return <div className="pack-editor-actions">
    <ActionMenu iconOnly actionDomain={mediaKind} label={`More actions for ${title}`} icon={<Ellipsis aria-hidden="true" />}
      disabled={disabled || deletion.pending} items={items}
      onSelect={(id) => {
        if (id === "edit") onEdit?.();
        else setConfirming(true);
      }} />
    {confirming && onDelete && <div role="group" aria-label="Confirm pack deletion">
      <p>Delete {title}? Its files remain in Your Dubs, Your Stems/Presets or Your Vocals based on their remaining published pack memberships. Pack-only access will be removed; downloaded files cannot be recalled.</p>
      <CardActions title={`${title} deletion`} layout="grid">
        <Button size="small" disabled={disabled || deletion.pending} loading={deletion.pending}
          onClick={() => void deletion.run(onDelete).then((deleted) => { if (deleted) setConfirming(false); })}>Confirm delete pack</Button>
        <Button size="small" variant="secondary" disabled={deletion.pending} onClick={() => setConfirming(false)}>Cancel</Button>
      </CardActions>
    </div>}
    {deletion.error && <p role="alert">{deletion.error}</p>}
  </div>;
}
