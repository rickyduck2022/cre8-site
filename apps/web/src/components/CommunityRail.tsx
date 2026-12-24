import { useId, useLayoutEffect, useState } from "react";
import { Disc3, Headphones, ListMusic, Mail, MessageCircle, UserPlus, Users } from "@craft/icons";
import { useReleaseRail, ArtistCard, AudioPlayer, Badge, Button, Checkbox, CollectionTabs, CommunityPanel, GroupInvitationCard, InviteCard, Modal, SidebarSection, TrackArtwork, useAsyncSubmission,
  type Buddy, type Dub, type DubPack, type GroupInvitation, type MemberProfile } from "@craft/ui";
import { changeOnlineVisibility, railRequest, type useCommunityRail } from "../hooks/useCommunityRail";
import "./CommunityRail.css";

type Props = {
  variant?: "sidebar" | "page";
  ownerId: string;
  username: string;
  rail: ReturnType<typeof useCommunityRail>;
  connected: boolean;
  approved: boolean;
  buddies: Buddy[];
  suggestions: MemberProfile[];
  invitations: GroupInvitation[];
  dubs: Dub[];
  packs: DubPack[];
  playback: { queuePackId: string | null; nowPlayingId: string | null; isPlaying: boolean; currentTime: number; duration: number; playbackError: string | null };
  onRespond: (invite: GroupInvitation, accept: boolean) => Promise<boolean>;
  onAdd: (username: string) => Promise<string | null>;
  onProfile: (username: string) => void;
  onMessage: (id: string) => void;
  onFriends: () => void;
  onMessenger: () => void;
  onDub: (dub: Dub) => void;
  onReplay: (dub: Dub, pack?: DubPack) => void;
  onSeekProgress: (progress: number, dub: Dub) => void;
  onPack: (pack: DubPack) => void;
};

function SuggestedMember({ person, onAdd, onProfile }: { person: MemberProfile; onAdd: Props["onAdd"]; onProfile: Props["onProfile"] }) {
  const submission = useAsyncSubmission("That friend could not be added. Try again.");
  return <li>
    <ArtistCard variant="compact" name={person.displayName} username={person.username} avatarUrl={person.avatarUrl} aListApproved={person.aListApproved}
      detail={person.genre} onOpenProfile={onProfile}
      action={<Button social size="small" variant="primary" leadingIcon={<UserPlus />} aria-label={`Add ${person.displayName} as a friend`}
        loading={submission.pending} disabled={submission.pending}
        onClick={() => void submission.run(async () => Boolean(await onAdd(person.username)))}>Add</Button>} />
    {submission.error && <p role="alert">{submission.error}</p>}
  </li>;
}

function readInvite(key: string) {
  try { return localStorage.getItem(key) ?? ""; }
  catch { return ""; }
}

function InviteManager({ ownerId, rail, onClose }: Pick<Props, "ownerId" | "rail"> & { onClose: () => void }) {
  const invite = rail.data?.invite;
  const key = `cre8.invite.${ownerId}.${invite?.expiresAt ?? ""}`;
  const [issued, setIssued] = useState<{ token: string; expiresAt: string }>();
  const [notice, setNotice] = useState("");
  const submission = useAsyncSubmission("Could not update your invite or share the link. Try again.");
  const active = Boolean(invite?.expiresAt && Date.parse(invite.expiresAt) > Date.now());
  const token = active ? (issued?.expiresAt === invite?.expiresAt ? issued?.token : readInvite(key)) : "";
  const link = token ? new URL(`/#invite?token=${encodeURIComponent(token)}`, location.origin).href : "";
  async function change(method: "POST" | "DELETE") {
    setNotice("");
    if (method === "POST") {
      const next = await railRequest<{ token: string; expiresAt: string }>("/invite", method, {});
      setIssued(next);
      try {
        localStorage.removeItem(key);
        localStorage.setItem(`cre8.invite.${ownerId}.${next.expiresAt}`, next.token);
      } catch {
        setNotice("Copy the link before closing. This browser could not save it for later.");
      }
    } else {
      await railRequest("/invite", method);
      setIssued(undefined);
      try { localStorage.removeItem(key); } catch { /* The server has already revoked the link. */ }
      setNotice("Invite link revoked.");
    }
    await rail.refresh();
  }
  return <Modal isOpen title="Invite a friend" presentation="modal" onClose={() => { if (!submission.pending) onClose(); }}>
    <div className="community-rail__card">
      <p>Share one reusable signup link, valid for seven days. Only verified new accounts count.</p>
      {invite && <p>Verified signups: <strong>{invite.verifiedSignups}</strong></p>}
      {active && <p>Expires {new Date(invite!.expiresAt!).toLocaleString()}.</p>}
      {active && !link && <p>The link was created on another device or is no longer saved here. Replace it to get a new link.</p>}
      {link && <label>Signup invite link<input className="community-rail__link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} /></label>}
      <div className="community-rail__actions">
        {link && <Button social disabled={submission.pending} onClick={() => void submission.run(async () => {
          if (!navigator.clipboard) throw new Error("Copy the signup invite link from the field above.");
          await navigator.clipboard.writeText(link);
          setNotice("Invite link copied.");
        })}>Copy link</Button>}
        {link && typeof navigator.share === "function" && <Button social variant="secondary" disabled={submission.pending}
          onClick={() => void submission.run(async () => {
            try { await navigator.share({ title: "Join me on cre8", url: link }); }
            catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) throw error; }
          })}>Share link</Button>}
        <Button social variant="secondary" disabled={!invite || submission.pending} onClick={() => void submission.run(() => change("POST"))}>
          {active ? "Replace link" : "Create invite link"}
        </Button>
        {active && <Button variant="tertiary" disabled={submission.pending} onClick={() => void submission.run(() => change("DELETE"))}>Revoke link</Button>}
      </div>
      {active && <small>Replacing or revoking the link stops new signups through it.</small>}
      {notice && <p role="status">{notice}</p>}
      {submission.error && <p role="alert">{submission.error}</p>}
    </div>
  </Modal>;
}

export function CommunityRail({ variant = "sidebar", ownerId, username, rail, connected, approved, buddies, suggestions, invitations, dubs, packs, playback,
  onRespond, onAdd, onProfile, onMessage, onFriends, onMessenger, onDub, onReplay, onSeekProgress, onPack }: Props) {
  const headingId = useId();
  const review = useReleaseRail();
  const reviewing = variant === "sidebar" && !!(review?.kind || review?.collection);
  const releaseTab = { id: `${headingId}-release`, panelId: `${headingId}-release-panel`, label: review?.kind ? "Release" : review?.collection ?? "Release", kind: review?.kind ?? undefined };
  const circleTabs = [
    { id: `${headingId}-social`, panelId: `${headingId}-social-panel`, label: "Social", icon: <Users /> },
    { id: `${headingId}-music`, panelId: `${headingId}-music-panel`, label: "Music", icon: <ListMusic /> },
  ];
  const [selected, setSelected] = useState(circleTabs[0].id);
  const [reviewTab, setReviewTab] = useState(releaseTab.id);
  useLayoutEffect(() => { setReviewTab(releaseTab.id); }, [reviewing, releaseTab.id, review?.reveal, review?.collection, review?.kind]);
  const circleTab = reviewing ? reviewTab : selected;
  const tabs = reviewing ? [releaseTab, ...circleTabs.map(tab => ({ ...tab, icon: undefined }))] : circleTabs;
  const musicTabs = [
    { id: `${headingId}-recent`, panelId: `${headingId}-recent-panel`, label: "Recently Played" },
    { id: `${headingId}-releases`, panelId: `${headingId}-releases-panel`, label: "Latest Releases" },
  ];
  const [musicTab, setMusicTab] = useState(musicTabs[0].id);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [pendingVisibility, setPendingVisibility] = useState<boolean>();
  const presence = useAsyncSubmission("Could not change your online visibility.");
  const clear = useAsyncSubmission("Could not clear your listening history.");
  const { data } = rail;
  const friendNames = new Set(buddies.map((friend) => friend.username));
  const suggested = suggestions.filter((person) => person.id !== ownerId && !friendNames.has(person.username)).slice(0, 3);
  const online = new Set(data?.onlineFriendIds);
  const onlineFriends = buddies.filter((friend) => online.has(friend.id));
  const loading = connected && !data && !rail.error;
  const live = connected && Boolean(data) && !rail.error;
  const mutual = new Set(data?.mutualFriendUsernames);
  const catalogue = (distribution?: string) => distribution === "worldwide" || (distribution === "alist" && approved);
  const published = packs.filter((pack) => pack.status === "published" && catalogue(pack.distribution));
  const packed = new Set(published.flatMap((pack) => pack.items.map(({ dub }) => dub.id)));
  const releases: { id: string; title: string; dub?: Dub; pack?: DubPack; date: string; open: () => void }[] = [
    ...published.filter((pack) => mutual.has(pack.ownerUsername)).map((pack) => ({
      id: `pack:${pack.id}`, title: pack.title, pack, date: pack.publishedAt ?? pack.createdAt, open: () => onPack(pack),
      dub: (playback.queuePackId === pack.id ? pack.items.find(({ dub }) => dub.id === playback.nowPlayingId)?.dub : undefined)
        ?? pack.items.find(({ dub }) => dub.audioUrl)?.dub,
    })),
    ...dubs.filter((dub) => catalogue(dub.distribution) && mutual.has(dub.uploader) && !packed.has(dub.id)).map((dub) => ({
      id: `dub:${dub.id}`, title: dub.title, dub, date: dub.uploadedAt, open: () => onDub(dub),
    })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 4);
  const recent = (data?.history.entries ?? []).flatMap(({ dubId, packId }) => {
    const dub = dubs.find((item) => item.id === dubId);
    if (!dub || (dub.distribution === "alist" && !approved && dub.uploader !== username)) return [];
    const pack = packs.find((item) => item.id === packId && item.items.some((entry) => entry.dub.id === dubId));
    return [{ dub, pack }];
  }).slice(0, 5);
  const renderPlayer = (dub: Dub, pack?: DubPack) => {
    const current = playback.nowPlayingId === dub.id && (!pack || playback.queuePackId === pack.id);
    return <AudioPlayer variant="inline" transportVariant="minimal" mediaKind={dub.mediaKind ?? pack?.kind} distribution={dub.distribution}
      track={{ title: dub.title, artist: dub.artist, artistAListApproved: dub.artistAListApproved, duration: dub.duration,
        artworkContent: <TrackArtwork dub={dub} />, onArtistClick: () => onProfile(dub.uploader) }}
      contextLabel={pack?.title}
      playing={current && playback.isPlaying}
      currentTimeSeconds={current ? playback.currentTime : 0}
      durationSeconds={current ? playback.duration : undefined}
      playbackError={current ? playback.playbackError : undefined}
      onPlayChange={() => onReplay(dub, pack)}
      onSeekProgress={current ? (progress) => onSeekProgress(progress, dub) : undefined}
    />;
  };
  return <div className={`community-rail community-rail--${variant}`}>
    <CommunityPanel className={reviewing ? "community-panel--review" : undefined} variant={variant} circleName="Your Circle" circleDetail={`${buddies.length} ${buddies.length === 1 ? "friend" : "friends"}`}
      scrollResetKey={`${circleTab}:${musicTab}:${review?.reveal}`}
      navigation={<>
        <CollectionTabs className="community-rail__tabs" tabs={tabs} selectedId={circleTab} onSelect={reviewing ? setReviewTab : setSelected} label="Your Circle sections" />
        {circleTab === circleTabs[1].id && <CollectionTabs tabs={musicTabs} selectedId={musicTab} onSelect={setMusicTab}
          label="Circle music" variant="pills" className="community-rail__music-tabs" />}
      </>}>
    {reviewing && <div id={releaseTab.panelId} role="tabpanel" aria-labelledby={releaseTab.id}
      ref={review?.setHost} hidden={circleTab !== releaseTab.id} />}
    {circleTab !== releaseTab.id && rail.error && <div role="alert"><p>{rail.error}</p><Button variant="secondary" size="small" onClick={() => void rail.refresh()}>Retry</Button></div>}
    <div className="community-rail__social" id={circleTabs[0].panelId} role="tabpanel" aria-labelledby={circleTabs[0].id} hidden={circleTab !== circleTabs[0].id}>
    {invitations.length > 0 && <SidebarSection title="Group Invitations" icon={<Mail />} aside={<Badge variant="default">{invitations.length}</Badge>}>
      {invitations.slice(0, 3).map((invite) => <GroupInvitationCard key={invite.id} invite={invite} onRespond={onRespond} compact />)}
      <Button social actionDomain="general" className="community-rail__section-action" size="small" variant="primary" leadingIcon={<MessageCircle />}
        onClick={onMessenger}>View in Messenger</Button>
    </SidebarSection>}
    <SidebarSection title="Online friends" icon={<Users />}
      aside={live && onlineFriends.length > 0 && <Badge variant="default" dot>{onlineFriends.length} online</Badge>}>
        {loading ? <p role="status">Loading online friends…</p> : !live ? <p>Live status is unavailable.</p> : <>
          {!onlineFriends.length && <p>No mutual friends online right now.</p>}
          {onlineFriends.length > 0 && <ul>{onlineFriends.slice(0, 5).map((friend) => <li key={friend.id}>
            <ArtistCard variant="compact" name={friend.displayName} username={friend.username} avatarUrl={friend.avatarUrl}
              aListApproved={friend.aListApproved} onOpenProfile={onProfile}
              action={<Button social actionDomain="general" size="small" variant="primary" leadingIcon={<MessageCircle />} aria-label={`Message ${friend.displayName}`}
                title={`Message ${friend.displayName}`}
                onClick={() => onMessage(friend.id)}>Message</Button>} />
          </li>)}</ul>}
        </>}
      {data && <label className="community-rail__privacy"><Checkbox checked={pendingVisibility ?? data.sharePresence} disabled={presence.pending}
        onChange={(event) => { const visible = event.currentTarget.checked; void presence.run(async () => {
          setPendingVisibility(visible);
          try {
            await changeOnlineVisibility(visible, rail.refresh);
          } finally {
            setPendingVisibility(undefined);
          }
        }); }} /> Show me online to mutual friends</label>}
      {presence.error && <p role="alert">{presence.error}</p>}
    </SidebarSection>
    <SidebarSection title="Suggested friends" icon={<UserPlus />}>
      {suggested.length ? <ul>{suggested.map((person) => <SuggestedMember key={person.id} person={person} onAdd={onAdd} onProfile={onProfile} />)}</ul>
        : <p>No suggestions right now.</p>}
      <Button social className="community-rail__section-action" size="small" variant="secondary" leadingIcon={<Users />}
        onClick={onFriends}>Find friends</Button>
    </SidebarSection>
    <SidebarSection title="Grow your circle" icon={<UserPlus />}>
      <InviteCard variant="embedded" title="Bring your people together" actionVariant="primary"
        onInvite={() => setInviteOpen(true)} description="Share a reusable signup link, valid for seven days." />
    </SidebarSection>
    </div>
    <div id={circleTabs[1].panelId} role="tabpanel" aria-labelledby={circleTabs[1].id} hidden={circleTab !== circleTabs[1].id}
      className="community-rail__music">
      {musicTabs.map((tab, index) => <div key={tab.id} id={tab.panelId} role="tabpanel" aria-labelledby={tab.id}
        className="community-rail__music-panel" hidden={musicTab !== tab.id}>
          {musicTab === tab.id && <SidebarSection title={tab.label}
            icon={index === 0 ? <Headphones /> : <Disc3 />}
            description={index === 0 ? "Pick up where you left off." : "New music from mutual friends."}>
        {loading ? <p role="status">Loading music…</p> : index === 0 ? <>
          {recent.length ? <ul>{recent.map(({ dub, pack }) => <li key={`${dub.id}:${pack?.id ?? ""}`}>{renderPlayer(dub, pack)}</li>)}</ul>
            : <p>{data ? "Tracks you play will appear here." : "Listening history is unavailable."}</p>}
          {Boolean(data?.history.entries.length) && <Button className="community-rail__section-action" size="small" variant="tertiary"
            onClick={() => setClearOpen(true)}>Clear history</Button>}
        </> : releases.length ? <ul>{releases.map((release) => <li className="community-rail__release" key={release.id}>
          {release.dub && renderPlayer(release.dub, release.pack)}
          <Button actionDomain={release.pack?.kind ?? release.dub?.mediaKind ?? "general"} className="community-rail__section-action" size="small" variant="primary" aria-label={`Open ${release.title}`}
            onClick={release.open}>{release.dub ? (release.pack ? "Open pack" : "Open track") : `Open ${release.title}`}</Button>
        </li>)}</ul> : <p>{data ? "No releases from mutual friends yet." : "Circle releases are unavailable."}</p>}
          </SidebarSection>}
      </div>)}
    </div>
    </CommunityPanel>
    {inviteOpen && <InviteManager ownerId={ownerId} rail={rail} onClose={() => setInviteOpen(false)} />}
    {clearOpen && <Modal isOpen title="Clear listening history?" presentation="modal" onClose={() => { if (!clear.pending) setClearOpen(false); }}>
      <p>This clears Recently Played across your signed-in devices. It does not stop playback or change your vaults.</p>
      <Button variant="secondary" disabled={clear.pending} onClick={() => setClearOpen(false)}>Cancel</Button>{" "}
      <Button disabled={clear.pending} loading={clear.pending} onClick={() => void clear.run(async () => {
        await railRequest("/history", "DELETE");
        await rail.refresh();
        setClearOpen(false);
      })}>Clear history</Button>
      {clear.error && <p role="alert">{clear.error}</p>}
    </Modal>}
  </div>;
}
