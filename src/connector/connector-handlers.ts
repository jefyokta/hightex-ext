import { captureTab } from "./capture-service";
import { TaskManager } from "./task-manager";
import { type ReferenceLibrary } from "./library";
import { CitationData } from "../translator/scrapper/citation-data";
import { isScholarUrl } from "./scholar-dom";
import { validateExternalReference } from "../../shared/external-reference";
import { fetchScholarBibtex, fetchDoiBibtex } from "./reference-network";
import type { DesktopConnector } from "./desktop-connector";
async function deliverBibtex(library: ReferenceLibrary, desktop: Pick<DesktopConnector, "save">, bibtex: string, tabId: number, sourceUrl: string, collection = "") {
    const saved = await library.save({ bibtex, sourceUrl, collection });
    const task = await TaskManager.begin(tabId, sourceUrl);
    await TaskManager.finish({ ...task, status: "done", bibtex: saved[0].bibtex, referenceId: saved[0].id });
    return { count: saved.length, ...await desktop.save(saved.map(record => record.id)) };
}

export async function handleConnectorMessage(library: ReferenceLibrary, message: Record<string, unknown>, sender: chrome.runtime.MessageSender, desktop: Pick<DesktopConnector, "save" | "status">) {
        const internal = sender.id === chrome.runtime.id && Boolean(sender.url?.startsWith(chrome.runtime.getURL("")));
        const scholar = sender.id === chrome.runtime.id && isScholarUrl(sender.url || "") && sender.tab?.id !== undefined;
        if (!internal && !scholar)
            throw Error("Permintaan tidak berasal dari extension atau halaman Scholar yang didukung.");
        if (message.action === "connector:open-workspace") {
            await chrome.tabs.create({ url: chrome.runtime.getURL("index.html?workspace=1") });
            return {};
        }
        if (message.action === "connector:scholar-capture") {
            if (!scholar && !internal)
                throw Error("Sumber Scholar tidak valid.");
            if (!Array.isArray(message.references) || !message.references.length || message.references.length > 200)
                throw Error("Pilih 1 sampai 200 hasil yang terlihat.");
            const references = message.references.map(validateExternalReference);
            const bibtex = references.map(reference => new CitationData(reference).toBib()).join("\n");
            const saved = await library.save({ bibtex, sourceUrl: sender.url || "", collection: "Google Scholar" });
            return { count: saved.length, ...await desktop.save(saved.map(record => record.id)) };
        }
        if (message.action === "connector:scholar-bibtex") {
            if (!scholar)
                throw Error("Ekspor BibTeX harus berasal dari halaman Google Scholar.");
            const url = new URL(typeof message.url === "string" ? message.url : "");
            if (!(isScholarUrl(url.href) || url.hostname === "scholar.googleusercontent.com" && url.protocol === "https:") || url.pathname !== "/scholar.bib" || url.port || url.username || url.password)
                throw Error("Tautan BibTeX Google Scholar tidak diizinkan.");
            const sourceUrl = sender.url!;
            const task = await TaskManager.begin(sender.tab!.id!, sourceUrl);
            try {
                const bibtex = await fetchScholarBibtex(url.href);
                const saved = await library.save({ bibtex, sourceUrl, collection: "Google Scholar" });
                await TaskManager.finish({ ...task, status: "done", bibtex: saved[0].bibtex, referenceId: saved[0].id });
                return { count: saved.length, ...await desktop.save(saved.map(record => record.id)) };
            }
            catch (error) {
                await TaskManager.finish({ ...task, status: "error", error: error instanceof Error ? error.message : String(error) });
                throw error;
            }
        }
        if (!internal)
            throw Error("Aksi ini hanya tersedia di workspace extension.");
        if (message.action === "connector:desktop:status") {
            return desktop.status();
        }
        if (message.action === "connector:desktop:save") {
            if (!Array.isArray(message.ids) || message.ids.some(id => typeof id !== "string")) throw Error("Pilih referensi yang akan disimpan.");
            return desktop.save(message.ids);
        }
        if (message.action === "connector:capture") {
            if (typeof message.tabId !== "number" || !Number.isInteger(message.tabId) || message.tabId < 0) throw Error("Tab sumber tidak valid.");
            await captureTab(await chrome.tabs.get(message.tabId));
            return {};
        }
        if (message.action === "connector:library:list")
            return library.all();
        if (message.action === "connector:library:save")
            return library.save(message.data);
        if (message.action === "connector:library:remove")
            return library.remove(message.data);
        if (message.action === "connector:lookup-doi") {
            const { doi, bibtex } = await fetchDoiBibtex(message.doi);
            return deliverBibtex(library, desktop, bibtex, -1, `https://doi.org/${doi}`);
        }
        throw Error("Aksi extension tidak dikenal.");

}
