import { Button, CardActions, DubCard, DubPackIdentity, DubPackStatistics, PackEditorActions, PackPlaybackButton, type Dub, type PackQueueControls } from "@craft/ui";
import { Folder } from "@craft/icons";
import { canAddDubToPack, type Pack } from "../services/packs";
import type { PackPlayback } from "./PackView";

export interface OwnedPackCardProps extends PackQueueControls {
  pack: Pack;
  username: string;
  playback: PackPlayback;
  onPlay: (dub: Pack["items"][number]["dub"]) => void;
  onPlayAll: (dubs: Pack["items"][number]["dub"][], packId?: string) => void;
  onOpenPack: (pack: Pack) => void;
  onEditPack: (pack: Pack) => void;
  onDeletePack: (pack: Pack) => Promise<void>;
  pending?: boolean;
  pendingDub?: Dub | null;
  onAddPendingDub?: (pack: Pack, dub: Dub) => Promise<void>;
}

export function OwnedPackCard(props: OwnedPackCardProps) {
  const { pack } = props;
  const tracks = pack.items.map(({ dub }) => dub);
  const alreadyAdded = Boolean(props.pendingDub && pack.items.some(({ dub }) => dub.id === props.pendingDub?.id));
  const compatible = !props.pendingDub || canAddDubToPack(pack, props.pendingDub);
  const current = props.activePackId === pack.id
    ? tracks.find((dub) => dub.id === props.playback.nowPlayingId)
    : undefined;
  return <DubCard variant="collection" className="pack-card" mediaKind={pack.kind} distribution={pack.distribution}
    label={`${pack.kind === "vocal" ? "Vocal Pack" : pack.kind === "sample" ? "Sample Pack" : "Dub Pack"}: ${pack.title}`}
    header={<DubPackIdentity pack={pack} compact />}
    playbackLabel={`${pack.title} playback controls`}
    actions={<><PackPlaybackButton kind={pack.kind} fullWidth
      disabled={(pack.status !== "published" && pack.ownerUsername !== props.username) || !tracks.length}
      playing={props.activePackId === pack.id && props.playback.isPlaying}
      onClick={() => {
        if (props.onActivateQueue?.(tracks, pack.id) === false) return;
        if (current) props.onPlay(current);
        else props.onPlayAll(tracks, pack.id);
      }} />
      <CardActions title={pack.title} className="pack-toolbar">
        {props.pendingDub && pack.ownerUsername === props.username && <Button variant="secondary"
          disabled={props.pending || alreadyAdded || !compatible}
          onClick={() => props.pendingDub && void props.onAddPendingDub?.(pack, props.pendingDub)}>
          {alreadyAdded ? "Already in pack" : "Add selected dub"}
        </Button>}
        <Button aria-label="Open pack" variant="primary" leadingIcon={<Folder aria-hidden="true" />} onClick={() => props.onOpenPack(pack)}>Open pack</Button>
      </CardActions></>}>
    {pack.ownerUsername === props.username && <PackEditorActions title={pack.title}
      disabled={props.pending} onEdit={() => props.onEditPack(pack)} onDelete={() => props.onDeletePack(pack)} />}
    {props.pendingDub && pack.ownerUsername === props.username && !compatible
      && <p className="pack-muted">This pack has an incompatible media type or audience.</p>}
    {pack.ownerUsername === props.username && <DubPackStatistics pack={pack} />}
  </DubCard>;
}
