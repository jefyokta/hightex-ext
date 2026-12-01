import { draftBibtex, readReferences, referenceIdentity } from "../translator/citation-model";
export interface LibraryReference {
    id: string;
    bibtex: string;
    sourceUrl: string;
    collection: string;
    tags: string[];
    starred: boolean;
    delivery: "local" | "requested" | "queued" | "saved" | "error";
    requestId?: string;
    workspaceId?: string;
    workspaceName?: string;
    desktopKey?: string;
    savedAt?: number;
    deliveryError?: string;
    createdAt: number;
    updatedAt: number;
}
export const LIBRARY_KEY = "connector.library.v1";
interface Storage {
    read(): Promise<unknown>;
    write(records: LibraryReference[]): Promise<void>;
}
/** Service worker owns writes, serializing mutations from popup and full-tab clients. */
export class ReferenceLibrary {
    private tail: Promise<unknown> = Promise.resolve();
    constructor(private storage: Storage) { }
    private mutate<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.tail.then(operation);
        this.tail = result.catch(() => { });
        return result;
    }
    async all(): Promise<LibraryReference[]> {
        const data = await this.storage.read();
        if (data === undefined)
            return [];
        if (!Array.isArray(data) || data.length > 1000 || data.some(record => !record || typeof record.id !== "string" || typeof record.bibtex !== "string"
            || typeof record.sourceUrl !== "string" || typeof record.collection !== "string" || !Array.isArray(record.tags) || record.tags.some((tag: unknown) => typeof tag !== "string")
            || typeof record.starred !== "boolean" || !["local", "requested", "queued", "saved", "error"].includes(record.delivery)
            || ["requestId", "workspaceId", "workspaceName", "desktopKey", "deliveryError"].some(key => record[key] !== undefined && typeof record[key] !== "string")
            || (record.savedAt !== undefined && !Number.isFinite(record.savedAt)) || !Number.isFinite(record.createdAt) || !Number.isFinite(record.updatedAt)))
            throw Error("Pustaka lokal tidak dapat dibaca. Data asli tetap tersimpan.");
        return data as LibraryReference[];
    }
    save(input: unknown): Promise<LibraryReference[]> {
        return this.mutate(async () => {
            if (!input || typeof input !== "object" || !("bibtex" in input) || typeof input.bibtex !== "string")
                throw Error("Data referensi tidak valid.");
            const value = input as Partial<LibraryReference> & {
                bibtex: string;
            };
            if (value.id !== undefined && (typeof value.id !== "string" || value.id.length > 100)) throw Error("ID referensi tidak valid.");
            const drafts = readReferences(value.bibtex);
            if (value.id && drafts.length !== 1)
                throw Error("Edit satu referensi per simpan.");
            const records = await this.all();
            const identities = new Map(records.map(record => [referenceIdentity(readReferences(record.bibtex)[0]), record]));
            if (value.id && !records.some(record => record.id === value.id))
                throw Error("Referensi telah dihapus. Simpan sebagai referensi baru.");
            const result: LibraryReference[] = [];
            for (const draft of drafts) {
                const existing = value.id ? records.find(record => record.id === value.id)
                    : identities.get(referenceIdentity(draft));
                if (existing && !value.id) {
                    result.push(existing);
                    continue;
                }
                const bounded = (field: "sourceUrl" | "collection", limit: number) => {
                    const raw = value[field] ?? existing?.[field] ?? "";
                    if (typeof raw !== "string" || raw.length > limit)
                        throw Error(`${field}: teks terlalu panjang atau tidak valid.`);
                    return raw.trim();
                };
                const tags = value.tags ?? existing?.tags ?? [];
                if (!Array.isArray(tags) || tags.length > 20 || tags.some(tag => typeof tag !== "string" || tag.length > 80))
                    throw Error("Maksimal 20 tag, masing-masing 80 karakter.");
                if (value.starred !== undefined && typeof value.starred !== "boolean")
                    throw Error("Nilai favorit tidak valid.");
                if (value.delivery !== undefined && !["local", "requested", "queued", "saved", "error"].includes(value.delivery))
                    throw Error("Status pengiriman tidak valid.");
                const bibtex = draftBibtex(draft);
                const changed = existing && existing.bibtex !== bibtex;
                const delivery = existing && !changed ? {
                    delivery: existing.delivery, requestId: existing.requestId, workspaceId: existing.workspaceId,
                    workspaceName: existing.workspaceName, desktopKey: existing.desktopKey, savedAt: existing.savedAt, deliveryError: existing.deliveryError,
                } : { delivery: "local" as const };
                const record: LibraryReference = { id: existing?.id ?? crypto.randomUUID(), bibtex,
                    sourceUrl: bounded("sourceUrl", 3000), collection: bounded("collection", 100), tags: [...new Set(tags.map(tag => tag.trim()).filter(Boolean))],
                    starred: value.starred ?? existing?.starred ?? false, ...delivery,
                    createdAt: existing?.createdAt ?? Date.now(), updatedAt: Date.now() };
                const index = records.findIndex(item => item.id === record.id);
                if (index < 0)
                    records.push(record);
                else
                    records[index] = record;
                identities.set(referenceIdentity(draft), record);
                result.push(record);
            }
            if (records.length > 1000)
                throw Error("Pustaka mencapai 1000 referensi. Ekspor cadangan sebelum menghapus referensi lama.");
            await this.storage.write(records);
            return result;
        });
    }
    queue(ids: string[], workspace?: { id: string; name: string }): Promise<void> {
        return this.mutate(async () => {
            if (!ids.length || ids.length > 200 || ids.some(id => typeof id !== "string")) throw Error("Pilih 1 sampai 200 referensi.");
            const records = await this.all();
            if (ids.some(id => !records.some(record => record.id === id))) throw Error("Referensi telah dihapus.");
            for (const record of records.filter(record => ids.includes(record.id))) {
                if (record.delivery === "queued" && (!workspace || !record.workspaceId || record.workspaceId === workspace.id)
                    || record.delivery === "saved" && record.workspaceId === workspace?.id) continue;
                Object.assign(record, { delivery: "queued", requestId: crypto.randomUUID(), workspaceId: workspace?.id,
                    workspaceName: workspace?.name, desktopKey: undefined, savedAt: undefined, deliveryError: undefined });
            }
            await this.storage.write(records);
        });
    }

    delivery(id: string, requestId: string, bibtex: string, patch: Pick<LibraryReference, "delivery"> & Partial<Pick<LibraryReference, "workspaceId" | "workspaceName" | "desktopKey" | "savedAt" | "deliveryError">>): Promise<void> {
        return this.mutate(async () => {
            const records = await this.all();
            const record = records.find(item => item.id === id && item.requestId === requestId && item.bibtex === bibtex);
            if (!record) return;
            Object.assign(record, patch);
            await this.storage.write(records);
        });
    }
    remove(ids: unknown): Promise<void> {
        return this.mutate(async () => {
            if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== "string"))
                throw Error("Pilih referensi yang akan dihapus.");
            await this.storage.write((await this.all()).filter(record => !ids.includes(record.id)));
        });
    }
}
export async function libraryRequest<T>(action: "list" | "save" | "remove", data?: unknown): Promise<T> {
    const result = await chrome.runtime.sendMessage({ action: `connector:library:${action}`, data });
    if (!result?.ok)
        throw Error(result?.error || "Pustaka lokal tidak dapat diakses.");
    return result.data as T;
}
