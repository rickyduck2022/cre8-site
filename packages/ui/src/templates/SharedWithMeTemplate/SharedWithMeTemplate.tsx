import { LockKeyhole, Upload } from "@craft/icons";
import { useContext, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "../../atoms/Badge/Badge";
import { Button } from "../../atoms/Button/Button";
import { Pagination, usePagination } from "../../molecules/Pagination/Pagination";
import { CollectionTabs } from "../../molecules/CollectionTabs/CollectionTabs";
import { DubSearch, createEmptyDubSearchFilters } from "../../organisms/DubSearch/DubSearch";
import type { Dub } from "../communityTypes";
import type { DubPack, MediaKind } from "../../types/domain";
import { DubPackCard, type DubPackCardProps } from "../../organisms/DubPackCard/DubPackCard";
import { DubCardList, type DubCardListProps } from "../shared/DubCardList";
import { DubSearchToolbar } from "../shared/DubSearchToolbar";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import { allDistributions, dubFileType, hasInvalidDubSearchRange, matchesDubSearch } from "../shared/dubSearchFilters";
import { getMediaCollectionEntries, matchesCollectionPack, matchingCollectionPackDubIds } from "../../utils/mediaCollection";
import "../CommunityPageTemplates.css";

export interface SharedWithMeTemplateProps extends Omit<DubCardListProps, "entries" | "label"> {
  dubs: Dub[];
  mediaKind?: MediaKind;
  packs?: DubPack[];
  activePackId?: DubPackCardProps["activePackId"];
  onActivateQueue?: DubPackCardProps["onActivateQueue"];
  onPlayPack?: DubPackCardProps["onPlayAll"];
  onOpenPack?: DubPackCardProps["onOpenPack"];
  onDownloadPack?: DubPackCardProps["onDownloadPack"];
  onSharePack?: DubPackCardProps["onSharePack"];
  onPlaySingle?: (dub: Dub) => void;
  onUploadStems?: () => void;
  ownedBundles?: DubPack[];
  onDeleteOwnedBundle?: DubPackCardProps["onDeletePack"];
}

const privateDistribution: typeof allDistributions = ["private"];

export function SharedWithMeTemplate({
  dubs, mediaKind, packs = [], activePackId, onActivateQueue, onPlayPack, onOpenPack, onDownloadPack, onSharePack, onPlaySingle, onUploadStems, ownedBundles = [], onDeleteOwnedBundle, ...cardProps
}: SharedWithMeTemplateProps) {
  const isStems = mediaKind === "stems-presets";
  const distributions = isStems ? privateDistribution : allDistributions;
  const noun = mediaKind === "vocal" ? "vocal" : isStems ? "bundle" : "dub";
  const nounTitle = mediaKind === "vocal" ? "Vocals" : mediaKind === "stems-presets" ? "Stems/Presets" : "Dubs";
  const [query, setQuery] = useState("");
  const tabId = useId();
  const [tab, setTab] = useState("shared");
  const tabs = [{ id: `${tabId}-shared`, panelId: `${tabId}-shared-panel`, label: "Shared With You", kind: "stems-presets" },
    { id: `${tabId}-owned`, panelId: `${tabId}-owned-panel`, label: "Your Bundles", kind: "stems-presets" }];
  const headerTarget = useContext(CollectionHeaderContext);
  const [filters, setFilters] = useState(() => ({ ...createEmptyDubSearchFilters(), distributions: [...distributions] }));
  const invalidRange = hasInvalidDubSearchRange(filters);
  const filteredDubs = useMemo(() => {
    if (invalidRange) return [];
    return dubs.filter((dub) => matchesDubSearch(dub, query, filters));
  }, [dubs, filters, invalidRange, query]);
  const entries = useMemo(() => {
    const received = onPlayPack && onOpenPack ? packs.filter((pack) => pack.status === "published" && (!mediaKind || pack.kind === mediaKind)) : [];
    return getMediaCollectionEntries(filteredDubs, received, {
      matchesDub: () => !invalidRange,
      matchesPack: (pack) => !invalidRange && matchesCollectionPack(pack, query, filters),
    });
  }, [packs, mediaKind, onPlayPack, onOpenPack, query, filters, invalidRange, filteredDubs]);
  const pagination = usePagination(entries, `${query}|${JSON.stringify(filters)}`);
  const hasSharedMedia = Boolean(dubs.length || packs.length);
  const collectionHeader = (
    <>
      {isStems && <section className="page-intro stems-intro media-kind--stems-presets" aria-labelledby="stems-title">
        <div>
          <span className="eyebrow"><LockKeyhole aria-hidden="true" /> Private collaboration</span>
          <h1 id="stems-title">Stems/Presets</h1>
          <p>Save audio stems and preset ZIPs privately, or send one bundle to a friend or group in Messenger. Only you and the people you share with can access it.</p>
        </div>
        {onUploadStems && <Button leadingIcon={<Upload />} onClick={onUploadStems}>Upload Stems/Presets</Button>}
      </section>}
      {isStems && <CollectionTabs tabs={tabs} selectedId={`${tabId}-${tab}`} label="Stems/Presets collections"
        onSelect={(id) => setTab(id === tabs[1].id ? "owned" : "shared")} />}
      {!isStems && <section className="page-intro">
        <div><span className="eyebrow">YOUR SHARED {nounTitle.toUpperCase()}</span><h1>{mediaKind ? `${nounTitle} shared with you` : "Shared With Me"}</h1>
          <p>{nounTitle} and packs shared with you in Messenger.</p></div>
        <Badge>{entries.length} shared {entries.length === 1 ? "release" : "releases"}</Badge>
      </section>}
      {(!isStems || tab === "shared") && <DubSearchToolbar query={query}>
        {(onSearch) => <DubSearch mediaKind={mediaKind} query={query} onQueryChange={setQuery} filters={filters} onFiltersChange={setFilters} onSearch={onSearch}
          defaultDistributions={distributions} showDistributionFilter={!isStems} distributionHint={`Filter the ${noun}s shared with you by distribution.`}
          fileTypes={[...new Set([...dubs, ...packs.flatMap((pack) => pack.items.map(({ dub }) => dub))].map(dubFileType).filter(Boolean))].sort()}
          resultLabel="releases" resultCount={entries.length} error={invalidRange ? "Minimum values must be less than or equal to maximum values." : null} />}
      </DubSearchToolbar>}
    </>
  );
  return (
    <div className="library-template">
      {headerTarget ? createPortal(<div className="library-template collection-header">{collectionHeader}</div>, headerTarget) : collectionHeader}
      <div role={isStems ? "tabpanel" : undefined} id={isStems ? tabs[0].panelId : undefined}
        aria-labelledby={isStems ? tabs[0].id : undefined} tabIndex={isStems ? 0 : undefined} hidden={isStems && tab !== "shared"}>
      {entries.length ? (
        <>
          <ul className="dub-card-list feed-list" aria-label={`${nounTitle} shared with me`} ref={pagination.listRef}>
            {pagination.items.map((entry) => <li key={`${entry.type}-${entry.type === "pack" ? entry.pack.id : entry.dub.id}`}>
              {entry.type === "pack" && onPlayPack && onOpenPack ? <DubPackCard
                {...cardProps} pack={entry.pack} activePackId={activePackId} onActivateQueue={onActivateQueue}
                nowPlayingId={cardProps.nowPlayingId ?? null} isPlaying={cardProps.isPlaying ?? false}
                likedDubIds={cardProps.likedDubIds ?? new Set<string>()}
                matchingDubIds={matchingCollectionPackDubIds(entry.pack, query, filters)}
                onPlayAll={onPlayPack} onOpenPack={onOpenPack} onDownloadPack={onDownloadPack}
                onSharePack={entry.pack.distribution !== "private" || entry.pack.ownerUsername === cardProps.currentUsername ? onSharePack : undefined}
              /> : entry.type === "dub" ? <DubCardList {...cardProps} onPlay={onPlaySingle ?? cardProps.onPlay} entries={[{ dub: entry.dub }]} label={entry.dub.title} /> : null}
            </li>)}
          </ul>
          <Pagination itemCount={entries.length} page={pagination.page} pageSize={pagination.pageSize} totalPages={pagination.totalPages} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} label={`Shared ${noun}s`} />
        </>
      ) : (
        <div className="empty-state"><LockKeyhole aria-hidden="true" /><strong>{hasSharedMedia ? `No shared ${noun}s match your filters` : `No ${noun}s shared with you`}</strong>
          <span>{hasSharedMedia ? "Try another search or adjust the filters." : isStems ? "Ask a collaborator to share a private pack with you. It will appear here while you have access." : `${nounTitle} and packs you receive will appear here while you have access.`}</span></div>
      )}
      </div>
      {isStems && <section role="tabpanel" id={tabs[1].panelId} aria-labelledby={tabs[1].id}
        tabIndex={0} hidden={tab !== "owned"}>
        {ownedBundles.length > 0 && onPlayPack && onOpenPack ? <ul className="dub-card-list" aria-label="Your private bundles">
          {ownedBundles.map((pack) => <li key={pack.id}><DubPackCard {...cardProps} pack={pack}
            activePackId={activePackId} onActivateQueue={onActivateQueue} nowPlayingId={cardProps.nowPlayingId ?? null}
            isPlaying={cardProps.isPlaying ?? false} likedDubIds={cardProps.likedDubIds ?? new Set<string>()}
            onPlayAll={onPlayPack} onOpenPack={onOpenPack} onSharePack={onSharePack}
            onDownloadPack={onDownloadPack} onDeletePack={onDeleteOwnedBundle} /></li>)}
        </ul> : <div className="empty-state"><LockKeyhole aria-hidden="true" /><strong>No bundles yet</strong>
          <span>Bundles you save or send will appear here.</span></div>}
      </section>}
    </div>
  );
}
