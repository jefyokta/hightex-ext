import type { ExternalReference } from "../../../shared/external-reference";
import { authorNames, cleanText, httpUrl } from "./page-metadata";

type SchemaNode = Record<string, unknown>;
const schemaTypes: Record<string, ExternalReference["type"]> = {
  ScholarlyArticle: "article-journal", MedicalScholarlyArticle: "article-journal", Article: "webpage", NewsArticle: "webpage",
  BlogPosting: "webpage", Book: "book", Chapter: "chapter", Thesis: "thesis", Report: "report", Dataset: "dataset", WebPage: "webpage",
};

/** Owns bounded JSON-LD traversal, graph references and selection of this page's source. */
export class LinkedData {
  private readonly graph = new Map<string, SchemaNode>();
  private readonly candidates: { node: SchemaNode; type: ExternalReference["type"] }[] = [];
  private visited = 0;
  readonly node: SchemaNode;
  readonly type: ExternalReference["type"];

  constructor(document: Document, private readonly sourceUrl: string) {
    for (const script of [...document.querySelectorAll('script[type="application/ld+json"]')].slice(0, 30)) {
      if ((script.textContent?.length ?? 0) > 200000) continue;
      try { this.visit(JSON.parse(script.textContent || "")); }
      catch { /* Malformed JSON-LD must not hide the page's other metadata. */ }
    }
    const selected = this.candidates.map(candidate => ({ ...candidate, score: this.score(candidate) }))
      .sort((left, right) => right.score - left.score)[0];
    this.node = selected?.node ?? {};
    this.type = selected?.type ?? "webpage";
  }

  resolve(value: unknown): unknown {
    if (value && typeof value === "object" && "@id" in value && this.graph.has(String(value["@id"])))
      return { ...this.graph.get(String(value["@id"])), ...value };
    return value;
  }

  name(value: unknown): string {
    const resolved = this.resolve(value);
    return cleanText(resolved && typeof resolved === "object" ? (resolved as SchemaNode).name : resolved);
  }

  names(value: unknown) {
    const values = Array.isArray(value) ? value : value ? [value] : [];
    return authorNames(values.map(name => this.resolve(name)));
  }

  publicationParts(): SchemaNode[] {
    const parts: SchemaNode[] = [];
    let part = this.resolve(this.node.isPartOf);
    while (part && typeof part === "object" && parts.length < 6) {
      parts.push(part as SchemaNode);
      part = this.resolve((part as SchemaNode).isPartOf);
    }
    return parts;
  }

  private visit(value: unknown, depth = 0): void {
    if (++this.visited > 500 || depth > 8 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach(node => this.visit(node, depth + 1));
      return;
    }
    const node = value as SchemaNode;
    if (typeof node["@id"] === "string") this.graph.set(node["@id"], node);
    const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
    const type = types.map(value => schemaTypes[cleanText(value).replace(/^https?:\/\/schema.org\//, "")]).find(Boolean);
    if (type) this.candidates.push({ node, type });
    for (const key of ["@graph", "mainEntity"]) if (node[key]) this.visit(node[key], depth + 1);
  }

  private sourceKey(value: unknown): string {
    const parsed = httpUrl(value, this.sourceUrl);
    if (!parsed) return "";
    const url = new URL(parsed);
    url.hash = "";
    return url.href.replace(/\/$/, "");
  }

  private score(candidate: { node: SchemaNode; type: ExternalReference["type"] }): number {
    const main = candidate.node.mainEntityOfPage;
    const mainUrl = typeof main === "object" && main ? (main as SchemaNode)["@id"] : main;
    const explicit = candidate.node.url || mainUrl;
    const matches = this.sourceKey(explicit || candidate.node["@id"]) === this.sourceKey(this.sourceUrl);
    return (matches ? explicit ? 20 : 5 : 0) + (candidate.type !== "webpage" ? 3 : 0) + (candidate.node.headline ? 2 : 0);
  }
}
