import type { ExternalReference } from "../../shared/external-reference";
export interface ScholarResult {
    id: string;
    reference: ExternalReference;
    citedByUrl: string;
    versionsUrl: string;
    source: "results" | "profile";
}
/** Capture only visible cards/rows; no result-page crawling or automatic network requests. */
export function collectScholarResults(doc: Document = document, pageUrl: string = location.href): ScholarResult[] {
    const safe = (value: string | null | undefined) => {
        if (!value)
            return "";
        try {
            const url = new URL(value, pageUrl);
            return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
        }
        catch {
            return "";
        }
    };
    const text = (value: string | null | undefined) => (value || "").replace(/\s+/g, " ").trim();
    const results: ScholarResult[] = [];
    for (const [index, card] of [...doc.querySelectorAll(".gs_r.gs_or, .gsc_a_tr")].entries()) {
        const profile = card.classList.contains("gsc_a_tr");
        const anchor = card.querySelector<HTMLAnchorElement>(profile ? ".gsc_a_at" : ".gs_rt a");
        const title = text(anchor?.textContent || card.querySelector(".gs_rt")?.textContent).replace(/^\[(?:CITATION|BUKU|BOOK|PDF|HTML)\]\s*/i, "");
        if (!title)
            continue;
        const meta = text(card.querySelector(profile ? ".gs_gray" : ".gs_a")?.textContent);
        const segments = meta.split(/\s+[−–-]\s+/);
        const year = text(card.querySelector(".gsc_a_y")?.textContent).match(/\b(?:19|20)\d{2}\b/)?.[0]
            || (profile ? [...card.querySelectorAll(".gs_gray")].slice(1).map(node => node.textContent).join(" ") : segments.slice(1).join(" ")).match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
        const cluster = card.getAttribute("data-cid") || card.getAttribute("data-aid") || String(index);
        const fallback = new URL(pageUrl);
        fallback.searchParams.set("hightex_result", cluster);
        const publication = profile ? text(card.querySelectorAll(".gs_gray")[1]?.textContent) : segments[1] || "";
        results.push({ id: cluster, source: profile ? "profile" : "results", citedByUrl: "", versionsUrl: "",
            reference: { title, type: "article-journal", url: safe(anchor?.getAttribute("href")) || fallback.href,
                authors: segments[0].split(/,\s*/).map(name => name.trim()).filter(Boolean), editors: [], year,
                publication: publication.replace(/,?\s*\b(?:19|20)\d{2}\b.*$/, "").trim(), publisher: "", doi: "", volume: "", issue: "", pages: "", isbn: "", issn: "", language: doc.documentElement.lang || "" } });
        const result = results[results.length - 1];
        for (const link of card.querySelectorAll<HTMLAnchorElement>("a[href]")) {
            const href = safe(link.getAttribute("href"));
            if (!href)
                continue;
            const url = new URL(href);
            if (url.searchParams.has("cites"))
                result.citedByUrl = href;
            if (url.searchParams.has("cluster"))
                result.versionsUrl = href;
        }
    }
    return results.slice(0, 200);
}
export function isScholarUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.port && !url.username && !url.password && ["scholar.google.com", "scholar.google.co.id", "scholar.google.co.uk", "scholar.google.co.in", "scholar.google.com.au"].includes(url.hostname);
    }
    catch {
        return false;
    }
}
