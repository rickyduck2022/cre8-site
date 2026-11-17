import { Disc3 } from "@craft/icons";
import { useContext, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "../../atoms/Badge/Badge";
import { DubSearch, createEmptyDubSearchFilters } from "../../organisms/DubSearch/DubSearch";
import { DubCardList, type DubCardListProps } from "../shared/DubCardList";
import { DubSearchToolbar } from "../shared/DubSearchToolbar";
import { CollectionHeaderContext } from "../shared/CollectionHeaderContext";
import { allDistributions, dubFileType, hasInvalidDubSearchRange, matchesDubSearch } from "../shared/dubSearchFilters";
import type { LibraryDownload } from "../communityTypes";
import type { Dub, MediaKind } from "../../types/domain";
import { matchesOwnedFile } from "../../utils/collectionFilters";
import "../CommunityPageTemplates.css";

export interface LibraryTemplateProps extends Omit<DubCardListProps, "entries" | "label" | "onEdit" | "onDelete"> {
  downloads: LibraryDownload[];
  tracks?: Dub[];
  vaultKind?: MediaKind;
  onEditDub?: DubCardListProps["onEdit"];
  onDeleteDub?: DubCardListProps["onDelete"];
}

export function LibraryTemplate({ downloads, tracks, vaultKind, onEditDub, onDeleteDub, ...cardProps }: LibraryTemplateProps) {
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
  const count = fullLibrary ? new Set(tracks.map((dub) => dub.id)).size : collection.length;
  const filteredDownloads = useMemo(() => {
    if (invalidRange) return [];
    if (!fullLibrary) return collection.filter(({ dub }) => matchesDubSearch(dub, query, filters));
    const dates = new Map(collection.map(({ dub, downloadedAt }) => [dub.id, downloadedAt]));
    return [...new Map(tracks.map((dub) => [dub.id, dub])).values()]
      .filter((dub) => matchesOwnedFile(dub, query, filters))
      .map((dub) => ({ dub, downloadedAt: vaultKind ? dates.get(dub.id) : undefined }));
  }, [collection, filters, invalidRange, query, tracks, fullLibrary, vaultKind]);
  const collectionHeader = (
    <>
      <section className="page-intro">
        <div><span className="eyebrow">YOUR COLLECTION</span><h1>{vaultKind ? `My ${vaultKind === "dub" ? "Dub" : vaultKind === "sample" ? "Sample" : "Vocal"} Vault` : fullLibrary ? "Full Library" : "My Library"}</h1>
          <p>{vaultKind ? `Your downloaded and liked ${vaultKind === "vocal" ? "vocals" : `${vaultKind}s`}.` : fullLibrary ? "Every track you can access: Dubs, Samples and Vocals, including your uploads and music shared with you." : "Your downloaded dubs, samples and vocals, ready to listen to again."}</p></div>
        <Badge>{count} {count === 1 ? "file" : "files"}</Badge>
      </section>
      <DubSearchToolbar query={query}>
        {(onSearch) => <DubSearch mediaKind={vaultKind ?? (fullLibrary ? "all" : undefined)} showMediaKindFilter={fullLibrary && !vaultKind} query={query} onQueryChange={setQuery} filters={filters} onFiltersChange={setFilters} onSearch={onSearch}
          defaultDistributions={allDistributions} distributionHint={fullLibrary ? "Only music your account can access is included. Filtering never grants access." : "Filter your downloaded files by distribution."}
          fileTypes={[...new Set((tracks ?? collection.map(({ dub }) => dub)).map(dubFileType).filter(Boolean))].sort()}
          resultCount={filteredDownloads.length} error={invalidRange ? "Minimum values must be less than or equal to maximum values." : null} />}
      </DubSearchToolbar>
    </>
  );
  return (
    <div className={templateClassName}>
      {headerTarget ? createPortal(<div className={`${templateClassName} collection-header`}>{collectionHeader}</div>, headerTarget) : collectionHeader}
      {filteredDownloads.length ? (
        <DubCardList {...cardProps} entries={filteredDownloads} label={vaultKind ? "Downloaded and liked tracks" : fullLibrary ? "All accessible tracks" : "Downloaded files"} onEdit={onEditDub} onDelete={onDeleteDub} />
      ) : (
        <div className="empty-state"><Disc3 aria-hidden="true" /><strong>{vaultKind ? tracks?.length ? "No saved tracks match your filters" : "Your vault is empty" : fullLibrary ? tracks.length ? "No tracks match your filters" : "No tracks available yet" : downloads.length ? "No downloaded files match your filters" : "Your library is empty"}</strong>
          <span>{vaultKind ? "Download or like music to save it to this vault. Clear search and filters to see all your saved tracks." : fullLibrary ? "Explore the vaults, upload music or receive a shared track. Clear search and filters to see every accessible track." : downloads.length ? "Try another search or adjust the filters." : "Download and like a dub, sample or vocal from the feed or a conversation to save it here. Repeat downloads keep one copy in your library."}</span></div>
      )}
    </div>
  );
}
