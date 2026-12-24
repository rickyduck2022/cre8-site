import { useMobileLayout } from "../../utils/useMobileLayout";
import { CollectionRow, QuickFilters, draft, recordOf, useCollectionDetails } from "../shared/CollectionTools";
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AudioLines, ChevronRight, Search } from "@craft/icons";
import { Badge } from "../../atoms/Badge/Badge";
import { Button } from "../../atoms/Button/Button";
import { Pagination, usePagination } from "../../molecules/Pagination/Pagination";
import { SearchField } from "../../molecules/SearchField/SearchField";
import { ShareDubIcon } from "../../molecules/ShareDubIcon/ShareDubIcon";
import { DubCard } from "../../organisms/DubCard/DubCard";
import { DubStatistics } from "../../organisms/DubStatistics/DubStatistics";
import type { Dub } from "../communityTypes";
import type { DubPack } from "../../types/domain";
import type { MediaKind } from "../../types/domain";
import { matchesOwnedFile, type DubSearchFilters } from "../../utils/collectionFilters";
import { createEmptyDubSearchFilters, getDubSearchFilterCount } from "../../organisms/DubSearch/DubSearch";
import { getMediaCollectionEntries, matchesCollectionPack } from "../../utils/mediaCollection";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import { DubSearchToolbar } from "../shared/DubSearchToolbar";
import "../CommunityPageTemplates.css";
import "./MyDubsTemplate.css";

export interface MyDubsTemplateProps {
  mediaKind?: MediaKind | "all";
  title?: string;
  createActions?: ReactNode;
  status?: string;
  onStatusChange?: (value: string) => void;
  onResume?: (pack: DubPack) => void;
  collectionSearch?: { query: string; filters: DubSearchFilters; onClear: () => void };
  searchControls?: ReactNode;
  packs?: DubPack[];
  onCollectionCountChange?: (count: number) => void;
  collectionLoading?: boolean;
  collectionError?: string;
  onRetryCollection?: () => void;
  renderPack?: (pack: DubPack) => ReactNode;
  dubs: Dub[];
  likedDubIds: Set<string>;
  nowPlayingId: string | null;
  isPlaying: boolean;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  volume?: number;
  shuffle?: boolean;
  repeat?: boolean;
  playbackError?: string | null;
  onSeek?: (timeSeconds: number, dub: Dub) => void;
  onSeekProgress?: (progress: number, dub: Dub) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onVolumeChange?: (volume: number) => void;
  onShuffleChange?: (enabled: boolean) => void;
  onRepeatChange?: (enabled: boolean) => void;
  onDownload: (dub: Dub) => void;
  onPlay: (dub: Dub) => void;
  onShareDub?: () => void;
  onShareWithFriend?: (dub: Dub) => void;
  onEditDub: (dub: Dub) => void;
  onDeleteDub: (dub: Dub) => void;
  onRevokeGrant?: (dubId: string, userId: string) => void;
  onAddToPack?: (dub: Dub) => void;
  onOpenProfile?: (username: string) => void;
  onOpenDub?: (dub: Dub) => void;
}

export function MyDubsTemplate({
  mediaKind,
  title = mediaKind === "vocal" ? "Your Vocals" : mediaKind === "stems-presets" ? "Your Stems/Presets" : "My Dubs",
  createActions, status = "All", onStatusChange, onResume, collectionSearch,
  searchControls,
  packs = [],
  onCollectionCountChange,
  collectionLoading = false,
  collectionError,
  onRetryCollection,
  renderPack,
  dubs,
  likedDubIds,
  nowPlayingId,
  isPlaying,
  currentTimeSeconds = 0,
  durationSeconds,
  volume,
  shuffle,
  repeat,
  playbackError,
  onSeek,
  onSeekProgress,
  onPrevious,
  onNext,
  onVolumeChange,
  onShuffleChange,
  onRepeatChange,
  onDownload,
  onPlay,
  onShareDub,
  onShareWithFriend,
  onEditDub,
  onDeleteDub,
  onRevokeGrant,
  onAddToPack,
  onOpenProfile,
  onOpenDub,
}: MyDubsTemplateProps) {
  const isStemsPresets = mediaKind === "stems-presets";
  const isVocal = mediaKind === "vocal";
  const isAll = mediaKind === "all";
  const isAllUploads = isAll && title === "All Uploads";
  const noun = isAll ? "file" : isVocal ? "vocal" : isStemsPresets ? "stems-presets" : "dub";
  const countNoun = "release";
  const uploadLabel = isVocal ? "Share a vocal" : isStemsPresets ? "Create Stems/Presets Bundle" : "Share a dub";
  const [query, setQuery] = useState("");
  const headerTarget = useContext(CollectionHeaderContext);
  const statisticsRefs = useRef(new Map<string, HTMLDetailsElement>());
  const allAudiencesFilters = useMemo(() => ({
    ...createEmptyDubSearchFilters(),
    distributions: ["worldwide", "private", "alist"] as NonNullable<Dub["distribution"]>[],
  }), []);
  const filteredDubs = useMemo(() => {
    if (collectionSearch) return dubs.filter((dub) => matchesOwnedFile(dub, collectionSearch.query, collectionSearch.filters));
    const needle = query.trim().toLocaleLowerCase();
    return dubs.filter((dub) =>
      !needle || [dub.title, dub.artist, dub.genre, ...(dub.tags ?? [])]
        .some((value) => value.toLocaleLowerCase().includes(needle)),
    );
  }, [dubs, query, collectionSearch]);
  const results = useMemo(() => getMediaCollectionEntries(dubs, packs, {
    matchesDub: (dub) => collectionSearch
      ? matchesOwnedFile(dub, collectionSearch.query, collectionSearch.filters)
      : filteredDubs.includes(dub),
    matchesPack: (pack) => collectionSearch
      ? matchesCollectionPack(pack, collectionSearch.query, collectionSearch.filters)
      : matchesCollectionPack(pack, query, allAudiencesFilters),
  }), [dubs, packs, collectionSearch, filteredDubs, query, allAudiencesFilters]);
  const mobile = useMobileLayout();
  const enhanced = isAllUploads && !!onStatusChange;
  const drafts = results.filter(draft);
  const entries = !enhanced || status === "All" ? results : status === "Drafts" ? drafts : results.filter(item => !draft(item));
  const count = entries.length;
  useEffect(() => { onCollectionCountChange?.(entries.length); }, [entries.length, onCollectionCountChange]);
  const searchActive = collectionSearch ? Boolean(collectionSearch.query
    || getDubSearchFilterCount(collectionSearch.filters, ["worldwide", "private", "alist"])) : false;
  const pagination = usePagination(entries, status + (collectionSearch
    ? `${collectionSearch.query}|${JSON.stringify(collectionSearch.filters)}`
    : query));
  const details = useCollectionDetails(pagination.items, enhanced ? "Release" : "", (entry, close) => <>
    <strong>{draft(entry) ? "Draft" : "Published"} · {recordOf(entry).distribution ?? "worldwide"}</strong>
    {entry.type === "pack" && <>
      {draft(entry) ? <ul className="collection-checks" aria-label="Draft checklist">
        {[
          [entry.pack.title.trim(), "Title saved", "Add a title"],
          [entry.pack.items.length || entry.pack.presets?.length, "Files saved", "Add files"],
          ...(entry.pack.kind === "vocal" ? [[entry.pack.licence.trim(), "Usage licence saved", "Add a usage licence"]] : []),
        ].map(([done, saved, next]) => <li key={saved} data-done={!!done}>
          <span aria-hidden="true">{done ? "\u2713" : "\u25cb"}</span>{done ? saved : next}
        </li>)}
      </ul> : entry.pack.licence && <span>{entry.pack.licence}</span>}
      <span>{entry.pack.allowDownloads === false ? "Listen only" : "Downloads allowed"}</span>
      <Button variant="primary" onClick={() => { close(); onResume?.(entry.pack); }}>{draft(entry) ? "Resume draft" : "Edit release"}</Button>
    </>}
    {entry.type === "dub" && <Button variant="primary" onClick={() => { close(); onEditDub(entry.dub); }}>Edit release</Button>}
  </>);
  const manageAccess = (dubId: string) => {
    const details = statisticsRefs.current.get(dubId);
    if (!details) return;
    details.open = true;
    details.querySelector<HTMLElement>(".dub-statistics__access")?.focus();
  };

  const searchField = !collectionSearch && <SearchField
    aria-label={isAll ? "Search your uploads" : isVocal ? "Search your vocals" : isStemsPresets ? "Search your Stems/Presets" : title === "My Dubs" ? "Search my dubs" : "Search your dubs"}
    onChange={(event) => setQuery(event.currentTarget.value)}
    placeholder="Search your tracks, tags, or genres"
    value={query}
  />;
  const collectionHeader = (
    <>
      <section className={createActions ? "page-intro collection-intro" : "page-intro"}>
        <div>
          <span className="eyebrow">YOUR STUDIO</span>
          <h1>{title}</h1>
          {!createActions && <p>{isAll ? "All your uploaded files and packs in one searchable list, including drafts." : isVocal ? "Manage your vocals and Vocal Packs together." : isStemsPresets ? "Manage your stems, preset ZIPs and private bundles." : "Manage your dubs and Dub Packs together."}</p>}
        </div>
        {createActions ? !mobile && createActions : <div className="my-dubs-template__intro-actions">
          <Badge dot variant="audio">{count} {countNoun}{count === 1 ? "" : "s"}</Badge>
          {onShareDub && <Button actionDomain="general" aria-label={uploadLabel} hideLabelOnMobile leadingIcon={<ShareDubIcon desktopIcon={<AudioLines />} />} onClick={onShareDub}>
            {uploadLabel}
          </Button>}
        </div>}
      </section>

      {searchControls ?? (headerTarget && searchField
        ? <DubSearchToolbar query={query} compactVault>{() => searchField}</DubSearchToolbar>
        : searchField)}
    </>
  );
  return (
    <div className="my-dubs-template">
      {headerTarget ? createPortal(<div className="my-dubs-template collection-header">{collectionHeader}</div>, headerTarget) : collectionHeader}
      {mobile && createActions}
      {enhanced && <QuickFilters choices={[["All", results.length], ["Drafts", drafts.length], ["Published", results.length - drafts.length]]}
        value={status} change={onStatusChange} />}
      {details.panel}
      {collectionLoading && <p role="status">Loading your packs...</p>}
      {collectionError && <div role="alert"><p>Some packs may be missing because the full pack list could not be loaded: {collectionError}</p>
        <Button variant="secondary" onClick={onRetryCollection}>Retry loading packs</Button></div>}

      <section role="region" aria-label={title}>
        <div className="my-dubs-template__list feed-list" ref={pagination.listRef}>
        {pagination.items.map((entry) => entry.type === "pack"
          ? enhanced ? <CollectionRow key={"pack-" + entry.pack.id} entry={entry} details={details}
              action={<Button size="small" variant="secondary" onClick={() => onResume?.(entry.pack)}>{draft(entry) ? "Resume" : "Edit"}</Button>}>
              {renderPack?.(entry.pack)}
            </CollectionRow> : <div className="my-dubs-template__pack" key={entry.pack.id}>{renderPack?.(entry.pack)}</div>
          : (() => {
          const dub = entry.dub;
          const card = (
          <div className="my-dubs-template__track" key={dub.id}>
            <DubCard
              dub={dub}
              hasLiked={likedDubIds.has(dub.id)}
              isPlaying={isPlaying && nowPlayingId === dub.id}
              isCurrentTrack={nowPlayingId === dub.id}
              currentTimeSeconds={currentTimeSeconds}
              durationSeconds={durationSeconds}
              volume={volume}
              shuffle={shuffle}
              repeat={repeat}
              playbackError={nowPlayingId === dub.id ? playbackError : undefined}
              onSeek={onSeek}
              onSeekProgress={onSeekProgress}
              onPrevious={onPrevious}
              onNext={onNext}
              onVolumeChange={onVolumeChange}
              onShuffleChange={onShuffleChange}
              onRepeatChange={onRepeatChange}
              onDownload={onDownload}
              onOpenProfile={onOpenProfile}
              onPlay={onPlay}
              onOpenDub={onOpenDub}
              onEdit={onEditDub}
              onDelete={onDeleteDub}
              onShareWithFriend={onShareWithFriend}
              onAddToPack={onAddToPack}
              onManageAccess={dub.distribution === "private" ? () => manageAccess(dub.id) : undefined}
              manageable
            />
            <details
              className={`my-dubs-template__statistics my-dubs-template__statistics--${dub.distribution ?? "worldwide"}`}
              ref={(element) => {
                if (element) statisticsRefs.current.set(dub.id, element);
                else statisticsRefs.current.delete(dub.id);
              }}
            >
              <summary><span>Statistics for {dub.title}</span><ChevronRight aria-hidden="true" /></summary>
              <DubStatistics dub={dub} onRevokeGrant={onRevokeGrant} onOpenProfile={onOpenProfile} />
            </details>
          </div>
          );
          return enhanced ? <CollectionRow key={dub.id} entry={entry} details={details}
            action={<Button size="small" variant="secondary" onClick={() => onEditDub(dub)}>Edit</Button>}>{card}</CollectionRow> : card;
        })())}
        {entries.length === 0 && (
          <div className="empty-state">
            <Search aria-hidden="true" />
            <strong>{dubs.length || packs.length || searchActive ? isAllUploads ? "No releases found" : "No matching releases" : `Your first ${noun} starts here`}</strong>
            <span>{dubs.length || packs.length || searchActive ? collectionSearch ? "Try another search or clear your filters." : "Try another track, tag, or genre." : isAll ? "Use Upload to add a dub, Stems/Presets or vocal, or create a pack." : isVocal ? "Upload a vocal or create a Vocal Pack with usage terms." : isStemsPresets ? "Upload audio stems and preset ZIPs as a private bundle." : "Share a dub to add it to your collection."}</span>
            {collectionSearch && searchActive && <Button variant="secondary" onClick={collectionSearch.onClear}>
              {isAllUploads ? "Show all releases" : "Show all uploads"}
            </Button>}
            {!dubs.length && onShareDub && <Button actionDomain="general" aria-label={uploadLabel} hideLabelOnMobile leadingIcon={<ShareDubIcon desktopIcon={<AudioLines />} />} onClick={onShareDub}>{uploadLabel}</Button>}
          </div>
        )}
        </div>
      </section>
      <Pagination
        itemCount={entries.length}
        label={isAll ? "Your uploads" : isVocal ? "Your vocals" : isStemsPresets ? "Your Stems/Presets" : "My dubs"}
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
        page={pagination.page}
        pageSize={pagination.pageSize}
        totalPages={pagination.totalPages}
      />

    </div>
  );
}
