import { CitationData } from "../translator/scrapper/citation-data";
import { TaskManager } from "./task-manager";
import { readReferences } from "../translator/citation-model";
import { validateExternalReference } from "../../shared/external-reference";

declare global {
    var HighTexTranslator: typeof import("../translator/scrapper");
}

/** Only this bridge is serialized by Chrome; translator classes live in the injected bundle. */
function runTranslator(doc: Document = document, pageUrl: string = location.href) {
    return globalThis.HighTexTranslator.translate(doc, pageUrl);
}

/** Capture the live page; service workers do not fetch/parse an unauthenticated HTML copy. */
export async function captureTab(tab: chrome.tabs.Tab) {
    if (tab.id === undefined || !tab.url || !/^https?:\/\//i.test(tab.url))
        throw Error("Buka halaman HTTP atau HTTPS untuk mengambil referensi.");
    const task = await TaskManager.begin(tab.id, tab.url);
    try {
        let bibtex: string;
        let warning = "";
        try {
            await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["translator.js"] });
            const [injected] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: runTranslator });
            const captured = injected?.result;
            if (typeof captured !== "string" || readReferences(captured).length !== 1) throw Error("Translator must return one reference");
            bibtex = captured;
        }
        catch {
            bibtex = new CitationData(validateExternalReference({ title: tab.title?.trim() || tab.url, url: tab.url })).toBib();
            warning = "Judul dan URL diambil dari tab. Metadata halaman tidak dapat dibaca.";
        }
        await TaskManager.finish({ ...task, status: "done", bibtex, error: "", warning });
    }
    catch (error) {
        await TaskManager.finish({ ...task, status: "error", error: error instanceof Error ? error.message : String(error) });
    }
}
