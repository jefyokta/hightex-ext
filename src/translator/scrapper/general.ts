import BaseScraper from "./base-scrapper";
import CitationData from "./citation-data";
import { LinkedData } from "./linked-data";
import { authorNames, cleanText } from "./page-metadata";

/** Shared metadata fallback. Site translators override only the fields they own. */
export default class GeneralScraper extends BaseScraper {
  protected schema!: LinkedData;

  collect(): CitationData | Promise<CitationData> {
    this.citation = new CitationData({ url: this.metadata.sourceUrl });
    this.schema = new LinkedData(this.document, this.metadata.sourceUrl);
    this.extractTitle();
    this.extractAuthors();
    this.extractDate();
    this.extractPublication();
    this.extractIdentifiers();
    return this.citation;
  }

  protected extractTitle(): void {
    this.citation.reference.title = this.queryMeta("citation_title", "dc.title", "dcterms.title", "og:title", "twitter:title")
      || cleanText(this.schema.node.headline) || cleanText(this.schema.node.name) || cleanText(this.document.title)
      || [...this.document.querySelectorAll("h1")].map(heading => cleanText(heading.textContent)).find(Boolean)
      || this.metadata.sourceUrl;
    this.citation.reference.shortTitle = this.queryMeta("citation_short_title");
  }

  protected extractAuthors(): void {
    const authors = [
      authorNames(this.metadata.all("citation_author")),
      authorNames(this.metadata.all("dc.creator", "dc.creator.personalname", "dcterms.creator")),
      this.schema.names(this.schema.node.author),
      authorNames(this.queryMeta("author", "article:author")),
    ].find(names => names.length) ?? [];
    this.citation.reference.authors = authors;
    this.citation.reference.editors = this.schema.names(this.schema.node.editor);
  }

  protected extractDate(): void {
    const date = this.metadata.all("citation_publication_date", "citation_date", "dc.date", "dcterms.issued", "prism.publicationdate", "article:published_time")
      .concat(cleanText(this.schema.node.datePublished)).find(value => /\b([12]\d{3})\b/.test(value)) || "";
    const year = date.match(/\b([12]\d{3})\b/)?.[1] ?? "";
    let publishedDate = date.match(/^\d{4}(?:[-/]\d{2})?(?:[-/]\d{2})?/)?.[0].replace(/\//g, "-") || "";
    const [dateYear, month, day] = publishedDate.split("-").map(Number);
    if (publishedDate && (dateYear !== Number(year) || (month !== undefined && (month < 1 || month > 12))
      || (day !== undefined && (day < 1 || day > new Date(dateYear, month, 0).getDate())))) publishedDate = year;
    Object.assign(this.citation.reference, { year, publishedDate });
  }

  protected extractPublication(): void {
    const node = this.schema.node, parts = this.schema.publicationParts();
    const publication = parts.find(part => ["Periodical", "Book", "CreativeWorkSeries"].includes(cleanText(part["@type"])))
      ?? parts.find(part => cleanText(part.name));
    const journal = this.queryMeta("citation_journal_title", "prism.publicationname");
    const conference = this.queryMeta("citation_conference_title");
    const pageStart = this.queryMeta("citation_firstpage") || cleanText(node.pageStart);
    const pageEnd = this.queryMeta("citation_lastpage") || cleanText(node.pageEnd);
    Object.assign(this.citation.reference, {
      type: journal ? "article-journal" : conference ? "paper-conference" : this.schema.type,
      publication: journal || conference || this.schema.name(publication) || this.queryMeta("og:site_name"),
      publisher: this.queryMeta("citation_publisher", "dc.publisher") || this.schema.name(node.publisher),
      publisherPlace: this.queryMeta("citation_publisher_location", "dc.coverage.spatial"),
      edition: this.queryMeta("citation_edition") || cleanText(node.bookEdition),
      volume: this.queryMeta("citation_volume", "prism.volume") || cleanText(node.volumeNumber) || parts.map(part => cleanText(part.volumeNumber)).find(Boolean) || "",
      issue: this.queryMeta("citation_issue", "prism.number") || cleanText(node.issueNumber) || parts.map(part => cleanText(part.issueNumber)).find(Boolean) || "",
      pages: cleanText(node.pagination) || [pageStart, pageEnd].filter(Boolean).join("--"),
      language: this.queryMeta("citation_language", "dc.language") || cleanText(node.inLanguage) || cleanText(this.document.documentElement?.lang),
    });
  }

  protected extractIdentifiers(): void {
    const node = this.schema.node;
    const identifiers = [this.queryMeta("citation_doi", "prism.doi", "dc.identifier"),
      ...(Array.isArray(node.identifier) ? node.identifier : [node.identifier]), node.sameAs];
    const doi = identifiers.map(value => value && typeof value === "object" ? cleanText((value as Record<string, unknown>).value) : cleanText(value))
      .map(value => value.replace(/^doi:\s*/i, "")).find(value => /^(?:https?:\/\/(?:dx\.)?doi.org\/)?10\.\d{4,9}\//i.test(value)) || "";
    Object.assign(this.citation.reference, {
      doi, isbn: this.queryMeta("citation_isbn") || cleanText(node.isbn), issn: this.queryMeta("citation_issn", "prism.issn"),
    });
  }
}
