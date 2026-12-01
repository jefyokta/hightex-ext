import { emptyDraft, type ReferenceDraft } from "../translator/citation-model";
import { typeLabels } from "./reference-model";
export const EDITOR_KEY = "connector.editor.v2";
export const PREF_KEY = "connector.preferences.v1";
export type View = "capture" | "library" | "scholar" | "import";
export type Metadata = {
    collection: string;
    tags: string;
};
export interface EditorSnapshot {
    bibtex: string;
    id?: string;
    meta: Metadata;
    dirty: boolean;
    fields?: ReferenceDraft;
}
export function readSnapshot(value: unknown): EditorSnapshot | null {
    if (!value || typeof value !== "object")
        return null;
    const input = value as Partial<EditorSnapshot>;
    if (typeof input.bibtex !== "string" || input.bibtex.length > 500000 || !input.dirty)
        return null;
    return { bibtex: input.bibtex, dirty: true, id: typeof input.id === "string" ? input.id : undefined,
        meta: { collection: typeof input.meta?.collection === "string" ? input.meta.collection : "", tags: typeof input.meta?.tags === "string" ? input.meta.tags : "" },
        fields: input.fields && Object.entries(emptyDraft()).every(([key, value]) => key === "original" ? typeof input.fields?.original === "object" && input.fields.original !== null
            : Array.isArray(value) ? Array.isArray(input.fields?.[key as keyof ReferenceDraft])
                && (input.fields![key as "authors" | "editors"]).every(name => typeof name === "string" || name && typeof name.firstName === "string" && typeof name.lastName === "string")
                : typeof input.fields?.[key as keyof ReferenceDraft] === "string") && input.fields.type in typeLabels ? input.fields : undefined };
}
export const emptyMeta: Metadata = { collection: "", tags: "" };
