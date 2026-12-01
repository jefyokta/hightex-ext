import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LIBRARY_KEY, libraryRequest, type LibraryReference } from "./library";
import { draftBibtex, readReferences, referenceIdentity, type ReferenceDraft } from "../translator/citation-model";
import { download, nameText, reason } from "./browser-actions";

export function useLibraryCatalog(setError: (value: string) => void, setNotice: (value: string) => void) {
    const revision = useRef(0);
    const latestRecords = useRef<LibraryReference[]>([]);
    const [records, setRecords] = useState<LibraryReference[]>([]);
    const [query, setQuery] = useState("");
    const [collection, setCollection] = useState("");
    const [type, setType] = useState("");
    const [favorite, setFavorite] = useState(false);
    const [sort, setSort] = useState("recent");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [confirmDelete, setConfirmDelete] = useState(false);
    const reloadLibrary = useCallback(async () => {
        const current = ++revision.current;
        const next = await libraryRequest<LibraryReference[]>("list");
        if (revision.current === current) { latestRecords.current = next; setRecords(next); }
    }, []);

    const findReference = useCallback((draft: ReferenceDraft) => {
        const identity = referenceIdentity(draft);
        return latestRecords.current.find(record => {
            try { return referenceIdentity(readReferences(record.bibtex)[0]) === identity; }
            catch { return false; }
        });
    }, []);
    useEffect(() => {
        const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
            if (area === "local" && changes[LIBRARY_KEY]) void reloadLibrary().catch(cause => setError(reason(cause)));
        };
        chrome.storage.onChanged.addListener(listener);
        return () => chrome.storage.onChanged.removeListener(listener);
    }, [reloadLibrary, setError]);
    const parsedRecords = useMemo(() => records.map(record => { try {
        return { record, draft: readReferences(record.bibtex)[0] };
    }
    catch {
        return null;
    } }).filter((value): value is {
        record: LibraryReference;
        draft: ReferenceDraft;
    } => value !== null), [records]);
    const collections = useMemo(() => [...new Set(records.map(record => record.collection).filter(Boolean))].sort(), [records]);
    const filtered = useMemo(() => parsedRecords.filter(({ record, draft }) => (!favorite || record.starred) && (!collection || record.collection === collection) && (!type || draft.type === type)
        && query.toLocaleLowerCase().trim().split(/\s+/).every(term => [draft.title, nameText(draft.authors), draft.year, draft.doi, draft.publication, record.collection, ...record.tags].join(" ").toLocaleLowerCase().includes(term)))
        .sort((a, b) => sort === "title" ? a.draft.title.localeCompare(b.draft.title) : sort === "year" ? Number(b.draft.year) - Number(a.draft.year) : b.record.updatedAt - a.record.updatedAt), [parsedRecords, favorite, collection, type, query, sort]);
    const exportLibrary = () => {
        const items = selected.size ? parsedRecords.filter(({ record }) => selected.has(record.id)) : filtered;
        if (!items.length) {
            setError("Belum ada referensi untuk diekspor.");
            return;
        }
        const entries = items.map(({ draft }, index) => draftBibtex({ ...draft, key: `${draft.key}_${index + 1}` }));
        download(entries.join("\n"), "hightex-references.bib");
        setNotice(`${entries.length} referensi diekspor sebagai BibTeX.`);
    };

    return { findReference, records, query, collection, type, favorite, sort, selected, confirmDelete, setRecords, setQuery, setCollection, setType, setFavorite, setSort, setSelected, setConfirmDelete, reloadLibrary, parsedRecords, collections, filtered, exportLibrary };
}
