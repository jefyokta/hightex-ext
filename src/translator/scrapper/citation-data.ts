import { CiteUtils } from "bibtex.js";
import type { ExternalReferenceName } from "../../../shared/external-reference";
import { draftBibtex, draftToCsl, emptyDraft, readReferences, type ReferenceDraft } from "../citation-model";

/** Shared citation model for translators, editing, import and Desktop delivery. */
export class CitationData {
  readonly reference: ReferenceDraft;

  constructor(reference: Partial<ReferenceDraft> = {}) {
    this.reference = { ...emptyDraft(), ...reference };
  }

  addAuthor(name: ExternalReferenceName): void {
    if (typeof name !== "string" || name.trim()) this.reference.authors.push(name);
  }

  toBib(): string {
    return draftBibtex(this.reference);
  }

  static parse(bibtex: string): CiteUtils {
    const drafts = readReferences(bibtex);
    if (drafts.length !== 1) throw Error("Masukkan satu referensi BibTeX yang valid per kiriman.");
    return new CiteUtils(draftToCsl(drafts[0]));
  }
}

export default CitationData;
