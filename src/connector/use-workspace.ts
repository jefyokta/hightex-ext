import { useScholarResults } from "./use-scholar-results";
import { useLibraryCatalog } from "./use-library-catalog";
import { TaskManager, type CaptureTask } from "./task-manager";
import { captureActiveSource } from "./capture-client";
import { libraryRequest, type LibraryReference } from "./library";
import { draftBibtex, emptyDraft, readReferences, type ReferenceDraft } from "../translator/citation-model";
import { citationPreview, missingFields } from "./reference-model";
import { saveToDesktop, saveMessage } from "./desktop-client";
import { useDesktopConnection } from "./use-desktop-connection";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EDITOR_KEY, PREF_KEY, emptyMeta, readSnapshot, type EditorSnapshot, type Metadata, type View } from "./editor-session";
import { reason } from "./browser-actions";
export function useWorkspace() {
    const connection = useDesktopConnection();
    const [view, setView] = useState<View>("capture");
    const [mode, setMode] = useState<"fields" | "bibtex" | "preview">("fields");
    const [draft, setDraft] = useState<ReferenceDraft>(emptyDraft);
    const [raw, setRaw] = useState("");
    const [rawDirty, setRawDirty] = useState(false);
    const [id, setId] = useState<string>();
    const [meta, setMeta] = useState<Metadata>(emptyMeta);
    const [dirty, setDirty] = useState(false);
    const dirtyRef = useRef(false);
    const revision = useRef(0);
    const lastSnapshot = useRef<EditorSnapshot | null>(null);
    const busyRef = useRef("");
    const [task, setTask] = useState<CaptureTask | null>(null);
    const [incoming, setIncoming] = useState<CaptureTask | null>(null);
    const taskId = useRef("");
    const [tab, setTab] = useState<chrome.tabs.Tab>();
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const { findReference, records, query, collection, type, favorite, sort, selected, confirmDelete, setQuery, setCollection, setType, setFavorite, setSort, setSelected, setConfirmDelete, reloadLibrary, collections, filtered, exportLibrary } = useLibraryCatalog(setError, setNotice);
    const [style, setStyle] = useState<"apa" | "harvard1" | "vancouver">("apa");
    const [narrative, setNarrative] = useState(false);
    const [theme, setTheme] = useState<"light" | "dark">("light");
    const [importText, setImportText] = useState("");
    const [doi, setDoi] = useState("");
    const expanded = new URLSearchParams(location.search).has("workspace");
    const markDirty = () => { revision.current++; dirtyRef.current = true; setDirty(true); };
    const clean = () => { dirtyRef.current = false; setDirty(false); };
    const snapshot = (bibtex: string, recordId = id, metadata = meta, fields?: ReferenceDraft) => {
        lastSnapshot.current = { bibtex, id: recordId, meta: metadata, fields, dirty: true };
        void chrome.storage.local.set({ [EDITOR_KEY]: lastSnapshot.current }).catch(cause => setError(`Draft belum tersimpan: ${reason(cause)}`));
    };
    const applyTask = useCallback((next: CaptureTask) => {
        setTask(next);
        if (next.status === "error") setError(next.error);
        if (next.status !== "done") return;
        if (dirtyRef.current || busyRef.current === "send") {
            if (taskId.current !== next.id)
                setIncoming(next);
            return;
        }
        try {
            const captured = readReferences(next.bibtex)[0];
            const existing = findReference(captured);
            const bibtex = next.referenceId ? next.bibtex : existing?.bibtex ?? next.bibtex;
            const parsed = bibtex === next.bibtex ? captured : readReferences(bibtex)[0];
            taskId.current = next.id;
            setDraft(parsed);
            setRaw(bibtex);
            setRawDirty(false);
            setMode("fields");
            setError(next.error);
            setNotice(next.warning ?? "");
            setIncoming(null);
            setId(next.referenceId ?? existing?.id);
            setMeta(existing ? { collection: existing.collection, tags: existing.tags.join(", ") } : emptyMeta);
        }
        catch (cause) {
            setError(reason(cause));
        }
    }, [findReference]);
    useEffect(() => {
        let active = true;
        const off = TaskManager.watch(next => { if (active && next)
            void applyTask(next); });
        void (async () => {
            const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
            const stored = await chrome.storage.local.get([EDITOR_KEY, PREF_KEY]);
            const pending = await TaskManager.get();
            if (!active)
                return;
            let source = current;
            if ((!current?.url || current.url.startsWith(chrome.runtime.getURL(""))) && pending && pending.tabId >= 0) {
                try { source = await chrome.tabs.get(pending.tabId); } catch { /* The originating tab may have been closed. */ }
            }
            setTab(source);
            const preferences = stored[PREF_KEY];
            if (preferences && typeof preferences === "object" && "theme" in preferences && preferences.theme === "dark")
                setTheme("dark");
            await reloadLibrary();
            if (!active)
                return;
            const saved = readSnapshot(stored[EDITOR_KEY]);
            if (saved) {
                lastSnapshot.current = saved;
                if (saved.fields)
                    setDraft(saved.fields);
                else
                    try {
                        setDraft(readReferences(saved.bibtex)[0]);
                    }
                    catch {
                        setMode("bibtex");
                        setRawDirty(true);
                    }
                setRaw(saved.bibtex);
                setId(saved.id);
                setMeta(saved.meta);
                dirtyRef.current = true;
                setDirty(true);
                if (pending)
                    setTask(pending);
            }
            else if (current?.url && /^https?:/.test(current.url) && !expanded
                && (!pending || pending.tabId !== current.id || pending.sourceUrl !== current.url || pending.status === "error"))
                await captureActiveSource(current);
            else if (pending)
                await applyTask(pending);
        })().catch(cause => { if (active)
            setError(reason(cause)); });
        return () => { active = false; off();  };
    }, [applyTask, reloadLibrary]);
    useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
    useEffect(() => {
        if (task?.status !== "pending")
            return;
        const timer = setTimeout(() => { setTask({ ...task, status: "error", error: "Pengambilan metadata terhenti." }); setError("Pengambilan metadata terhenti. Klik ambil ulang untuk mencoba kembali."); }, Math.max(0, 30000 - Date.now() + task.createdAt));
        return () => clearTimeout(timer);
    }, [task]);
    const work = async (name: string, action: () => Promise<void>) => {
        if (busyRef.current)
            return;
        busyRef.current = name;
        setBusy(name);
        setError("");
        setNotice("");
        try {
            await action();
        }
        catch (cause) {
            setError(reason(cause));
        }
        finally {
            busyRef.current = "";
            setBusy("");
        }
    };
    const { scholar, scholarSelected, setScholarSelected, fetchScholar, importScholar } = useScholarResults(tab, work, reloadLibrary, setNotice);
    const currentBib = () => rawDirty ? (readReferences(raw).length === 1 ? raw : (() => { throw Error("Editor menangani satu referensi. Gunakan tab Impor untuk beberapa referensi."); })()) : draftBibtex(draft);
    const saveCurrent = async () => {
        const savedRevision = revision.current;
        const bibtex = currentBib();
        const saved = await libraryRequest<LibraryReference[]>("save", { id, bibtex, collection: meta.collection, tags: meta.tags.split(",").map(tag => tag.trim()).filter(Boolean), sourceUrl: draft.url || task?.sourceUrl || "" });
        setId(saved[0].id);
        if (revision.current === savedRevision) {
            clean();
            lastSnapshot.current = null;
            await chrome.storage.local.remove(EDITOR_KEY);
        } else if (lastSnapshot.current) {
            lastSnapshot.current.id = saved[0].id;
            await chrome.storage.local.set({ [EDITOR_KEY]: lastSnapshot.current });
        }
        await reloadLibrary();
        return saved[0];
    };
    const updateDraft = (next: ReferenceDraft) => {
        setDraft(next);
        setRawDirty(false);
        markDirty();
        setError("");
        try {
            const bibtex = draftBibtex(next);
            setRaw(bibtex);
            snapshot(bibtex, id, meta, next);
        }
        catch {
            snapshot(raw, id, meta, next);
        }
    };
    const openRecord = async (record: LibraryReference) => {
        if (dirtyRef.current)
            await saveCurrent();
        clean();
        setId(record.id);
        setDraft(readReferences(record.bibtex)[0]);
        setRaw(record.bibtex);
        setRawDirty(false);
        setMeta({ collection: record.collection, tags: record.tags.join(", ") });
        setMode("fields");
        setView("capture");
        setError("");
    };
    const newReference = async () => {
        if (dirtyRef.current)
            await saveCurrent();
        setId(undefined);
        setDraft(emptyDraft());
        setRaw("");
        setRawDirty(false);
        setMeta(emptyMeta);
        clean();
        setMode("fields");
        setView("capture");
        setError("");
    };
    const copy = (value: string, label: string) => void work("copy", async () => { await navigator.clipboard.writeText(value); setNotice(`${label} disalin ke clipboard.`); });
    const sendCurrent = () => void work("send", async () => {
        const requestedRevision = revision.current;
        const record = await saveCurrent();
        const result = await saveToDesktop([record.id]);
        await reloadLibrary();
        setNotice(revision.current === requestedRevision ? saveMessage(result)
            : result.queued ? "Versi sebelumnya masuk antrean. Perubahan terbaru belum dikirim."
            : "Versi sebelumnya tersimpan. Perubahan terbaru belum dikirim.");
    });
    const sendRecords = (ids: string[]) => void work("send", async () => {
        const result = await saveToDesktop(ids);
        await reloadLibrary();
        setNotice(saveMessage(result));
    });
    const preview = useMemo(() => { try {
        return citationPreview(draft, style, narrative);
    }
    catch {
        return null;
    } }, [draft, style, narrative]);
    const missing = missingFields(draft);
    const choose = (key: string, value: Set<string>, set: (value: Set<string>) => void) => { const next = new Set(value); if (next.has(key))
        next.delete(key);
    else
        next.add(key); set(next); };
    const updateRaw = (text: string) => {
        setRaw(text);
        setRawDirty(true);
        markDirty();
        snapshot(text);
    };
    const setEditorMode = (next: "fields" | "bibtex" | "preview") => {
        try {
            if (next === "bibtex") {
                if (!rawDirty) setRaw(draftBibtex(draft));
            } else if (rawDirty) {
                const parsed = readReferences(raw);
                if (parsed.length !== 1) throw Error("Gunakan tab Impor untuk beberapa referensi.");
                setDraft(parsed[0]);
                setRawDirty(false);
            }
            setMode(next);
        } catch (cause) { setError(reason(cause)); }
    };
    const showFields = () => setEditorMode("fields");
    const showBibtex = () => setEditorMode("bibtex");
    const showPreview = () => setEditorMode("preview");
    const cancelChanges = async () => {
        clean();
        lastSnapshot.current = null;
        await chrome.storage.local.remove(EDITOR_KEY);
        const record = records.find(item => item.id === id);
        if (record) await openRecord(record);
        else {
            setDraft(emptyDraft());
            setRaw("");
            setRawDirty(false);
        }
    };
    const captureCurrent = async () => {
        if (dirtyRef.current) await saveCurrent();
        const current = tab?.url && /^https?:/.test(tab.url) ? tab : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
        if (!current) throw Error("Pilih halaman sumber yang ingin ditangkap.");
        await captureActiveSource(current);
    };
    return { connection, sendRecords, showPreview, updateRaw, showFields, showBibtex, cancelChanges, captureCurrent, applyTask, busy, choose, clean, collection, collections, confirmDelete, copy, currentBib, dirty, dirtyRef, doi, draft, error, expanded, exportLibrary, favorite, fetchScholar, filtered, id, importScholar, importText, incoming, markDirty, meta, missing, mode, narrative, newReference, notice, openRecord, preview, query, raw, rawDirty, records, reloadLibrary, saveCurrent, scholar, scholarSelected, selected, sendCurrent, setCollection, setConfirmDelete, setDoi, setDraft, setError, setFavorite, setImportText, setMeta, setMode, setNarrative, setNotice, setQuery, setRaw, setRawDirty, setScholarSelected, setSelected, setSort, setStyle, setTheme, setType, setView, snapshot, sort, style, tab, task, theme, type, updateDraft, view, work };
}
export type Workspace = ReturnType<typeof useWorkspace>;
