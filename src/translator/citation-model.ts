import { bibToObject } from "bibtex.js";
import { citationBibtex } from "./serialization";
import { EXTERNAL_REFERENCE_TYPES, type ExternalReference, type ExternalReferenceName } from "../../shared/external-reference";
export interface ReferenceDraft extends ExternalReference {
    key: string;
    publisherPlace: string;
    edition: string;
    publishedDate: string;
    accessedDate: string;
    shortTitle: string;
    notes: string;
    original: Record<string, unknown>;
}
const text = (value: unknown): string => typeof value === "string" || typeof value === "number" ? String(value) : Array.isArray(value) ? value.map(text).filter(Boolean).join("; ") : "";
const dateText = (value: unknown) => {
    const parts = value && typeof value === "object" && "date-parts" in value ? (value as {
        "date-parts": number[][];
    })["date-parts"]?.[0] : undefined;
    return parts?.map((part, index) => index ? String(part).padStart(2, "0") : String(part)).join("-") ?? "";
};
export function emptyDraft(): ReferenceDraft {
    return { key: "hightex_reference", type: "webpage", title: "", authors: [], editors: [], year: "", publication: "", publisher: "",
        publisherPlace: "", volume: "", issue: "", pages: "", edition: "", isbn: "", issn: "", language: "", doi: "", url: "",
        publishedDate: "", accessedDate: "", shortTitle: "", notes: "", original: {} };
}
export function draftFromCsl(input: Record<string, unknown>): ReferenceDraft {
    const original = { ...input };
    for (const field of ["abstract", "abstractNote", "_graph", "file", "attachments"])
        delete original[field];
    const names = (value: unknown): ExternalReferenceName[] => (Array.isArray(value) ? value : value ? [value] : []).map(name => {
        if (typeof name === "string")
            return name;
        const value = name as {
            literal?: string;
            family?: string;
            given?: string;
        };
        return value.literal || (value.given ? { firstName: value.given, lastName: value.family ?? "" } : value.family ?? "");
    }).filter(name => typeof name !== "string" || Boolean(name.trim()));
    const issued = dateText(input.issued);
    return { ...emptyDraft(), original,
        key: text(input["citation-key"] || input.id) || "hightex_reference", title: text(input.title),
        type: typeof input.type === "string" && EXTERNAL_REFERENCE_TYPES.includes(input.type as ExternalReference["type"]) ? input.type as ExternalReference["type"] : "webpage",
        authors: names(input.author), editors: names(input.editor), year: issued.split("-")[0] || text(input.year),
        publishedDate: issued, accessedDate: dateText(input.accessed), shortTitle: text(input["title-short"]), notes: text(input.note),
        publication: text(input["container-title"]), publisher: text(input.publisher), publisherPlace: text(input["publisher-place"]),
        volume: text(input.volume), issue: text(input.issue || input["collection-number"]), pages: text(input.page), edition: text(input.edition),
        isbn: text(input.ISBN), issn: text(input.ISSN), language: text(input.language), doi: text(input.DOI), url: text(input.URL),
    };
}
export function draftToCsl(draft: ReferenceDraft): Record<string, unknown> {
    const result = { ...draft.original };
    for (const field of ["abstract", "abstractNote", "_graph", "author", "editor", "issued", "accessed", "year", "title", "title-short", "container-title", "publisher", "publisher-place", "volume", "issue", "collection-number", "page", "edition", "ISBN", "ISSN", "language", "DOI", "URL", "note"])
        delete result[field];
    Object.assign(result, { id: draft.key.replace(/[^a-zA-Z0-9_.:-]/g, "_") || "hightex_reference", type: draft.type });
    delete result["citation-key"];
    const pairs = { title: draft.title, "title-short": draft.shortTitle, "container-title": draft.publication, publisher: draft.publisher,
        "publisher-place": draft.publisherPlace, volume: draft.volume, issue: draft.issue, page: draft.pages, edition: draft.edition,
        ISBN: draft.isbn, ISSN: draft.issn, language: draft.language, DOI: draft.doi, URL: draft.url, note: draft.notes };
    for (const [key, value] of Object.entries(pairs))
        if (value.trim())
            result[key] = value.trim();
    if (["book", "chapter"].includes(draft.type) && draft.issue.trim())
        result["collection-number"] = draft.issue.trim();
    for (const [role, names] of [["author", draft.authors], ["editor", draft.editors]] as const) {
        const data = names.filter(name => typeof name === "string" ? name.trim() : name.firstName.trim() || name.lastName.trim())
            .map(name => typeof name === "string" ? { literal: name.trim() } : { given: name.firstName.trim(), family: name.lastName.trim() });
        if (data.length)
            result[role] = data;
    }
    for (const [key, raw] of [["issued", draft.publishedDate || draft.year], ["accessed", draft.accessedDate]]) {
        if (!raw)
            continue;
        if (!/^\d{1,4}(?:-\d{2}(?:-\d{2})?)?$/.test(raw) || Number(raw.split("-")[0]) < 1)
            throw Error("Gunakan tahun atau tanggal YYYY-MM-DD yang valid.");
        const parts = raw.split("-").map(Number);
        if ((parts[1] !== undefined && (parts[1] < 1 || parts[1] > 12)) || (parts[2] !== undefined && (parts[2] < 1 || parts[2] > new Date(parts[0], parts[1], 0).getDate())))
            throw Error("Tanggal publikasi atau akses tidak valid.");
        result[key] = { "date-parts": [parts] };
    }
    return result;
}
export function draftBibtex(draft: ReferenceDraft): string { return citationBibtex(draftToCsl(draft), "text").trim(); }
export function readReferences(bib: string): ReferenceDraft[] {
    if (!bib.trim() || bib.length > 500000 || new TextEncoder().encode(bib).byteLength > 500000)
        throw Error("Masukkan BibTeX yang valid, maksimal 500 KB.");
    const entries = bibToObject(bib) as Record<string, unknown>[];
    if (!Array.isArray(entries) || !entries.length || entries.length > 200)
        throw Error("Tidak ditemukan referensi valid. Maksimal 200 referensi per impor.");
    const drafts = entries.map(draftFromCsl);
    if (drafts.some(draft => !draft.title.trim()))
        throw Error("Setiap referensi harus memiliki judul. Perbaiki BibTeX sebelum mengimpor.");
    return drafts;
}
export function referenceIdentity(draft: ReferenceDraft): string {
    if (draft.doi.trim())
        return `doi:${draft.doi.trim().replace(/^https?:\/\/(?:dx\.)?doi.org\//i, "").toLowerCase()}`;
    return `${draft.title.trim().toLocaleLowerCase().replace(/\s+/g, " ")}|${draft.year}|${draft.authors.map(name => typeof name === "string" ? name : `${name.lastName},${name.firstName}`).join(";").toLocaleLowerCase()}`;
}
