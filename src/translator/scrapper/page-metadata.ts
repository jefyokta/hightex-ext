import type { ExternalReferenceName } from "../../../shared/external-reference";

export function cleanText(value: unknown, limit = 3000): string {
  const text = typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim()
    : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  return text.length <= limit ? text : "";
}

export function httpUrl(value: unknown, base: string): string {
  if (!cleanText(value)) return "";
  try {
    const url = new URL(cleanText(value), base);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

export function authorNames(value: unknown): ExternalReferenceName[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values.map((name): ExternalReferenceName => {
    if (name && typeof name === "object") {
      const node = name as Record<string, unknown>;
      const firstName = cleanText(node.givenName), lastName = cleanText(node.familyName);
      return firstName || lastName ? { firstName, lastName } : cleanText(node.name);
    }
    const text = cleanText(name), comma = text.indexOf(",");
    return comma > 0 ? { lastName: text.slice(0, comma).trim(), firstName: text.slice(comma + 1).trim() } : text;
  }).filter(name => typeof name !== "string" || Boolean(name));
}

/** Read the live DOM once; field precedence and case-insensitivity are shared by site scrapers. */
export class PageMetadata {
  private readonly values = new Map<string, string[]>();
  readonly sourceUrl: string;

  constructor(document: Document, url: URL) {
    this.sourceUrl = httpUrl(document.querySelector('link[rel="canonical"]')?.getAttribute("href"), url.href) || httpUrl(url.href, url.href);
    for (const element of document.querySelectorAll("meta[name], meta[property]")) {
      const key = (element.getAttribute("name") || element.getAttribute("property") || "").trim().toLowerCase();
      const value = cleanText(element.getAttribute("content"));
      if (value) this.values.set(key, [...(this.values.get(key) ?? []), value]);
    }
  }

  all(...keys: string[]): string[] {
    return keys.flatMap(key => this.values.get(key.toLowerCase()) ?? []);
  }

  first(...keys: string[]): string {
    return this.all(...keys)[0] || "";
  }
}
