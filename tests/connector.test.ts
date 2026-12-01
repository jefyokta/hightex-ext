import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { translate } from "../src/translator/scrapper";
import { getScrapper } from "../src/translator/scrapper/scrapper-map";
import GeneralScraper from "../src/translator/scrapper/general";
import { IEEEScrapper } from "../src/translator/ieee/scrapper";
import { ScienceDirectScrapper } from "../src/translator/sciencedirect/scrapper";
import { CitationData } from "../src/translator/scrapper/citation-data";
import { externalReferenceLink, parseExternalReferenceLink, validateExternalReference } from "../shared/external-reference";
import { TaskManager } from "../src/connector/task-manager";
import { captureTab } from "../src/connector/capture-service";
import { readReferences } from "../src/translator/citation-model";

const capture = async (html: string, url = "https://example.org/research") => {
  const { document } = parseHTML(`<html><head>${html}</head><body></body></html>`);
  return (await getScrapper(document as unknown as Document, new URL(url)).collect()).reference;
};

test("the active translator registry selects site scrapers and the shared general fallback", async () => {
  const { document } = parseHTML('<html><head><title>General fallback</title></head><body></body></html>');
  const doc = document as unknown as Document;
  expect(getScrapper(doc, new URL("https://example.org/"))).toBeInstanceOf(GeneralScraper);
  expect(getScrapper(doc, new URL("https://ieeexplore.ieee.org/"))).toBeInstanceOf(IEEEScrapper);
  expect(getScrapper(doc, new URL("https://www.sciencedirect.com/"))).toBeInstanceOf(ScienceDirectScrapper);
  expect((await getScrapper(doc, new URL("https://ieeexplore.ieee.org/search")).collect()).reference.title).toBe("General fallback");
});

test("IEEE uses native BibTeX and retains rendered-page fallback when export fails", async () => {
  const original = globalThis.fetch;
  const calls: { url: string; options?: RequestInit }[] = [];
  const native = '@article{native,title={Native IEEE source},author={Doe, Jane},year={2025},volume={12},number={3},pages={10--24},doi={10.1234/ieee}}';
  globalThis.fetch = (async (url: URL | RequestInfo, options?: RequestInit) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify({ data: native }), { status: 200 });
  }) as typeof fetch;
  try {
    const { document: publisher } = parseHTML('<html><head><title>IEEE</title></head><body></body></html>');
    expect(CitationData.parse(await translate(publisher as unknown as Document, "https://ieeexplore.ieee.org/document/123456")).getTitle()).toBe("Native IEEE source");
    const result = await capture('<title>Tab fallback</title><div class="document-title"><span>Rendered IEEE source</span></div>', "https://ieeexplore.ieee.org/document/123456");
    expect(result).toMatchObject({ title: "Native IEEE source", volume: "12", issue: "3", pages: "10-24", year: "2025" });
    expect(calls[0].url).toBe("https://ieeexplore.ieee.org/rest/search/citation/format");
    expect(JSON.parse(String(calls[0].options?.body)).recordIds).toEqual(["123456"]);
    expect(calls[0].options?.credentials).toBe("include");
    globalThis.fetch = (async () => new Response("Verification required", { status: 403 })) as typeof fetch;
    const fallback = await capture('<title>Tab fallback</title><div class="document-title"><span>Rendered IEEE source</span></div>', "https://ieeexplore.ieee.org/abstract/document/123456");
    expect(fallback).toMatchObject({ title: "Rendered IEEE source", year: "", authors: [] });
    expect(() => new CitationData(fallback).toBib()).not.toThrow();
    expect(IEEEScrapper.getDocumentId(new URL("https://ieeexplore.ieee.org/search"))).toBeUndefined();
  } finally { globalThis.fetch = original; }
});

test("ScienceDirect fills missing authors and preserves source metadata when names are already available", async () => {
  const html = '<title>ScienceDirect source</title><div class="author-group"><a class="author"><span class="given-name">Jane</span><span class="surname">Doe</span></a></div>';
  expect((await capture(html, "https://www.sciencedirect.com/science/article/pii/example")).authors).toEqual([{ firstName: "Jane", lastName: "Doe" }]);
  expect((await capture('<meta name="citation_author" content="Research Group">' + html, "https://www.sciencedirect.com/science/article/pii/example")).authors).toEqual(["Research Group"]);
});

test("Highwire/Dublin Core metadata preserves real authors, page range and date", async () => {
  const reference = await capture(`<title>Wrong tab title</title><meta name="citation_title" content="研究 &amp; testing">
    <meta name="citation_author" content="Doe, Jane"><meta name="citation_author" content="Research Group">
    <meta name="citation_journal_title" content="Research Journal"><meta name="citation_publication_date" content="2026/04/05">
    <meta name="citation_firstpage" content="10"><meta name="citation_lastpage" content="24"><meta name="citation_doi" content="10.1234/example">`);
  expect(reference).toMatchObject({ title: "研究 & testing", year: "2026", pages: "10--24", type: "article-journal", doi: "10.1234/example" });
  expect(reference.authors).toEqual([{ lastName: "Doe", firstName: "Jane" }, "Research Group"]);
  const dc = await capture('<meta name="DC.Title" content="DC source"><meta name="DC.Creator" content="Author"><meta name="DCTERMS.Issued" content="2024-02-01">');
  expect(dc).toMatchObject({ title: "DC source", authors: ["Author"], year: "2024" });
});

test("JSON-LD supports graph, structured names and numeric pages while ignoring malformed blocks", async () => {
  const reference = await capture(`<script type="application/ld+json">invalid</script><script type="application/ld+json">${JSON.stringify({
    "@graph": [{ "@type": "WebSite", name: "Wrong website title" }, { "@type": "ScholarlyArticle", url: "https://example.org/research",
      headline: "Actual source", author: [{ "@type": "Person", givenName: "Jane", familyName: "Doe" }, { "@type": "Organization", name: "Research Group" }],
      datePublished: "2025-10-01", pageStart: 12, pageEnd: 20, publisher: { name: "Publisher" } }],
  })}</script>`);
  expect(reference).toMatchObject({ title: "Actual source", year: "2025", pages: "12--20", publisher: "Publisher", type: "article-journal" });
  expect(reference.authors).toEqual([{ firstName: "Jane", lastName: "Doe" }, "Research Group"]);
});

test("fallback never invents authors or publication years, and unsafe canonical URLs are ignored", async () => {
  const reference = await capture('<title>Plain page</title><link rel="canonical" href="javascript:alert(1)">');
  expect(reference.title).toBe("Plain page");
  expect(reference.year).toBe("");
  expect(reference.authors).toEqual([]);
  // Invalid publisher metadata must not turn a valid source page into an unsafe link.
  expect(reference.url).toBe("https://example.org/research");
});

test("title fallback reaches document title, heading and URL despite empty or malformed metadata", async () => {
  const cases = [
    ['<title>  Document   title </title><meta name="citation_title" content="   "><script type="application/ld+json">{"@type":"Article","headline":{}}</script>', "Document title"],
    ['<title>   </title><h1> </h1><h1>Heading fallback</h1>', "Heading fallback"],
    ['<meta name="citation_title" content=""><script type="application/ld+json">broken</script>', "https://example.org/research"],
    [`<title>Document fallback</title><meta name="citation_title" content="${"x".repeat(3001)}">`, "Document fallback"],
  ];
  for (const [html, title] of cases) {
    const reference = await capture(html);
    expect(validateExternalReference(reference).title).toBe(title);
    expect(CitationData.parse(new CitationData(reference).toBib()).getTitle()).toBe(title);
  }
});

test("bad optional metadata preserves title, authors, DOI and usable publication year", async () => {
  const reference = await capture(`<title>Useful source</title><meta name="citation_author" content="Doe, Jane">
    <meta name="citation_publication_date" content="2026-02-30"><meta name="citation_doi" content="10.1234/source">
    <meta name="citation_publisher" content="${"x".repeat(3001)}">`);
  expect(reference).toMatchObject({ title: "Useful source", authors: [{ firstName: "Jane", lastName: "Doe" }], doi: "10.1234/source", year: "2026", publishedDate: "2026", publisher: "" });
  expect(CitationData.parse(new CitationData(reference).toBib()).getTitle()).toBe("Useful source");
  const many = await capture('<title>Many authors</title>' + Array.from({ length: 45 }, (_, index) => `<meta name="citation_author" content="Author ${index}">`).join(""));
  expect(many.authors).toHaveLength(45);
  expect(readReferences(new CitationData(many).toBib())[0].authors).toHaveLength(45);
  const schemaDate = await capture('<title>Schema date</title><meta name="citation_date" content="n.d."><script type="application/ld+json">{"@type":"Article","datePublished":"2025-12-10"}</script>');
  expect(schemaDate).toMatchObject({ year: "2025", publishedDate: "2025-12-10" });
});

test("capture service recovers blocked injection with tab title or URL as a completed editable task", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "chrome");
  const stored: Record<string, unknown> = {};
  Object.defineProperty(globalThis, "chrome", { configurable: true, value: {
    scripting: { executeScript: async () => { throw Error("Cannot access page"); } },
    storage: { local: { get: async (key: string) => ({ [key]: structuredClone(stored[key]) }),
      set: async (patch: Record<string, unknown>) => { Object.assign(stored, structuredClone(patch)); } } },
  } });
  try {
    for (const title of ["Tab fallback", "   "]) {
      await captureTab({ id: 3, title, url: "https://example.org/blocked" } as chrome.tabs.Tab);
      const task = (await TaskManager.get())!;
      expect(task.status).toBe("done");
      expect(task.error).toBe("");
      expect(task.warning).toContain("tab");
      expect(CitationData.parse(task.bibtex).getTitle()).toBe(title.trim() || "https://example.org/blocked");
    }
  } finally {
    if (original) Object.defineProperty(globalThis, "chrome", original);
    else Reflect.deleteProperty(globalThis, "chrome");
  }
});

test("capture keeps the translator's complete BibTeX instead of applying legacy URL metadata limits", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "chrome");
  const stored: Record<string, unknown> = {};
  const authors = Array.from({ length: 45 }, (_, index) => `Writer${index}, Person`).join(" and ");
  const bibtex = `@article{large,title={Full publisher export},author={${authors}},year={2026},journal={Research Journal},volume={12}}`;
  Object.defineProperty(globalThis, "chrome", { configurable: true, value: {
    scripting: { executeScript: async ({ files }: { files?: string[] }) => files ? [{}] : [{ result: bibtex }] },
    storage: { local: { get: async (key: string) => ({ [key]: structuredClone(stored[key]) }),
      set: async (patch: Record<string, unknown>) => { Object.assign(stored, structuredClone(patch)); } } },
  } });
  try {
    await captureTab({ id: 3, title: "Tab", url: "https://example.org/research" } as chrome.tabs.Tab);
    const task = (await TaskManager.get())!;
    expect(task.status).toBe("done");
    expect(task.bibtex).toBe(bibtex);
    expect(readReferences(task.bibtex)[0]).toMatchObject({ title: "Full publisher export", publication: "Research Journal", volume: "12" });
    expect(readReferences(task.bibtex)[0].authors).toHaveLength(45);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "chrome", descriptor);
    else Reflect.deleteProperty(globalThis, "chrome");
  }
});

test("BibTeX preview round-trips Unicode, literal organization names, braces and special characters", () => {
  const reference = validateExternalReference({ title: "研究 {draft} 50% A & B", url: "https://example.org?a=1&b=2", year: "2026", authors: ["Research Group"] });
  const bib = new CitationData(reference).toBib();
  const cite = CitationData.parse(bib);
  expect(cite.getTitle()).toBe(reference.title);
  expect(bib).toContain("author = {{Research Group}}");
  expect(() => CitationData.parse(`${bib}\n${bib}`)).toThrow("satu");
  const payload = { format: "bibtex" as const, bibtex: bib };
  expect(parseExternalReferenceLink(externalReferenceLink(payload))).toEqual(payload);
});

test("tasks retain draft edits, reject stale completion and dispose change listeners", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "chrome");
  const listeners = new Set<(changes: Record<string, chrome.storage.StorageChange>, area: string) => void>();
  const stored: Record<string, unknown> = {};
  Object.defineProperty(globalThis, "chrome", { configurable: true, value: {
    storage: {
      local: { get: async (key: string) => ({ [key]: structuredClone(stored[key]) }), set: async (patch: Record<string, unknown>) => {
        Object.assign(stored, structuredClone(patch));
        for (const [key, newValue] of Object.entries(patch)) listeners.forEach(listener => listener({ [key]: { newValue } }, "local"));
      } },
      onChanged: { addListener: (listener: typeof listeners extends Set<infer L> ? L : never) => listeners.add(listener),
        removeListener: (listener: typeof listeners extends Set<infer L> ? L : never) => listeners.delete(listener) },
    },
  } });
  try {
    const off = TaskManager.watch(() => {});
    const first = await TaskManager.begin(1, "https://example.org/one");
    const second = await TaskManager.begin(2, "https://example.org/two");
    await TaskManager.finish({ ...first, status: "done", bibtex: "Stale result" });
    expect((await TaskManager.get())?.id).toBe(second.id);
    await TaskManager.finish({ ...second, status: "done", bibtex: "Original" });
    await TaskManager.edit(second.id, "Edited draft");
    expect((await TaskManager.get())?.bibtex).toBe("Edited draft");
    await TaskManager.edit(first.id, "Stale edit");
    expect((await TaskManager.get())?.bibtex).toBe("Edited draft");
    expect(listeners.size).toBe(1);
    off();
    expect(listeners.size).toBe(0);
  } finally {
    if (original) Object.defineProperty(globalThis, "chrome", original);
    else Reflect.deleteProperty(globalThis, "chrome");
  }
});
