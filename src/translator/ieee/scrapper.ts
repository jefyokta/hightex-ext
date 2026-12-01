import GeneralScraper from "../scrapper/general";
import CitationData from "../scrapper/citation-data";
import { cleanText } from "../scrapper/page-metadata";
import { draftToCsl, readReferences, type ReferenceDraft } from "../citation-model";
import { responseText } from "../response-text";

export class IEEEScrapper extends GeneralScraper {
  override async collect(): Promise<CitationData> {
    const fallback = await super.collect();
    const exported = await this.fetch();
    if (exported) {
      const populated = Object.fromEntries(Object.entries(exported).filter(([, value]) => value !== "" && (!Array.isArray(value) || value.length))) as Partial<ReferenceDraft>;
      this.citation = new CitationData({ ...fallback.reference, ...populated, url: fallback.reference.url });
    }
    return this.citation;
  }

  protected override extractTitle(): void {
    super.extractTitle();
    const title = cleanText(this.query(".document-title > span")?.textContent);
    if (title) this.citation.reference.title = title;
  }

  static getDocumentId(url: URL): string | undefined {
    return url.pathname.match(/\/(?:abstract\/)?document\/(\d+)(?:\/|$)/)?.[1];
  }

  /** Keep IEEE's native BibTeX export, with rendered-page metadata available on failure. */
  async fetch(): Promise<ReferenceDraft | null> {
    const documentId = IEEEScrapper.getDocumentId(this.url);
    if (!documentId) return null;
    try {
      const response = await fetch(new URL("/rest/search/citation/format", this.url.origin), {
        method: "POST", credentials: "include", redirect: "error", signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json", Accept: "application/json, text/plain, */*", "X-Security-Request": "required" },
        body: JSON.stringify({ recordIds: [documentId], "download-format": "download-bibtex", lite: true }),
      });
      const result: unknown = JSON.parse(await responseText(response));
      if (!result || typeof result !== "object" || !("data" in result) || typeof result.data !== "string") return null;
      const references = readReferences(result.data);
      if (references.length !== 1) return null;
      draftToCsl(references[0]);
      return references[0];
    } catch {
      // Failed/blocked export still leaves a usable reference from the live document.
      return null;
    }
  }
}
