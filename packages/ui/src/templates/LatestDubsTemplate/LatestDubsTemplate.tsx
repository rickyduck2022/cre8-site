import { useContext, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search } from "@craft/icons";
import { Badge } from "../../atoms/Badge/Badge";
import { VaultLabel } from "../../atoms/VaultLabel/VaultLabel";
import "../../foundations/VaultTheme.css";
import { FilterTab } from "../../atoms/FilterTab/FilterTab";
import { Pagination, usePagination } from "../../molecules/Pagination/Pagination";
import type { Dub } from "../communityTypes";
import type { MediaKind } from "../../types/domain";
import { matchesOwnedFile } from "../../utils/collectionFilters";
import { getMediaCollectionEntries, matchesCollectionPack, matchingCollectionPackDubIds } from "../../utils/mediaCollection";
import { formatLocalTimestamp, formatRelativeTime } from "../templateFormatters";
import { TrackArtwork } from "../shared/TrackArtwork";
import { DubCard } from "../../organisms/DubCard/DubCard";
import { DubPackCard, type DubPack } from "../../organisms/DubPackCard/DubPackCard";
import { canShareDub } from "../../organisms/ShareDubDialog/ShareDubDialog";
import { DubSearch, createEmptyDubSearchFilters, getDubSearchFilterCount, type DubSearchFilters } from "../../organisms/DubSearch/DubSearch";
import { DubSearchToolbar } from "../shared/DubSearchToolbar";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import "../CommunityPageTemplates.css";
import "./LatestDubsTemplate.css";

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
  onAddToCrate?: (dubId: string) => void;
  onRemoveFromCrate?: (crateId: string, dubId: string) => void;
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
  onAddToCrate,
  onRemoveFromCrate,
}: LatestDubsTemplateProps) {
  const [order, setOrder] = useState<FeedOrder>("newest");
  const supportsPacks = Boolean(!crateId && onPlayPack && onOpenPack);
  const headerTarget = useContext(CollectionHeaderContext);
  const sortExplanationId = useId();
  const showPriority = prioritizeAList && dubs.some((dub) => dub.distribution === "alist");
  const noun = mediaKind === "vocal" ? "vocals" : mediaKind === "sample" ? "samples" : "dubs";

  const visibleDubs = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const matchingPackDubIds = new Set(!crateId && onPlayPack && onOpenPack && needle ? packs
      .filter((pack) => pack.status === "published" && `${pack.title} ${pack.description} ${pack.kind === "vocal" ? "Vocal Pack" : pack.kind === "sample" ? "Sample Pack" : "Dub Pack"}`.toLocaleLowerCase().includes(needle))
      .flatMap((pack) => pack.items.map(({ dub }) => dub.id)) : []);
    return [...dubs]
      .filter((dub) => !aListOnly || dub.distribution === "alist")
      .filter(
        (dub) =>
          queryAlreadyFiltered || !needle || matchingPackDubIds.has(dub.id) ||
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
  }, [dubs, order, query, prioritizeAList, aListOnly, queryAlreadyFiltered, packs, crateId, onPlayPack, onOpenPack]);
  const entries = useMemo(() => {
    const collectionFilters = { ...filters, ...(aListOnly ? { distributions: ["alist" as const] } : {}), mediaKind };
    const eligible = supportsPacks ? packs.filter((pack) => pack.status === "published"
      && (!mediaKind || pack.kind === mediaKind) && (!aListOnly || pack.distribution === "alist")) : [];
    return getMediaCollectionEntries(visibleDubs, eligible, {
      order, prioritizeAList,
      matchesDub: (dub) => matchesOwnedFile(dub, "", collectionFilters),
      matchesPack: (pack) => matchesCollectionPack(pack, query, collectionFilters),
    });
  }, [visibleDubs, packs, supportsPacks, mediaKind, aListOnly, filters, query, order, prioritizeAList]);
  const pagination = usePagination(entries, `${query}|${order}|${crateId ?? ""}|${JSON.stringify(filters)}`);

  const browseControls = (
    <>
      <DubSearchToolbar query={query} compactVault={supportsPacks}
        activeCount={getDubSearchFilterCount(filters) + (query.trim() ? 1 : 0)} error={searchError}>
        {(onSearch) => (
          <>
            {compactHeader && showPriority && (
              <span className="sr-only" id={sortExplanationId}>A-List {noun} appear first. Sort order applies within each distribution.</span>
            )}
            <div className="feed-toolbar">
              <div className="feed-toolbar__filters" role="tablist" aria-label={`Sort ${noun}`} aria-describedby={compactHeader && showPriority ? sortExplanationId : undefined}>
                <FilterTab active={order === "newest"} onClick={() => setOrder("newest")}>
                  Newest
                </FilterTab>
                <FilterTab active={order === "liked"} onClick={() => setOrder("liked")}>
                  Most liked
                </FilterTab>
              </div>
              <label className="sort-select">
                <span className="sr-only">Sort uploads</span>
                <select
                  aria-label="Sort uploads"
                  onChange={(event) => setOrder(event.target.value as FeedOrder)}
                  value={order}
                >
                  <option value="newest">Newest first</option>
                  <option value="liked">Most liked</option>
                </select>
                <ChevronDown aria-hidden="true" />
              </label>
            </div>
            <DubSearch mediaKind={mediaKind} resultLabel="releases" query={query} onQueryChange={(value) => onQueryChange?.(value)} filters={filters} quickTags={quickTags} onFiltersChange={(value) => onFiltersChange?.(value)} onSearch={onSearch} fileTypes={fileTypes} resultCount={entries.length} isSearching={isSearching} error={searchError} showDistributionFilter={showDistributionFilter} />
          </>
        )}
      </DubSearchToolbar>
    </>
  );
  const collectionHeader = (
    <>
      {compactHeader ? (
        <div className="vault-collection-heading">
          <div><VaultLabel>Community archive</VaultLabel><h1>{crateName ?? feedName}</h1></div>
          <span className="vault-collection-heading__detail">Browse &middot; Play &middot; Collect</span>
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
        </section>
      ) : (
        <h1 className="latest-dubs-template__title">{crateName ?? feedName}</h1>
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
      <div className="latest-dubs-template__results" ref={pagination.listRef}>
      <section aria-label="Community uploads" className="feed-list">
        {isSearching && (
          <div className="latest-dubs-template__loading" role="status">
            <span className="button__spinner" aria-hidden="true" />
            Searching releases…
          </div>
        )}
        {!isSearching && pagination.items.map((entry) => entry.type === "pack" && onPlayPack && onOpenPack ? (
          <DubPackCard key={`pack-${entry.pack.id}`} pack={entry.pack} likedDubIds={likedDubIds}
            activePackId={activePackId} onActivateQueue={onActivateQueue} onPrevious={onPrevious} onNext={onNext}
            shuffle={shuffle} repeat={repeat} onShuffleChange={onShuffleChange} onRepeatChange={onRepeatChange}
            nowPlayingId={nowPlayingId} isPlaying={isPlaying} currentTimeSeconds={currentTimeSeconds}
            durationSeconds={durationSeconds} volume={volume} playbackError={playbackError}
            onPlay={onPlay} onPlayAll={onPlayPack} onOpenPack={onOpenPack} onDownloadPack={onDownloadPack}
            onEditPack={onEditPack} onDeletePack={onDeletePack} currentUsername={currentUsername}
            onSharePack={entry.pack.distribution !== "private" || entry.pack.ownerUsername === currentUsername ? onSharePack : undefined}
            onDownload={onDownload} onOpenProfile={onOpenProfile} onSeek={onSeek} onSeekProgress={onSeekProgress}
            onVolumeChange={onVolumeChange} matchingDubIds={matchingCollectionPackDubIds(entry.pack, query,
              { ...filters, ...(aListOnly ? { distributions: ["alist" as const] } : {}), mediaKind })} />
        ) : entry.type === "dub" ? (
          <DubCard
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
            key={entry.dub.id}
            onDownload={onDownload}
            onOpenProfile={onOpenProfile}
            onPlay={onPlaySingle ?? onPlay}
            onOpenDub={onOpenDub}
            manageable={Boolean(currentUsername && entry.dub.uploader === currentUsername)}
            onEdit={onEditDub}
            onDelete={onDeleteDub}
            onShareWithFriend={currentUsername && canShareDub(entry.dub, currentUsername) ? onShareWithFriend : undefined}
          />
        ) : null)}
        {entries.length === 0 && !isSearching && !searchError && (
          <div className="empty-state">
            <Search aria-hidden="true" />
            <strong>No {noun} found</strong>
            <span>Try another search or adjust the filters.</span>
          </div>
        )}
      </section>
      {!isSearching && <Pagination
        itemCount={entries.length}
        label={entries.some((entry) => entry.type === "pack") ? "Releases" : mediaKind === "vocal" ? "Vocals" : mediaKind === "sample" ? "Samples" : "Dubs"}
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
        page={pagination.page}
        pageSize={pagination.pageSize}
        totalPages={pagination.totalPages}
      />}
      </div>
    </div>
  );
}
