import { Disc3, Microphone, AudioLines, Folder } from "@craft/icons";
import type { MediaKind } from "../types/domain";
import { Button } from "../atoms/Button/Button";
import "./CollectionTools.css";

export function UploadPicker({ choose, cancel, drafts }: {
  choose: (kind: MediaKind, pack?: boolean) => void;
  cancel: () => void;
  drafts: () => void;
}) {
  return <div className="upload-choice-panel">
    <p className="upload-choice-hint">Choose a single file or group files into a pack.</p>
    <div className="upload-picker" role="group" aria-label="Upload options">
      {([
        ["dub", "Dubs", "Tracks, edits and remixes", Disc3, "Dub Pack"],
        ["vocal", "Vocals", "Hooks, verses and acapellas", Microphone, "Vocal Pack"],
        ["stems-presets", "Stems/Presets", "Private bundle · Audio and preset ZIPs", AudioLines, null],
      ] as const).map(([kind, name, hint, Icon, pack]) =>
        <div className={"upload-choice media-kind--" + kind} key={kind}>
          <div><Icon aria-hidden="true" /><strong>{name}</strong><small>{hint}</small></div>
          <Button actionDomain={kind} onClick={() => choose(kind)}>{name}</Button>
          {pack && <Button actionDomain={kind} leadingIcon={<Folder />} onClick={() => choose(kind, true)}>{pack}</Button>}
        </div>)}
      <div className="upload-picker-actions"><Button variant="tertiary" onClick={cancel}>Cancel</Button></div>
    </div>
    <Button className="upload-picker-drafts" variant="secondary" onClick={drafts}>View drafts</Button>
  </div>;
}
