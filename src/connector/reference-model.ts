import { CiteUtils } from "bibtex.js";
// @ts-expect-error citation-js has no TypeScript declarations.
import Cite from "citation-js";
import { draftToCsl, type ReferenceDraft } from "../translator/citation-model";
import type { ExternalReference } from "../../shared/external-reference";

export const typeLabels: Record<ExternalReference["type"], string> = {
    "article-journal": "Artikel jurnal", book: "Buku", chapter: "Bab buku", "paper-conference": "Makalah konferensi",
    thesis: "Tesis / disertasi", report: "Laporan", webpage: "Halaman web", dataset: "Dataset",
};

export function missingFields(draft: ReferenceDraft): string[] {
    const named = [...draft.authors, ...draft.editors].some(name => typeof name === "string" ? name.trim() : name.firstName.trim() || name.lastName.trim());
    return [!draft.title.trim() && "judul", !draft.year.trim() && !draft.publishedDate && "tahun terbit", !named && "penulis / editor"].filter((value): value is string => Boolean(value));
}

export function citationPreview(draft: ReferenceDraft, style: "apa" | "harvard1" | "vancouver", narrative = false) {
    const data = draftToCsl(draft);
    return { bibliography: new Cite(data).format("bibliography", { template: style, format: "text", lang: "en-US" }).trim(),
        inText: new CiteUtils(data).toCite(), narrative: narrative ? new CiteUtils(data).toCiteA() : "" };
}
