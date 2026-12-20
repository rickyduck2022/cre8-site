import { LikeButton } from "@craft/ui";
import { AudioPlayer, Button, FloatingWindow, Modal, TrackArtwork, type Dub } from "@craft/ui";
import type { PlaybackState } from "../hooks/useAudioPlayback";

export interface TrackWindowState {
  dubId: string;
  openRequest: number;
  groupWith?: { id: string; request: number };
}

export function TrackWindow({ dub, entry, stack, state, onActivate, onClose, onActivateQueue, onPlay, onSeek,
  onVolume, onSettings, onDownload, presentation = "window" }: {
  presentation?: "window" | "dialog";
  dub: Dub; entry: TrackWindowState; stack: string[];
  state: PlaybackState & { packContexts?: Record<string, PlaybackState>; audibleContextId?: string | null };
  onActivate: (id: string) => void; onClose: () => void;
  onActivateQueue: (tracks: Dub[], contextId: string) => boolean;
  onPlay: (dub: Dub) => void; onSeek: (progress: number, dub: Dub) => void;
  onVolume: (volume: number) => void;
  onSettings: (contextId: string, settings: Partial<Pick<PlaybackState, "shuffle" | "repeat">>, tracks?: Dub[]) => void;
  onDownload: (dub: Dub) => void;
}) {
  const id = `track:${dub.id}`;
  const active = presentation === "dialog" ? state.nowPlayingId === dub.id
    : state.queuePackId === id && (state.audibleContextId === undefined || state.audibleContextId === id);
  const local = active ? state : state.packContexts?.[id];
  const playing = active && state.isPlaying;
  const play = () => { if (onActivateQueue([dub], id)) onPlay(dub); };
  const content = <>
    <AudioPlayer variant="window" colorVariant="controller" mediaKind={dub.mediaKind} distribution={dub.distribution}
      track={{ title: dub.title, artist: dub.artist, duration: dub.duration, artworkContent: <TrackArtwork dub={dub} /> }}
      playing={playing} currentTimeSeconds={local?.currentTime ?? 0} durationSeconds={local?.duration}
      playbackError={local?.playbackError} onPlayChange={play} volume={state.volume} onVolumeChange={onVolume}
      onSeekProgress={(progress) => { if (onActivateQueue([dub], id)) onSeek(progress, dub); }}
      shuffle={local?.shuffle ?? false} repeat={local?.repeat ?? false}
      onShuffleChange={(shuffle) => onSettings(id, { shuffle }, [dub])} onRepeatChange={(repeat) => onSettings(id, { repeat }, [dub])}
      onPrevious={() => { if (onActivateQueue([dub], id)) onSeek(0, dub); }}
      onNext={() => { if (onActivateQueue([dub], id)) onSeek(0, dub); }} />
    {dub.canDownload === false ? <LikeButton entry={dub} /> : <Button actionDomain={dub.mediaKind ?? "dub"} variant="primary" onClick={() => onDownload(dub)}>Download {dub.mediaKind === "vocal" ? "vocal" : dub.mediaKind === "stems-presets" ? "stems-presets" : "track"}</Button>}
  </>;
  const title = `${dub.mediaKind === "vocal" ? "Vocal" : dub.mediaKind === "stems-presets" ? "Stems/Presets" : "Track"}: ${dub.title}`;
  return presentation === "dialog" ? <Modal isOpen title={title} onClose={onClose}>{content}</Modal>
    : <FloatingWindow windowId={id} title={title}
      kind={dub.mediaKind ?? "dub"} groupWith={entry.groupWith} openRequest={entry.openRequest}
      active={stack.at(-1) === id} order={Math.max(0, stack.indexOf(id))}
      onActivate={() => onActivate(id)} onClose={onClose} playback={{ isPlaying: playing, onToggle: play, trackTitle: dub.title }}>{content}</FloatingWindow>;
}
