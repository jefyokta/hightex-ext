import GeneralScraper from "../scrapper/general";
import { authorNames, cleanText } from "../scrapper/page-metadata";

export class ScienceDirectScrapper extends GeneralScraper {
  protected override extractAuthors(): void {
    super.extractAuthors();
    if (this.citation.reference.authors.length) return;
    const authors = [...this.document.querySelectorAll('.author-group .author')].map(author => ({
      givenName: cleanText(author.querySelector(".given-name")?.textContent, 300),
      familyName: cleanText(author.querySelector(".surname, .sure-name")?.textContent, 300),
    }));
    this.citation.reference.authors = authorNames(authors);
  }
}
