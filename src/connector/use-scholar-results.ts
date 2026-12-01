import { useState } from "react";
import { collectScholarResults, type ScholarResult, isScholarUrl } from "./scholar-dom";
import { libraryRequest, type LibraryReference } from "./library";
import { draftBibtex, emptyDraft } from "../translator/citation-model";
import { saveToDesktop, saveMessage } from "./desktop-client";
export type WorkspaceOperation = (name: string, action: () => Promise<void>) => Promise<void>;
export function useScholarResults(tab: chrome.tabs.Tab | undefined, work: WorkspaceOperation, reloadLibrary: () => Promise<void>, setNotice: (value: string) => void) {
    const [scholar, setScholar] = useState<ScholarResult[]>([]);
    const [scholarSelected, setScholarSelected] = useState<Set<string>>(new Set());
    const fetchScholar = () => void work("scholar", async () => {
        let source = tab;
        if (!source?.url || !isScholarUrl(source.url)) {
            const tabs = await chrome.tabs.query({});
            source = tabs.find(item => item.url && isScholarUrl(item.url));
        }
        if (source?.id === undefined || !source.url || !isScholarUrl(source.url))
            throw Error("Buka hasil Google Scholar atau profil penulis, lalu klik ikon HighTex pada tab tersebut.");
        const [result] = await chrome.scripting.executeScript({ target: { tabId: source.id }, func: collectScholarResults });
        setScholar(result.result || []);
        setScholarSelected(new Set());
        if (!result.result?.length)
            setNotice("Belum ada hasil Scholar yang terlihat. Buka halaman hasil pencarian atau profil penulis.");
    });
    const importScholar = (items: ScholarResult[]) => void work("scholar-import", async () => {
        if (!items.length)
            throw Error("Pilih hasil Scholar terlebih dahulu.");
        const bibtex = items.map(item => draftBibtex({ ...emptyDraft(), ...item.reference })).join("\n");
        const saved = await libraryRequest<LibraryReference[]>("save", { bibtex, collection: "Google Scholar", sourceUrl: tab?.url || "" });
        const result = await saveToDesktop(saved.map(record => record.id));
        await reloadLibrary();
        setNotice(saveMessage(result));
    });

    return { scholar, scholarSelected, setScholarSelected, fetchScholar, importScholar };
}
