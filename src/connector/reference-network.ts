import { isScholarUrl } from "./scholar-dom";

import { responseText } from "../translator/response-text";

function allowedBibtex(value: string): boolean {
    const url = new URL(value);
    return (isScholarUrl(url.href) || url.hostname === "scholar.googleusercontent.com" && url.protocol === "https:")
        && url.pathname === "/scholar.bib" && !url.port && !url.username && !url.password;
}
export async function fetchScholarBibtex(value: string): Promise<string> {
    if (!allowedBibtex(value)) throw Error("Tautan BibTeX Google Scholar tidak diizinkan.");
    const response = await fetch(value, { signal: AbortSignal.timeout(15000), credentials: "include" });
    if (!allowedBibtex(response.url || value)) throw Error("Scholar meminta verifikasi atau mengalihkan ke halaman lain. Buka Scholar dan coba kembali.");
    return responseText(response);
}
export async function fetchDoiBibtex(value: unknown): Promise<{ doi: string; bibtex: string }> {
    const doi = typeof value === "string" ? value.trim().replace(/^https?:\/\/(?:dx\.)?doi.org\//i, "").replace(/^doi:\s*/i, "") : "";
    if (!/^10\.\d{4,9}\/\S+$/.test(doi) || doi.length > 300) throw Error("Masukkan DOI yang valid, misalnya 10.1038/nphys1170.");
    const url = 'https://api.crossref.org/works/'+encodeURIComponent(doi)+'/transform/application/x-bibtex';
    const bibtex = await responseText(await fetch(url, { headers: { Accept: "application/x-bibtex" }, credentials: "omit", signal: AbortSignal.timeout(15000), redirect: "error" }));
    return { doi, bibtex };
}
