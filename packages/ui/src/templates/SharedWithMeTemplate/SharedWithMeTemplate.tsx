import { LockKeyhole, Upload } from "@craft/icons";
import { useContext, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "../../atoms/Badge/Badge";
import { Button } from "../../atoms/Button/Button";
import { ScrollViewport } from "../../atoms/ScrollViewport/ScrollViewport";
import "../../atoms/ScrollViewport/ScrollViewport.css";
import { Pagination, usePagination } from "../../molecules/Pagination/Pagination";
import { DubSearch, createEmptyDubSearchFilters, getDubSearchFilterCount } from "../../organisms/DubSearch/DubSearch";
import type { Dub } from "../communityTypes";
import { formatLocalTimestamp } from "../../utils/formatters";
import { CollectionRow, QuickFilters, downloadable, recordOf, useCollectionDetails } from "../shared/CollectionTools";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import type { Buddy, Conversation, GroupConversation, DubPack, MediaKind } from "../../types/domain";
import { DubPackCard, type DubPackCardProps } from "../../organisms/DubPackCard/DubPackCard";
import { DubCardList, type DubCardListProps } from "../shared/DubCardList";
import { DubSearchToolbar } from "../shared/DubSearchToolbar";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import { allDistributions, dubFileType, hasInvalidDubSearchRange, matchesDubSearch } from "../shared/dubSearchFilters";
import { getMediaCollectionEntries, isPublicPack, matchesCollectionPack, matchingCollectionPackDubIds } from "../../utils/mediaCollection";
import { useMobileLayout } from "../../utils/useMobileLayout";
import "../CommunityPageTemplates.css";

export interface SharedWithMeTemplateProps extends Omit<DubCardListProps, "entries" | "label"> {
  played?: ReadonlySet<string>;
  conversations?: Conversation[];
  groups?: GroupConversation[];
  buddies?: Buddy[];
  onReply?: (id: string) => void;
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
  played, conversations = [], groups = [], buddies = [], onReply, dubs, mediaKind, packs = [], activePackId, onActivateQueue, onPlayPack, onOpenPack, onDownloadPack, onSharePack, onPlaySingle, onUploadStems, ownedBundles = [], onDeleteOwnedBundle, ...cardProps
}: SharedWithMeTemplateProps) {
  const isStems = mediaKind === "stems-presets";
  const mobile = useMobileLayout();
  const Panel = isStems && mobile ? ScrollViewport : "div";
  const distributions = isStems ? privateDistribution : allDistributions;
  const noun = mediaKind === "vocal" ? "vocal" : isStems ? "bundle" : "dub";
  const nounTitle = mediaKind === "vocal" ? "Vocals" : mediaKind === "stems-presets" ? "Stems/Presets" : "Dubs";
  const [query, setQuery] = useState("");
  const headerTarget = useContext(CollectionHeaderContext);
  const [filters, setFilters] = useState(() => ({ ...createEmptyDubSearchFilters(), distributions: [...distributions] }));
  const invalidRange = hasInvalidDubSearchRange(filters);
  const [quick, setQuick] = useState("All");
  const shares = useMemo(() => {
    const index = new Map<string, { name: string; id: string; text: string; time: string }>();
    const threads = [
      ...conversations.map(c => ({ id: c.buddyId, name: buddies.find(b => b.id === c.buddyId)?.displayName, messages: c.messages })),
      ...groups.filter(g => !g.archived).map(g => ({ id: "group:" + g.id, name: g.name, messages: g.messages })),
    ];
    for (const thread of threads) for (const msg of thread.messages) {
      if (msg.unsent || msg.sender !== "them" || (!msg.packId && !msg.dubId)) continue;
      const key = msg.packId ? "pack:" + msg.packId : "dub:" + msg.dubId;
      if ((index.get(key)?.time ?? "") > msg.sentAt) continue;
      const name = msg.author?.displayName || thread.name;
      if (name) index.set(key, { id: thread.id, name, text: msg.text, time: msg.sentAt });
    }
    return index;
  }, [conversations, groups, buddies]);
  const searchTerm = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return (key: string) => shares.get(key)?.name.toLocaleLowerCase().includes(needle) ? "" : query;
  }, [shares, query]);
  const filteredDubs = useMemo(() => {
    if (invalidRange) return [];
    return dubs.filter((dub) => matchesDubSearch(dub, searchTerm("dub:" + dub.id), filters));
  }, [dubs, filters, invalidRange, searchTerm]);
  const results = useMemo(() => {
    const received = onPlayPack && onOpenPack ? packs.filter((pack) => isPublicPack(pack) && (!mediaKind || pack.kind === mediaKind)) : [];
    return getMediaCollectionEntries(filteredDubs, received, {
      matchesDub: () => !invalidRange,
      matchesPack: (pack) => !invalidRange && matchesCollectionPack(pack, searchTerm("pack:" + pack.id), filters),
    });
  }, [packs, mediaKind, onPlayPack, onOpenPack, searchTerm, filters, invalidRange, filteredDubs]);
  const source = (entry: typeof results[number]) => shares.get(entry.type + ":" + recordOf(entry).id);
  const unplayed = results.filter(entry => entry.type === "dub" ? !played?.has(entry.dub.id)
    : entry.pack.items.length && !entry.pack.items.some(({ dub }) => played?.has(dub.id)));
  const downloads = results.filter(downloadable);
  const entries = quick === "Unplayed" ? unplayed : quick === "Downloadable" ? downloads : results;
  const pagination = usePagination(entries, `${quick}|${query}|${JSON.stringify(filters)}`);
  const download = useAsyncSubmission("Could not download pack.");
  const details = useCollectionDetails(pagination.items, onReply ? "Shared" : "", (entry, close) => {
    const share = source(entry);
    return <>
      {share && <>
        <strong>Shared by {share.name}</strong>
        <time dateTime={share.time}>{formatLocalTimestamp(share.time)}</time>
        {share.text && <blockquote>{share.text}</blockquote>}
        <Button variant="secondary" onClick={() => { close(); onReply?.(share.id); }}>{share.id.startsWith("group:") ? "Reply in group" : "Reply in Messenger"}</Button>
      </>}
      <strong>{downloadable(entry) ? "Downloads allowed" : "Listen only"}</strong>
      {downloadable(entry) && (entry.type === "dub"
        ? <Button variant="primary" onClick={() => cardProps.onDownload(entry.dub)}>Download track</Button>
        : onDownloadPack && <Button variant="primary" disabled={download.pending}
            onClick={() => void download.run(() => onDownloadPack(entry.pack))}>Download pack</Button>)}
      {download.error && <p role="alert">{download.error}</p>}
    </>;
  });
  const hasSharedMedia = Boolean(dubs.length || packs.length);
  const collectionHeader = (
    <>
      {isStems && <section className="page-intro stems-intro media-kind--stems-presets" aria-labelledby="stems-title">
        <div>
          <span className="eyebrow"><LockKeyhole aria-hidden="true" /> Private collaboration</span>
          <h1 id="stems-title">Stems/Presets shared with you</h1>
          <p>Save audio stems and preset ZIPs privately, or send one bundle to a friend or group in Messenger. Only you and the people you share with can access it.</p>
        </div>
        {onUploadStems && !mobile && <Button actionDomain="general" leadingIcon={<Upload />} onClick={onUploadStems}>Upload stems/presets</Button>}
      </section>}
      {!isStems && <section className="page-intro">
        <div><span className="eyebrow">YOUR SHARED {nounTitle.toUpperCase()}</span><h1>{mediaKind ? `${nounTitle} shared with you` : "Shared With Me"}</h1>
          <p>{nounTitle} and packs shared with you in Messenger.</p></div>
        <Badge>{entries.length} shared {entries.length === 1 ? "release" : "releases"}</Badge>
      </section>}
      <DubSearchToolbar query={query}
        actions={isStems && mobile && onUploadStems ? <Button actionDomain="general" aria-label="Upload stems/presets" leadingIcon={<Upload />} onClick={onUploadStems} /> : undefined}
        activeCount={getDubSearchFilterCount(filters, distributions) + (query.trim() ? 1 : 0)}
        error={invalidRange ? "Minimum values must be less than or equal to maximum values." : null}>
        {(onSearch) => <DubSearch searchPlaceholder="Search by title, artist, sender or tag" mediaKind={mediaKind} query={query} onQueryChange={setQuery} filters={filters} onFiltersChange={setFilters} onSearch={onSearch}
          defaultDistributions={distributions} showDistributionFilter={!isStems} distributionHint={`Filter the ${noun}s shared with you by distribution.`}
          fileTypes={[...new Set(([...dubs, ...packs.flatMap((pack) => pack.items.map(({ dub }) => dub))]).map(dubFileType).filter(Boolean))].sort()}
          resultLabel="releases" resultCount={entries.length} error={invalidRange ? "Minimum values must be less than or equal to maximum values." : null} />}
      </DubSearchToolbar>
    </>
  );
  return (
    <div className={`library-template${isStems ? " library-template--stems" : ""}`}>
      {headerTarget ? createPortal(<div className="library-template collection-header">{collectionHeader}</div>, headerTarget) : collectionHeader}
      <Panel>
      {played && <QuickFilters choices={[["All", results.length], ["Unplayed", unplayed.length], ["Downloadable", downloads.length]]}
        value={quick} change={setQuick} />}
      {quick === "Unplayed" && <small>Not played in this session</small>}
      {details.panel}
      {entries.length ? (
        <>
          <ul className="dub-card-list feed-list" aria-label={`${nounTitle} shared with me`} ref={pagination.listRef}>
            {pagination.items.map((entry) => {
              const card = <>
              {entry.type === "pack" && onPlayPack && onOpenPack ? <DubPackCard
                {...cardProps} pack={entry.pack} activePackId={activePackId} onActivateQueue={onActivateQueue}
                nowPlayingId={cardProps.nowPlayingId ?? null} isPlaying={cardProps.isPlaying ?? false}
                likedDubIds={cardProps.likedDubIds ?? new Set<string>()}
                matchingDubIds={matchingCollectionPackDubIds(entry.pack, searchTerm("pack:" + entry.pack.id), filters)}
                onPlayAll={onPlayPack} onOpenPack={onOpenPack} onDownloadPack={onDownloadPack}
                onSharePack={entry.pack.distribution !== "private" || entry.pack.ownerUsername === cardProps.currentUsername ? onSharePack : undefined}
              /> : entry.type === "dub" ? <DubCardList {...cardProps} onPlay={onPlaySingle ?? cardProps.onPlay} entries={[{ dub: entry.dub }]} label={entry.dub.title} /> : null}
              </>;
              const tracks = entry.type === "pack" ? entry.pack.items.map(item => item.dub) : [entry.dub];
              const current = tracks.find(track => cardProps.nowPlayingId === track.id);
              return <li key={entry.type + recordOf(entry).id}>{onReply ?
                <CollectionRow entry={entry} shared details={details} sender={source(entry)?.name} sharedAt={source(entry)?.time}
                  action={tracks.length > 0 && <Button size="small" variant="secondary" onClick={() => {
                    if (entry.type === "dub") (onPlaySingle ?? cardProps.onPlay)(entry.dub);
                    else if (onActivateQueue?.(tracks, entry.pack.id) !== false) {
                      if (current && activePackId === entry.pack.id) cardProps.onPlay(current);
                      else onPlayPack?.(tracks, entry.pack.id);
                    }
                  }}>{current && cardProps.isPlaying && (entry.type === "dub" || activePackId === entry.pack.id) ? "Pause" : "Play"}</Button>}>
                  {card}
                </CollectionRow> : card}</li>;
            })}
          </ul>
          <Pagination itemCount={entries.length} page={pagination.page} pageSize={pagination.pageSize} totalPages={pagination.totalPages} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} label={`Shared ${noun}s`} />
        </>
      ) : (
        <div className="empty-state"><LockKeyhole aria-hidden="true" /><strong>{hasSharedMedia ? `No shared ${noun}s match your filters` : `No ${noun}s shared with you`}</strong>
          <span>{hasSharedMedia ? "Try another search or adjust the filters." : isStems ? "Ask a collaborator to share a private pack with you. It will appear here while you have access." : `${nounTitle} and packs you receive will appear here while you have access.`}</span></div>
      )}
      </Panel>
    </div>
  );
}
