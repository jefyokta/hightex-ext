import type { ReferenceDraft } from "../translator/citation-model";
export const nameText = (names: ReferenceDraft["authors"]) => names.map(name => typeof name === "string" ? name : [name.firstName, name.lastName].filter(Boolean).join(" ")).join(", ");
export const reason = (error: unknown) => error instanceof Error ? error.message : String(error);
export function safeUrl(value: string): string { const url = new URL(value); if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw Error("URL sumber harus berupa HTTP atau HTTPS."); return url.href; }
export function download(text: string, filename: string, type = "application/x-bibtex") {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
