import CitationData from "./citation-data";
import { PageMetadata } from "./page-metadata";

export type ScrapperDocument = Document | HTMLDocument;

/** Translators produce citations. Chrome messaging and task storage belong to the caller. */
export interface Scrapper {
  collect(): CitationData | Promise<CitationData>;
  toBib(): string;
}

export default abstract class BaseScraper implements Scrapper {
  protected citation = new CitationData();
  protected readonly metadata: PageMetadata;

  constructor(protected readonly document: ScrapperDocument, protected readonly url: URL) {
    this.metadata = new PageMetadata(document, url);
  }

  abstract collect(): CitationData | Promise<CitationData>;

  toBib(): string {
    return this.citation.toBib();
  }

  getCitation(): CitationData {
    return this.citation;
  }

  protected queryMeta(...names: string[]): string {
    return this.metadata.first(...names);
  }

  protected query(selector: string): Element | null {
    return this.document.querySelector(selector);
  }
}
