import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import { FriendPicker } from "../../molecules/FriendPicker/FriendPicker";
import { ModalFooter } from "../../molecules/ModalFooter/ModalFooter";
import { PreviewNotice } from "../../molecules/PreviewNotice/PreviewNotice";
import { Modal } from "../Modal/Modal";
import { AudioPlayer } from "../AudioPlayer/AudioPlayer";
import { TrackArtwork } from "../../templates/shared/TrackArtwork";
import type { Buddy, Dub, DubPack } from "../../types/domain";
import { CompactDubPackCard } from "../DubCard/DubCard";
import { packTypeLabel } from "../DubPackCard/DubPackCard";
import { shareDubToFriends, shareRetryDelaySeconds } from "./shareDubToFriends";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import "./ShareDubDialog.css";

function canShareDubExternally(dub: Dub): boolean {
  return dub.distribution === "worldwide";
}

export type ShareSubject = { type: "dub"; dub: Dub } | { type: "pack"; pack: DubPack };

export interface ShareDialogProps {
  subject: ShareSubject;
  buddies: Buddy[];
  friends?: Buddy[];
  onClose: () => void;
  onFindFriends?: () => void;
  onOpenChat?: (buddyId: string) => void;
  onOpenProfile?: (username: string) => void;
  onPlay?: (dub: Dub) => void;
  onSeekProgress?: (progress: number, dub: Dub) => void;
  isCurrentTrack?: boolean;
  isPlaying?: boolean;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  playbackError?: string | null;
  onSendMessage?: (buddyId: string, text: string, dubId: string) => boolean | Promise<boolean>;
  onSendPack?: (buddyId: string, pack: DubPack, confirmAccess: boolean) => Promise<boolean>;
  onShared?: (sentIds: string[]) => void;
  initialBuddyIds?: string[];
  initiallySentIds?: string[];
  initialFailure?: boolean;
  externalShareUrl?: string;
  onUpdatePreview?: (seconds: number) => Promise<void>;
}

export function ShareDialog({ subject, buddies, friends = buddies, onClose, onFindFriends, onOpenProfile, onPlay, onSeekProgress, isCurrentTrack = false, isPlaying = false, currentTimeSeconds = 0, durationSeconds, playbackError, onSendMessage, onSendPack, onShared, initialBuddyIds = [], initiallySentIds = [], initialFailure = false, externalShareUrl, onUpdatePreview }: ShareDialogProps) {
  const dub = subject.type === "dub" ? subject.dub : undefined;
  const pack = subject.type === "pack" ? subject.pack : undefined;
  const distribution = dub ? (dub.distribution ?? "worldwide") : pack!.distribution;
  const formId = useId();
  const noun = dub
    ? (dub.mediaKind === "vocal" ? "vocal" : dub.mediaKind === "stems-presets" ? "stems-presets" : "dub")
    : (pack!.kind === "stems-presets" ? "bundle" : "pack");
  const sendLabel = dub ? "Send dub" : noun === "bundle" ? "Send bundle" : "Send pack";
  const [recipients] = useState(() => buddies.filter((buddy) => distribution !== "alist" || buddy.aListApproved === true));
  const restrictedAList = distribution === "alist";
  const [confirmAccess, setConfirmAccess] = useState(false);
  const privatePack = Boolean(pack && distribution === "private");
  const [buddyIds, setBuddyIds] = useState<string[]>(initialBuddyIds);
  const [message, setMessage] = useState("");
  const submission = useAsyncSubmission(`The ${noun} could not be sent. Please try again.`);
  const previewSubmission = useAsyncSubmission("The preview length could not be saved. Please try again.");
  const pending = submission.pending || previewSubmission.pending;
  const close = () => previewSubmission.requestClose(() => submission.requestClose(onClose));
  const [previewSeconds, setPreviewSeconds] = useState(dub?.previewSeconds ?? 30);
  const [savedPreviewSeconds, setSavedPreviewSeconds] = useState(dub?.previewSeconds ?? 30);
  const [previewSaved, setPreviewSaved] = useState(false);
  const [activeSection, setActiveSection] = useState<"friends" | "external">("friends");
  const friendsTabId = useId();
  const friendsPanelId = useId();
  const externalTabId = useId();
  const externalPanelId = useId();
  useEffect(() => {
    setPreviewSeconds(dub?.previewSeconds ?? 30);
    setSavedPreviewSeconds(dub?.previewSeconds ?? 30);
  }, [dub?.previewSeconds]);
  const [failed, setFailed] = useState(initialFailure);
  const [failedIds, setFailedIds] = useState<string[]>(initialFailure ? initialBuddyIds : []);
  const [sentIds, setSentIds] = useState<string[]>(initiallySentIds);
  const [failureDetail, setFailureDetail] = useState("");
  const [retryWaitSeconds, setRetryWaitSeconds] = useState(0);
  useEffect(() => {
    if (retryWaitSeconds <= 0) return;
    const timer = window.setInterval(() => setRetryWaitSeconds((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [retryWaitSeconds > 0]);
  const selectedIds = buddyIds.filter((id) => recipients.some((buddy) => buddy.id === id) && !sentIds.includes(id));
  const sentTo = recipients.filter((buddy) => sentIds.includes(buddy.id));
  const [copied, setCopied] = useState(false);
  const copySubmission = useAsyncSubmission("We couldn't copy the link. Select it above and copy it manually.");

  async function savePreview() {
    if (!onUpdatePreview) return;
    setPreviewSaved(false);
    setCopied(false);
    if (await previewSubmission.run(() => onUpdatePreview(previewSeconds))) {
      setSavedPreviewSeconds(previewSeconds);
      setPreviewSaved(true);
    }
  }

  async function copyExternalLink() {
    if (!externalShareUrl || !dub || !canShareDubExternally(dub)) return;
    setCopied(false);
    if (await copySubmission.run(async () => {
      try {
        if (!navigator.clipboard?.writeText) throw new Error();
        await navigator.clipboard.writeText(externalShareUrl);
      } catch {
        throw new Error("We couldn't copy the link. Select it above and copy it manually.");
      }
    })) setCopied(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedIds.length || pending || retryWaitSeconds > 0) return;
    setFailed(false);
    setFailureDetail("");
    await submission.run(async () => {
      const result = dub
        ? await shareDubToFriends(selectedIds, dub.id, message.trim() || `Shared a ${noun}: ${dub.title}`, onSendMessage!)
        : await shareDubToFriends(selectedIds, pack!.id, "", (buddyId) => onSendPack!(buddyId, pack!, confirmAccess));
      const outstanding = [...new Set([...failedIds.filter((id) => !result.sent.includes(id)), ...result.failed])];
      const allSent = [...sentIds, ...result.sent];
      setSentIds(allSent);
      setBuddyIds(outstanding);
      setFailed(outstanding.length > 0);
      setFailedIds(outstanding);
      if (!outstanding.length && result.sent.length) {
        // One success feedback only: the caller notifies, the dialog closes.
        onShared?.(allSent);
        onClose();
      } else if (outstanding.length) {
        setFailureDetail(result.error ?? "");
        setRetryWaitSeconds(shareRetryDelaySeconds(result.error));
      }
    });
  }

  const friendContent = (
    <form aria-busy={pending} className="share-dub-dialog" id={formId} onSubmit={(event) => void submit(event)}>
      <h2 className="share-dub-dialog__section-title">{restrictedAList ? "Share with A-List members" : "Share with friends"}</h2>
      {dub ? <div className="share-dub-dialog__track">
        <span>SHARING</span>
        <AudioPlayer
          mediaKind={dub.mediaKind}
          variant="inline"
          distribution={dub.distribution ?? "worldwide"}
          track={{
            title: dub.title,
            artist: dub.artist,
            artistAListApproved: dub.artistAListApproved,
            artworkContent: <TrackArtwork dub={dub} />,
            duration: dub.duration,
            onArtistClick: onOpenProfile && !pending ? () => onOpenProfile(dub.uploader) : undefined,
          }}
          playing={isCurrentTrack && isPlaying}
          currentTimeSeconds={isCurrentTrack ? currentTimeSeconds : 0}
          durationSeconds={isCurrentTrack ? durationSeconds : undefined}
          playbackError={isCurrentTrack ? playbackError : undefined}
          onPlayChange={() => onPlay?.(dub)}
          onSeekProgress={onSeekProgress ? (progress) => onSeekProgress(progress, dub) : undefined}
        />
      </div> : pack && <CompactDubPackCard pack={pack} />}
      <p className="share-dub-dialog__hint">
        {distribution === "private"
          ? dub
            ? "Sending grants your friends private access. Unsend does not revoke it; manage access in My Dubs. Downloaded files cannot be recalled."
            : `Sending grants your friends private access to all current files in this ${noun}. Downloaded files cannot be recalled.`
          : restrictedAList
            ? dub
              ? "Only approved A-List members can open this dub. Sending to a non-friend adds them to your Friend List."
              : `Only approved A-List members can open this ${noun}.`
            : `Your friends will receive this ${noun} in Messenger.`}
      </p>
      {recipients.length ? (
        <>
          <FriendPicker buddies={recipients} label={restrictedAList ? "A-List members" : "friends"} disabled={pending} disabledIds={sentIds} sharedIds={restrictedAList ? friends.filter((buddy) => buddy.userId && dub?.sharedBuddyIds?.includes(buddy.id)).map((buddy) => `member:${buddy.userId}`) : dub?.sharedBuddyIds} allowSharedIds={failedIds} selectedIds={buddyIds} onChange={setBuddyIds} />
          {privatePack && <label className="share-pack__confirmation"><input type="checkbox" checked={confirmAccess} disabled={pending}
            onChange={(event) => setConfirmAccess(event.currentTarget.checked)} />Grant selected friends access to all current files in this private {noun}.</label>}
          {dub && <label className="share-dub-dialog__message">
            <span>Add a message <small>(optional)</small></span>
            <textarea disabled={pending} maxLength={2000} onChange={(event) => setMessage(event.currentTarget.value)} placeholder="Say something about this dub..." rows={2} value={message} />
          </label>}
          {sentTo.length > 0 && <p className="share-dub-dialog__hint" role="status">Already sent to {sentTo.map((buddy) => buddy.displayName).join(", ")}.</p>}
          {failed && <p className="share-dub-dialog__error" role="alert">Could not send to {recipients.filter((buddy) => failedIds.includes(buddy.id)).map((buddy) => buddy.displayName).join(", ") || "some recipients"}.{failureDetail ? ` ${failureDetail}` : ""} Your selection and message are kept; retry when ready.</p>}
          {retryWaitSeconds > 0 && <p className="share-dub-dialog__hint" role="status">Rate limited. Wait {retryWaitSeconds} {retryWaitSeconds === 1 ? "second" : "seconds"} before retrying.</p>}
          {submission.error && <p className="share-dub-dialog__error" role="alert">{submission.error}</p>}
          <ModalFooter>
            <Button disabled={pending} onClick={close} variant="secondary">Cancel</Button>
            <Button social actionDomain="general" disabled={!selectedIds.length || pending || retryWaitSeconds > 0 || (privatePack && !confirmAccess)} form={formId} loading={pending} type="submit">{failed ? "Retry selected" : sendLabel}</Button>
          </ModalFooter>
        </>
      ) : (
        <div className="share-dub-dialog__empty">
          <strong>{restrictedAList ? "No approved A-List members available" : "Start with a friend"}</strong>
          <p>{restrictedAList ? "There are no eligible members to share with right now." : `Add someone to your Friend List, then send them this ${noun}.`}</p>
          {onFindFriends && <Button social disabled={pending} onClick={onFindFriends} type="button">Find friends</Button>}
        </div>
      )}
    </form>
  );

  const showExternal = Boolean(dub && externalShareUrl);
  const externalContent = (
    <section className="share-dub-dialog__external" aria-label="External link">
      <h2 className="share-dub-dialog__section-title">Share externally</h2>
      {dub && canShareDubExternally(dub) ? (
        <>
          <PreviewNotice seconds={savedPreviewSeconds} sharing />
          {onUpdatePreview ? (
            <>
              <label className="share-dub-dialog__preview">
                <span>Logged-out preview length</span>
                <select value={previewSeconds} disabled={pending} onChange={(event) => {
                  setPreviewSeconds(Number(event.currentTarget.value));
                  setPreviewSaved(false);
                  setCopied(false);
                }}>
                  {[30, 60, 90].map((seconds) => <option key={seconds} value={seconds}>{seconds} seconds</option>)}
                </select>
              </label>
              <p className="share-dub-dialog__hint">Your setting applies to every external link for this {noun}. Previews start at the beginning.</p>
              <Button actionDomain={dub?.mediaKind ?? "dub"} variant="primary" disabled={pending || previewSeconds === savedPreviewSeconds} loading={previewSubmission.pending} onClick={() => void savePreview()}>Save preview length</Button>
              {previewSeconds !== savedPreviewSeconds && <p className="share-dub-dialog__hint" role="status">Unsaved preview length. Save it before copying the link; guests still hear up to {savedPreviewSeconds} seconds.</p>}
              {previewSubmission.error && <p className="share-dub-dialog__error" role="alert">{previewSubmission.error}</p>}
              {previewSaved && <p role="status">Preview length saved for all external links.</p>}
            </>
          ) : <p className="share-dub-dialog__hint">The uploader controls the preview length.</p>}
          <label>
            <span className="sr-only">External share link</span>
            <input readOnly value={externalShareUrl} onFocus={(event) => event.currentTarget.select()} />
          </label>
          <Button disabled={pending || copySubmission.pending || previewSeconds !== savedPreviewSeconds} loading={copySubmission.pending} leadingIcon={<Link aria-hidden="true" />} onClick={() => void copyExternalLink()} variant="secondary">Copy link</Button>
          {copied && <p role="status">Link copied.</p>}
          {copySubmission.error && <p className="share-dub-dialog__error" role="alert">{copySubmission.error}</p>}
        </>
      ) : <p className="share-dub-dialog__hint">Public external links are only available for Worldwide files. This {noun} stays protected.</p>}
    </section>
  );

  function navigateSections(event: KeyboardEvent<HTMLButtonElement>) {
    if (pending) return;
    const sections = ["friends", "external"] as const;
    const currentIndex = sections.indexOf(activeSection);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % sections.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex + sections.length - 1) % sections.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = sections.length - 1;
    else return;
    event.preventDefault();
    const next = sections[nextIndex];
    setActiveSection(next);
    document.getElementById(next === "friends" ? friendsTabId : externalTabId)?.focus();
  }

  return (
    <Modal isOpen onClose={close} closeDisabled={pending} title={dub ? `Share ${dub.title}` : `Share ${packTypeLabel(pack!.kind)}`}>
      {showExternal && (
        <div aria-label="Sharing options" className="share-dub-dialog__tabs" role="tablist">
          <Button social={activeSection === "friends"} aria-controls={friendsPanelId} aria-selected={activeSection === "friends"} disabled={pending} id={friendsTabId} onClick={() => setActiveSection("friends")} onKeyDown={navigateSections} role="tab" tabIndex={activeSection === "friends" ? 0 : -1} type="button" variant={activeSection === "friends" ? "primary" : "secondary"}>
            {restrictedAList ? "A-List members" : "Friends"}
          </Button>
          <Button social={activeSection === "external"} aria-controls={externalPanelId} aria-selected={activeSection === "external"} disabled={pending} id={externalTabId} onClick={() => setActiveSection("external")} onKeyDown={navigateSections} role="tab" tabIndex={activeSection === "external" ? 0 : -1} type="button" variant={activeSection === "external" ? "primary" : "secondary"}>
            External link
          </Button>
        </div>
      )}
      {showExternal ? (
        <>
          <div aria-labelledby={friendsTabId} className="share-dub-dialog__tabpanel" hidden={activeSection !== "friends"} id={friendsPanelId} role="tabpanel">
            {friendContent}
          </div>
          <div aria-labelledby={externalTabId} className="share-dub-dialog__tabpanel" hidden={activeSection !== "external"} id={externalPanelId} role="tabpanel">
            {externalContent}
          </div>
        </>
      ) : friendContent}
    </Modal>
  );
}
