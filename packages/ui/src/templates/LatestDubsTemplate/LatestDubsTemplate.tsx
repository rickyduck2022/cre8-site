import { useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Folder, Search, Upload } from "@craft/icons";
import { Badge } from "../../atoms/Badge/Badge";
import { Button } from "../../atoms/Button/Button";
import { ScrollTrigger, useScrollTrigger } from "../../atoms/ScrollTrigger/ScrollTrigger";
import { VaultLabel } from "../../atoms/VaultLabel/VaultLabel";
import "../../foundations/VaultTheme.css";
import { FilterTab } from "../../atoms/FilterTab/FilterTab";
import type { Dub } from "../communityTypes";
import type { MediaKind } from "../../types/domain";
import { matchesOwnedFile } from "../../utils/collectionFilters";
import { getMediaCollectionEntries, isPublicPack, matchesCollectionPack, matchingCollectionPackDubIds } from "../../utils/mediaCollection";
import { formatLocalTimestamp, formatRelativeTime } from "../templateFormatters";
import { TrackArtwork } from "../shared/TrackArtwork";
import { DubCard } from "../../organisms/DubCard/DubCard";
import { DubPackCard, type DubPack } from "../../organisms/DubPackCard/DubPackCard";
import { DubPackStatistics } from "../../organisms/DubPackCard/DubPackStatistics";
import { DubStatistics } from "../../organisms/DubStatistics/DubStatistics";
import { canShareDub } from "../../organisms/ShareDubDialog/ShareDubDialog";
import { DubSearch, createEmptyDubSearchFilters, getDubSearchFilterCount, type DubSearchFilters } from "../../organisms/DubSearch/DubSearch";
import { DubSearchToolbar } from "../shared/DubSearchToolbar";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import "../CommunityPageTemplates.css";
import "./LatestDubsTemplate.css";

const releaseBatchSize = 5;
const ownedAudiences: DubSearchFilters["distributions"] = ["worldwide", "private", "alist"];

type FeedOrder = "newest" | "liked";

export interface LatestDubsTemplateProps {
  mediaKind?: MediaKind;
  activePackId?: string | null;
  dubs: Dub[];
  packs?: DubPack[];
  onPlayPack?: (dubs: Dub[], packId?: string) => void;
  onSharePack?: (pack: DubPack) => void;
  onOpenPack?: (pack: DubPack) => void;
  onEditPack?: (pack: DubPack) => void;
  onDeletePack?: (pack: DubPack) => Promise<void>;
  onDownloadPack?: (pack: DubPack) => Promise<void>;
  onActivateQueue?: (dubs: Dub[], packId?: string) => boolean | void;
  crateId?: string;
  crateName?: string;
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
  query?: string;
  onQueryChange?: (query: string) => void;
  filters?: DubSearchFilters;
  quickTags?: string[];
  onFiltersChange?: (filters: DubSearchFilters) => void;
  fileTypes?: string[];
  isSearching?: boolean;
  searchError?: string | null;
  onDownload: (dub: Dub) => void;
  onOpenProfile: (username: string) => void;
  onOpenDub?: (dub: Dub) => void;
  onPlay: (dub: Dub) => void;
  onPlaySingle?: (dub: Dub) => void;
  brandingImageSrc?: string;
  brandingImageAlt?: string;
  feedName?: string;
  showIntro?: boolean;
  compactHeader?: boolean;
  prioritizeAList?: boolean;
  aListOnly?: boolean;
  queryAlreadyFiltered?: boolean;
  showDistributionFilter?: boolean;
  currentUsername?: string;
  onEditDub?: (dub: Dub) => void;
  onDeleteDub?: (dub: Dub) => void;
  onShareWithFriend?: (dub: Dub) => void;
  /** Page-level upload entry point; omit for accounts without upload access. */
  onUpload?: () => void;
  /** Page-level pack entry point; omit for accounts without upload access. */
  onUploadPack?: () => void;
  onAddToCrate?: (dubId: string) => void;
  onRemoveFromCrate?: (crateId: string, dubId: string) => void;
  ownedCollection?: {
    actions: ReactNode;
    loading: boolean;
    error: string;
    onRetry: () => void;
    onAddToPack?: (dub: Dub) => void;
    onRevokeGrant?: (dubId: string, userId: string) => void;
  };
}

export function LatestDubsTemplate({
  mediaKind,
  activePackId,
  dubs,
  packs = [],
  onPlayPack,
  onOpenPack,
  onEditPack,
  onDeletePack,
  onDownloadPack,
  onSharePack,
  onActivateQueue,
  crateId,
  crateName,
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
  query = "",
  onQueryChange,
  filters = createEmptyDubSearchFilters(),
  quickTags,
  onFiltersChange,
  fileTypes,
  isSearching,
  searchError,
  onDownload,
  onOpenProfile,
  onOpenDub,
  onPlay,
  onPlaySingle,
  brandingImageSrc,
  brandingImageAlt = "Cre8 DnB branding",
  feedName = "Dub Vault",
  showIntro = true,
  compactHeader = false,
  prioritizeAList = false,
  aListOnly = false,
  queryAlreadyFiltered = false,
  showDistributionFilter = true,
  currentUsername,
  onEditDub,
  onDeleteDub,
  onShareWithFriend,
  onUpload,
  onUploadPack,
  onAddToCrate,
  onRemoveFromCrate,
  ownedCollection,
}: LatestDubsTemplateProps) {
  const [order, setOrder] = useState<FeedOrder>("newest");
  const supportsPacks = Boolean(!crateId && onPlayPack && onOpenPack);
  const headerTarget = useContext(CollectionHeaderContext);
  const sortExplanationId = useId();
  const statisticsId = useId();
  const owned = Boolean(ownedCollection);
  const defaultDistributions = owned ? ownedAudiences : undefined;
  const showPriority = prioritizeAList && dubs.some((dub) => dub.distribution === "alist");
  const noun = mediaKind === "vocal" ? "vocals" : mediaKind === "stems-presets" ? "stems-presets-vault" : "dubs";

  const visibleDubs = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const matchingPackDubIds = new Set(!crateId && onPlayPack && onOpenPack && needle ? packs
      .filter((pack) => pack.status === "published" && `${pack.title} ${pack.description} ${pack.kind === "vocal" ? "Vocal Pack" : pack.kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack"}`.toLocaleLowerCase().includes(needle))
      .flatMap((pack) => pack.items.map(({ dub }) => dub.id)) : []);
    return [...dubs]
      .filter((dub) => !aListOnly || dub.distribution === "alist")
      .filter(
        (dub) =>
          owned || queryAlreadyFiltered || !needle || matchingPackDubIds.has(dub.id) ||
          [dub.title, dub.artist, dub.uploader, dub.genre, ...(dub.tags ?? [])].some((value) =>
            value.toLocaleLowerCase().includes(needle),
          ),
      )
      .sort((a, b) =>
        (prioritizeAList ? Number(b.distribution === "alist") - Number(a.distribution === "alist") : 0) ||
        (order === "newest"
          ? Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt)
          : b.likes - a.likes),
      );
  }, [dubs, order, query, prioritizeAList, aListOnly, queryAlreadyFiltered, packs, crateId, onPlayPack, onOpenPack, owned]);
  const entries = useMemo(() => {
    const collectionFilters = { ...filters, ...(aListOnly ? { distributions: ["alist" as const] } : {}), mediaKind };
    const eligible = supportsPacks ? packs.filter((pack) => (isPublicPack(pack) || (owned && pack.ownerUsername === currentUsername))
      && (!mediaKind || pack.kind === mediaKind) && (!aListOnly || pack.distribution === "alist")) : [];
    return getMediaCollectionEntries(visibleDubs, eligible, {
      order, prioritizeAList,
      matchesDub: (dub) => matchesOwnedFile(dub, owned ? query : "", collectionFilters),
      matchesPack: (pack) => matchesCollectionPack(pack, query, collectionFilters),
    });
  }, [visibleDubs, packs, supportsPacks, mediaKind, aListOnly, filters, query, order, prioritizeAList, owned, currentUsername]);
  const resultsKey = JSON.stringify([query, order, crateId, filters, feedName, mediaKind, aListOnly, prioritizeAList]);
  const resultsRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(releaseBatchSize);
  const hasMore = !isSearching && limit < entries.length;
  const loadMore = useCallback(() => {
    setLimit((current) => current === limit ? current + releaseBatchSize : current);
  }, [limit]);
  // The enclosing scrollport differs between desktop and mobile. Intersection
  // with the browser viewport also respects clipping by either scrollport.
  useScrollTrigger(triggerRef, hasMore ? loadMore : undefined);
  useLayoutEffect(() => {
    setLimit(releaseBatchSize);
    if (resultsRef.current) resultsRef.current.scrollTop = 0;
  }, [resultsKey]);

  const browseControls = (
    <>
      <DubSearchToolbar query={query} compactVault={supportsPacks}
        activeCount={getDubSearchFilterCount(filters, defaultDistributions) + (query.trim() ? 1 : 0)} error={searchError}>
        {(onSearch) => (
          <>
            {compactHeader && showPriority && (
              <span className="sr-only" id={sortExplanationId}>A-List {noun} appear first. Sort order applies within each distribution.</span>
            )}
            <DubSearch mediaKind={mediaKind} resultLabel="releases" query={query} onQueryChange={(value) => onQueryChange?.(value)}
              filters={filters} quickTags={quickTags} onFiltersChange={(value) => onFiltersChange?.(value)} onSearch={onSearch}
              fileTypes={fileTypes} resultCount={entries.length} isSearching={isSearching} error={searchError} showDistributionFilter={showDistributionFilter}
              defaultDistributions={defaultDistributions}
              sortControls={<div className="feed-toolbar feed-toolbar__filters" role="tablist" aria-label={`Sort ${noun}`} aria-describedby={compactHeader && showPriority ? sortExplanationId : undefined}>
                <FilterTab active={order === "newest"} onClick={() => setOrder("newest")}>
                  Newest
                </FilterTab>
                <FilterTab active={order === "liked"} onClick={() => setOrder("liked")}>
                  Most liked
                </FilterTab>
              </div>} />
          </>
        )}
      </DubSearchToolbar>
    </>
  );
  const uploadActions = onUpload || onUploadPack ? (
    <span className="latest-dubs-template__uploads">
      {onUpload && (
        <Button actionDomain={mediaKind === "vocal" ? "vocal" : "dub"} className="latest-dubs-template__upload"
          leadingIcon={<Upload aria-hidden="true" />} onClick={onUpload}>
          {mediaKind === "vocal" ? "Upload vocals" : "Upload a dub"}
        </Button>
      )}
      {onUploadPack && (
        <Button actionDomain={mediaKind === "vocal" ? "vocal" : "dub"} className="latest-dubs-template__upload"
          leadingIcon={<Folder aria-hidden="true" />} onClick={onUploadPack}>
          Add pack
        </Button>
      )}
    </span>
  ) : null;
  const collectionHeader = (
    <>
      {compactHeader ? (
        <div className="vault-collection-heading">
          <div><VaultLabel>{owned ? "Your archive" : "Community archive"}</VaultLabel><h1>{crateName ?? feedName}</h1></div>
          {ownedCollection?.actions ?? uploadActions ?? <span className="vault-collection-heading__detail">Browse &middot; Play &middot; Collect</span>}
        </div>
      ) : showIntro ? (
        <section className={brandingImageSrc ? "page-intro latest-dubs-template__intro" : "page-intro"}>
          {brandingImageSrc && (
            <img
              alt={brandingImageAlt}
              className="latest-dubs-template__branding"
              src={brandingImageSrc}
            />
          )}
          <div className={brandingImageSrc ? "latest-dubs-template__intro-copy" : undefined}>
            <VaultLabel>Your community, in rotation</VaultLabel>
            <h1>{crateName ?? feedName}</h1>
            <p>
              {crateName
                ? "Dubs saved in this crate."
                : `Discover the freshest ${noun} from artists across the Drum & Bass and Jungle scene.`}
            </p>
          </div>
          <Badge dot variant="audio">
            {dubs.length} fresh {noun}
          </Badge>
          {uploadActions}
        </section>
      ) : (
        <div className="vault-collection-heading">
          <h1 className="latest-dubs-template__title">{crateName ?? feedName}</h1>
          {uploadActions}
        </div>
      )}

      {!compactHeader && showPriority && (
        <p className="latest-dubs-template__priority">A-List {noun} appear first. Sort order applies within each distribution.</p>
      )}
      {supportsPacks ? <div className="vault-browse-controls">{browseControls}</div> : browseControls}
    </>
  );

  return (
    <div className={`latest-dubs-template${supportsPacks ? " latest-dubs-template--vault" : ""}`}>
      {headerTarget ? createPortal(
        <div className={`latest-dubs-template collection-header${supportsPacks ? " latest-dubs-template--vault" : ""}`}>{collectionHeader}</div>,
        headerTarget,
      ) : collectionHeader}
      <div className="latest-dubs-template__results" ref={resultsRef} tabIndex={headerTarget ? undefined : 0}
        role="region" aria-label="Release results">
      {ownedCollection?.loading && <p role="status">Loading your packs...</p>}
      {ownedCollection?.error && <div role="alert">
        <p>Some packs may be missing because the full pack list could not be loaded: {ownedCollection.error}</p>
        <Button size="small" variant="secondary" onClick={ownedCollection.onRetry}>Retry loading packs</Button>
      </div>}
      <section aria-label={owned ? feedName : "Community uploads"} className={owned ? "feed-list vault-pack-grid" : "feed-list"}>
        {isSearching && (
          <div className="latest-dubs-template__loading" role="status">
            <span className="button__spinner" aria-hidden="true" />
            Searching releases…
          </div>
        )}
        {!isSearching && entries.slice(0, limit).map((entry) => entry.type === "pack" && onPlayPack && onOpenPack ? (
          <DubPackCard key={`pack-${entry.pack.id}`} pack={entry.pack} likedDubIds={likedDubIds}
            activePackId={activePackId} onActivateQueue={onActivateQueue} onPrevious={onPrevious} onNext={onNext}
            shuffle={shuffle} repeat={repeat} onShuffleChange={onShuffleChange} onRepeatChange={onRepeatChange}
            nowPlayingId={nowPlayingId} isPlaying={isPlaying} currentTimeSeconds={currentTimeSeconds}
            durationSeconds={durationSeconds} volume={volume} playbackError={playbackError}
            onPlay={onPlay} onPlayAll={onPlayPack} onOpenPack={onOpenPack}
            onDownloadPack={entry.pack.status === "published" ? onDownloadPack : undefined}
            onEditPack={onEditPack} onDeletePack={onDeletePack} currentUsername={currentUsername}
            onSharePack={entry.pack.status === "published" && (entry.pack.distribution !== "private" || entry.pack.ownerUsername === currentUsername) ? onSharePack : undefined}
            ownerDetails={owned && <DubPackStatistics pack={entry.pack} />}
            onDownload={onDownload} onOpenProfile={onOpenProfile} onSeek={onSeek} onSeekProgress={onSeekProgress}
            onVolumeChange={onVolumeChange} matchingDubIds={matchingCollectionPackDubIds(entry.pack, query,
              { ...filters, ...(aListOnly ? { distributions: ["alist" as const] } : {}), mediaKind })} />
        ) : entry.type === "dub" ? (() => {
          const card = <DubCard
            key={entry.dub.id}
            dub={entry.dub}
            crateId={crateId}
            onAddToCrate={onAddToCrate}
            onRemoveFromCrate={onRemoveFromCrate}
            hasLiked={likedDubIds.has(entry.dub.id)}
            isPlaying={isPlaying && nowPlayingId === entry.dub.id}
            isCurrentTrack={nowPlayingId === entry.dub.id}
            currentTimeSeconds={currentTimeSeconds}
            durationSeconds={durationSeconds}
            volume={volume}
            shuffle={shuffle}
            repeat={repeat}
            playbackError={nowPlayingId === entry.dub.id ? playbackError : undefined}
            onSeek={onSeek}
            onSeekProgress={onSeekProgress}
            onPrevious={onPrevious}
            onNext={onNext}
            onVolumeChange={onVolumeChange}
            onShuffleChange={onShuffleChange}
            onRepeatChange={onRepeatChange}
            onDownload={onDownload}
            onOpenProfile={onOpenProfile}
            onPlay={onPlaySingle ?? onPlay}
            onOpenDub={onOpenDub}
            manageable={Boolean(currentUsername && entry.dub.uploader === currentUsername)}
            onEdit={onEditDub}
            onDelete={onDeleteDub}
            onAddToPack={ownedCollection?.onAddToPack}
            onManageAccess={owned && entry.dub.distribution === "private" ? () => {
              const details = document.getElementById(`${statisticsId}-${entry.dub.id}`) as HTMLDetailsElement | null;
              if (!details) return;
              details.open = true;
              details.querySelector<HTMLElement>(".dub-statistics__access")?.focus();
            } : undefined}
            onShareWithFriend={currentUsername && canShareDub(entry.dub, currentUsername) ? onShareWithFriend : undefined}
          />;
          return ownedCollection ? <div key={entry.dub.id} className="my-dubs-template__track">
            {card}
            <details id={`${statisticsId}-${entry.dub.id}`} className={`my-dubs-template__statistics my-dubs-template__statistics--${entry.dub.distribution ?? "worldwide"}`}>
              <summary><span>Statistics for {entry.dub.title}</span><ChevronRight aria-hidden="true" /></summary>
              <DubStatistics dub={entry.dub} onRevokeGrant={ownedCollection.onRevokeGrant} onOpenProfile={onOpenProfile} />
            </details>
          </div> : card;
        })() : null)}
        {entries.length === 0 && !isSearching && !searchError && !ownedCollection?.loading && !ownedCollection?.error && (
          <div className="empty-state">
            <Search aria-hidden="true" />
            <strong>No {noun} found</strong>
            <span>Try another search or adjust the filters.</span>
          </div>
        )}
      </section>
      {!isSearching && entries.length > releaseBatchSize && (
        <div className="latest-dubs-template__more">
          <span role="status">Showing {Math.min(limit, entries.length)} of {entries.length} releases</span>
          {hasMore && <><ScrollTrigger ref={triggerRef} /><Button size="small" variant="tertiary" onClick={loadMore}>Load more releases</Button></>}
        </div>
      )}
      </div>
    </div>
  );
}
