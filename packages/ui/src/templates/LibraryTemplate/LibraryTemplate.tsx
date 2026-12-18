import { Disc3 } from "@craft/icons";
import { useContext, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "../../atoms/Badge/Badge";
import { DubSearch, createEmptyDubSearchFilters, getDubSearchFilterCount } from "../../organisms/DubSearch/DubSearch";
import { DubCardList, type DubCardListProps } from "../shared/DubCardList";
import { DubSearchToolbar } from "../shared/DubSearchToolbar";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import { allDistributions, dubFileType, hasInvalidDubSearchRange, matchesDubSearch } from "../shared/dubSearchFilters";
import type { LibraryDownload } from "../communityTypes";
import type { Dub, DubPack, MediaKind } from "../../types/domain";
import { matchesOwnedFile } from "../../utils/collectionFilters";
import { Pagination, usePagination } from "../../molecules/Pagination/Pagination";
import { DubPackCard, type DubPackCardProps } from "../../organisms/DubPackCard/DubPackCard";
import { getMediaCollectionEntries, isPublicPack, matchesCollectionPack, matchingCollectionPackDubIds } from "../../utils/mediaCollection";
import "../CommunityPageTemplates.css";

export interface LibraryTemplateProps extends Omit<DubCardListProps, "entries" | "label" | "onEdit" | "onDelete"> {
  downloads: LibraryDownload[];
  tracks?: Dub[];
  packs?: DubPack[];
  activePackId?: DubPackCardProps["activePackId"];
  onActivateQueue?: DubPackCardProps["onActivateQueue"];
  onPlayPack?: DubPackCardProps["onPlayAll"];
  onOpenPack?: DubPackCardProps["onOpenPack"];
  onDownloadPack?: DubPackCardProps["onDownloadPack"];
  onSharePack?: DubPackCardProps["onSharePack"];
  vaultKind?: MediaKind;
  onEditDub?: DubCardListProps["onEdit"];
  onDeleteDub?: DubCardListProps["onDelete"];
}

export function LibraryTemplate({ downloads, tracks, packs = [], activePackId, onActivateQueue, onPlayPack,
  onOpenPack, onDownloadPack, onSharePack, vaultKind, onEditDub, onDeleteDub, ...cardProps }: LibraryTemplateProps) {
  const fullLibrary = tracks !== undefined;
  const templateClassName = `library-template${vaultKind ? " library-template--vault" : ""}`;
  const [query, setQuery] = useState("");
  const headerTarget = useContext(CollectionHeaderContext);
  const [filters, setFilters] = useState(() => ({ ...createEmptyDubSearchFilters(), distributions: [...allDistributions] }));
  const collection = useMemo(() => {
    const latest = new Map<string, LibraryDownload>();
    for (const download of downloads) {
      const previous = latest.get(download.dub.id);
      if (!previous || Date.parse(download.downloadedAt) > Date.parse(previous.downloadedAt)) {
        latest.set(download.dub.id, download);
      }
    }
    return [...latest.values()].sort((a, b) => Date.parse(b.downloadedAt) - Date.parse(a.downloadedAt));
  }, [downloads]);
  const invalidRange = hasInvalidDubSearchRange(filters);
  const savedIds = useMemo(() => new Set([...collection.map(({ dub }) => dub.id), ...(cardProps.likedDubIds ?? [])]),
    [collection, cardProps.likedDubIds]);
  const filteredDownloads = useMemo(() => {
    if (invalidRange) return [];
    if (!fullLibrary) return collection.filter(({ dub }) => matchesDubSearch(dub, query, filters));
    const dates = new Map(collection.map(({ dub, downloadedAt }) => [dub.id, downloadedAt]));
    return [...new Map(tracks.map((dub) => [dub.id, dub])).values()]
      .filter((dub) => matchesOwnedFile(dub, query, filters))
      .map((dub) => ({ dub, downloadedAt: vaultKind ? dates.get(dub.id) : undefined }));
  }, [collection, filters, invalidRange, query, tracks, fullLibrary, vaultKind]);
  const entries = useMemo(() => {
    const eligible = onPlayPack && onOpenPack ? packs.filter((pack) => isPublicPack(pack)
      && (!vaultKind || pack.kind === vaultKind)
      && (!(vaultKind || !fullLibrary) || pack.items.some(({ dub }) => savedIds.has(dub.id)))) : [];
    return getMediaCollectionEntries(filteredDownloads.map(({ dub }) => dub), eligible, {
      matchesDub: () => !invalidRange,
      matchesPack: (pack) => !invalidRange && matchesCollectionPack(pack, query, filters),
    });
  }, [packs, onPlayPack, onOpenPack, vaultKind, fullLibrary, savedIds, filteredDownloads, invalidRange, query, filters]);
  const pagination = usePagination(entries, `${query}|${JSON.stringify(filters)}`);
  const downloadDates = new Map(collection.map(({ dub, downloadedAt }) => [dub.id, downloadedAt]));
  const collectionHeader = (
    <>
      <section className="page-intro">
        <div><span className="eyebrow">YOUR COLLECTION</span><h1>{vaultKind ? `My ${vaultKind === "dub" ? "Dub" : vaultKind === "stems-presets" ? "Stems/Presets" : "Vocal"} Vault` : fullLibrary ? "Full Library" : "My Library"}</h1>
          <p>{vaultKind ? "Your downloaded and liked music, grouped into packs and standalone singles." : fullLibrary ? "Accessible singles and packs, including your uploads and music shared with you." : "Your downloaded music, grouped into packs and standalone singles."}</p></div>
        <Badge>{entries.length} {entries.length === 1 ? "release" : "releases"}</Badge>
      </section>
      <DubSearchToolbar query={query}
        activeCount={getDubSearchFilterCount(filters, allDistributions) + (query.trim() ? 1 : 0)}
        error={invalidRange ? "Minimum values must be less than or equal to maximum values." : null}>
        {(onSearch) => <DubSearch mediaKind={vaultKind ?? (fullLibrary ? "all" : undefined)} showMediaKindFilter={fullLibrary && !vaultKind} query={query} onQueryChange={setQuery} filters={filters} onFiltersChange={setFilters} onSearch={onSearch}
          defaultDistributions={allDistributions} distributionHint={fullLibrary ? "Only music your account can access is included. Filtering never grants access." : "Filter your downloaded files by distribution."}
          fileTypes={[...new Set((tracks ?? collection.map(({ dub }) => dub)).map(dubFileType).filter(Boolean))].sort()}
          resultLabel="releases" resultCount={entries.length} error={invalidRange ? "Minimum values must be less than or equal to maximum values." : null} />}
      </DubSearchToolbar>
    </>
  );
  return (
    <div className={templateClassName}>
      {headerTarget ? createPortal(<div className={`${templateClassName} collection-header`}>{collectionHeader}</div>, headerTarget) : collectionHeader}
      {entries.length ? (
        <>
          <ul className="dub-card-list feed-list" aria-label="Library releases" ref={pagination.listRef}>
            {pagination.items.map((entry) => <li key={`${entry.type}-${entry.type === "pack" ? entry.pack.id : entry.dub.id}`}>
              {entry.type === "pack" && onPlayPack && onOpenPack ? <DubPackCard {...cardProps}
                pack={entry.pack} activePackId={activePackId} onActivateQueue={onActivateQueue}
                nowPlayingId={cardProps.nowPlayingId ?? null} isPlaying={cardProps.isPlaying ?? false}
                likedDubIds={cardProps.likedDubIds ?? new Set<string>()}
                savedDubIds={vaultKind || !fullLibrary ? savedIds : undefined}
                matchingDubIds={matchingCollectionPackDubIds(entry.pack, query, filters)}
                onPlayAll={onPlayPack} onOpenPack={onOpenPack} onDownloadPack={onDownloadPack}
                onSharePack={entry.pack.distribution !== "private" || entry.pack.ownerUsername === cardProps.currentUsername ? onSharePack : undefined}
              /> : entry.type === "dub" ? <DubCardList {...cardProps}
                entries={[{ dub: entry.dub, downloadedAt: downloadDates.get(entry.dub.id) }]}
                label={entry.dub.title} onEdit={onEditDub} onDelete={onDeleteDub} /> : null}
            </li>)}
          </ul>
          <Pagination itemCount={entries.length} page={pagination.page} pageSize={pagination.pageSize} totalPages={pagination.totalPages}
            onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} label="Library releases" />
        </>
      ) : (
        <div className="empty-state"><Disc3 aria-hidden="true" /><strong>{vaultKind ? tracks?.length ? "No saved tracks match your filters" : "Your vault is empty" : fullLibrary ? tracks.length ? "No tracks match your filters" : "No tracks available yet" : downloads.length ? "No downloaded files match your filters" : "Your library is empty"}</strong>
          <span>{vaultKind ? "Download or like music to save it to this vault. Clear search and filters to see all your saved tracks." : fullLibrary ? "Explore the vaults, upload music or receive a shared track. Clear search and filters to see every accessible track." : downloads.length ? "Try another search or adjust the filters." : "Download and like a dub, stem or vocal from the feed or a conversation to save it here. Repeat downloads keep one copy in your library."}</span></div>
      )}
    </div>
  );
}
