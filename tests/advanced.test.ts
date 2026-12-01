import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { ReferenceLibrary, type LibraryReference } from "../src/connector/library";
import { collectScholarResults } from "../src/connector/scholar-dom";
import { getScrapper } from "../src/translator/scrapper/scrapper-map";
import { draftBibtex, emptyDraft, readReferences } from "../src/translator/citation-model";
import { missingFields, citationPreview } from "../src/connector/reference-model";

const bib = (title = "Research source", doi = "10.1234/source") => `@article{source,title={${title}},author={Doe, Jane},year={2026},journal={Research Journal},doi={${doi}}}`;
function fixture() {
  let data: LibraryReference[] | undefined; let fail = false;
  const store = new ReferenceLibrary({ read: async () => structuredClone(data), write: async next => { if (fail) throw Error("Storage quota exceeded"); data = structuredClone(next); } });
  return { store, fail: () => { fail = true; }, read: () => structuredClone(data) };
}

test("structured metadata round-trips all publication fields, people and organizations without abstracts", () => {
  const draft = { ...emptyDraft(), title: "研究 {methods} & 50%", shortTitle: "Short {title}", type: "book" as const,
    authors: [{ firstName: "Jane", lastName: "Doe" }, "Research Group"], editors: [{ firstName: "Ali", lastName: "Putra" }],
    year: "2026", publishedDate: "2026-02-28", accessedDate: "2026-11-30", publication: "Series title", publisher: "Research Press", publisherPlace: "Jakarta",
    volume: "12", issue: "3", pages: "10-24", edition: "2", isbn: "9780123456789", issn: "1234-5678", language: "id",
    doi: "10.1234/book", url: "https://example.org/research?q=a&b=c", notes: "Editorial note {draft} 50%", original: { abstract: "Never retain this abstract" } };
  const serialized = draftBibtex(draft);
  expect(serialized).not.toContain("abstract");
  const parsed = readReferences(serialized)[0];
  expect(parsed).toMatchObject({ title: draft.title, publisher: draft.publisher, publisherPlace: "Jakarta", publishedDate: "2026-02-28", accessedDate: "2026-11-30", notes: draft.notes, edition: "2", isbn: draft.isbn, issn: draft.issn, language: "id", shortTitle: draft.shortTitle, volume: "12", issue: "3", pages: "10-24" });
  expect(parsed.authors).toEqual(draft.authors); expect(parsed.editors).toEqual(draft.editors);
  expect(missingFields(parsed)).toEqual([]);
  expect(missingFields({ ...emptyDraft(), authors: [{ firstName: "", lastName: "" }] })).toContain("penulis / editor");
  expect(() => draftBibtex({ ...draft, publishedDate: "2026-02-30" })).toThrow("Tanggal");
  for (const style of ["apa", "harvard1", "vancouver"] as const) expect(citationPreview(parsed, style).bibliography.length).toBeGreaterThan(10);
});

test("local library imports multiple references atomically and reuses DOI duplicates without overwriting edits", async () => {
  const { store } = fixture();
  const imported = await store.save({ bibtex: `${bib()}\n${bib("Second source", "10.1234/second")}`, collection: "Thesis", tags: ["method", "method"], starred: true });
  expect(imported).toHaveLength(2); expect(imported[0].tags).toEqual(["method"]);
  const edited = await store.save({ ...imported[0], bibtex: bib("Edited title"), tags: ["reviewed"] });
  expect(edited[0].id).toBe(imported[0].id);
  const reused = await store.save({ bibtex: bib("Thin publisher metadata") });
  expect(reused[0].id).toBe(imported[0].id); expect(reused[0].bibtex).toContain("Edited title");
  expect((await store.all()).length).toBe(2);
  await expect(store.save({ bibtex: `${bib("New", "10.1234/new")}\n@book{bad,author={Writer},year={2026}}` })).rejects.toThrow();
  expect((await store.all()).length).toBe(2);
});

test("library serializes concurrent imports, preserves records on storage failure and validates persisted data", async () => {
  const state = fixture();
  await Promise.all([state.store.save({ bibtex: bib() }), state.store.save({ bibtex: bib() })]);
  expect(await state.store.all()).toHaveLength(1);
  const before = state.read(); state.fail();
  await expect(state.store.remove([before![0].id])).rejects.toThrow("Storage quota exceeded");
  expect(state.read()).toEqual(before);
  await expect(state.store.save({ bibtex: bib(), id: "deleted" })).rejects.toThrow("dihapus");
  await expect(state.store.save({ bibtex: bib("new", "10.1234/new"), tags: [123] })).rejects.toThrow("tag");
  const malformed = new ReferenceLibrary({ read: async () => [{ id: "bad", bibtex: bib(), tags: [] }], write: async () => {} });
  await expect(malformed.all()).rejects.toThrow("Data asli");
});

test("Scholar captures result cards, citation-only sources, links and author-profile rows without treating cited counts as dates", () => {
  const { document } = parseHTML(`<html lang="id"><body>
    <div class="gs_r gs_or" data-cid="first"><h3 class="gs_rt"><a href="https://publisher.example/first">First paper</a></h3><div class="gs_a">J Doe, A Smith - Design Journal, 2025 - publisher</div><div class="gs_fl"><a href="/scholar?cites=123">Cited by 1999</a><a href="/scholar?cluster=234">All versions</a></div></div>
    <div class="gs_r gs_or" data-cid="citation"><h3 class="gs_rt">[CITATION] Unlinked paper</h3><div class="gs_a">Research Group - Unknown Journal</div></div>
    <table><tr class="gsc_a_tr"><td class="gsc_a_t"><a class="gsc_a_at" href="/citations?view_op=view_citation&citation_for_view=abc">Profile paper</a><div class="gs_gray">Writer, Editor</div><div class="gs_gray">Example Journal</div></td><td class="gsc_a_y">2024</td></tr></table>
    </body></html>`);
  const results = collectScholarResults(document as unknown as Document, "https://scholar.google.com/scholar?q=design");
  expect(results).toHaveLength(3);
  expect(results[0].reference).toMatchObject({ title: "First paper", year: "2025", publication: "Design Journal", authors: ["J Doe", "A Smith"] });
  expect(results[0].citedByUrl).toContain("cites=123"); expect(results[0].versionsUrl).toContain("cluster=234");
  expect(results[1].reference).toMatchObject({ title: "Unlinked paper", year: "" });
  expect(results[1].reference.url).toContain("hightex_result=citation");
  expect(results[2]).toMatchObject({ source: "profile", reference: { title: "Profile paper", year: "2024", publication: "Example Journal" } });
});

test("JSON-LD resolves graph authors, journal/issue/volume and DOI PropertyValue on the actual source", async () => {
  const graph = { "@graph": [{ "@id": "#recommendation", "@type": "ScholarlyArticle", url: "https://example.org/other", headline: "Wrong recommended paper" },
    { "@id": "#article", "@type": "ScholarlyArticle", url: "https://example.org/source#article", headline: "Actual publication", author: { "@id": "#author" }, isPartOf: { "@id": "#issue" }, identifier: { "@type": "PropertyValue", propertyID: "DOI", value: "10.1234/source" }, datePublished: "2025-03-10" },
    { "@id": "#author", "@type": "Person", givenName: "Jane", familyName: "Doe" },
    { "@id": "#issue", "@type": "PublicationIssue", issueNumber: 3, isPartOf: { "@id": "#volume" } },
    { "@id": "#volume", "@type": "PublicationVolume", volumeNumber: 12, isPartOf: { "@id": "#journal" } },
    { "@id": "#journal", "@type": "Periodical", name: "Actual Journal" }] };
  const { document } = parseHTML(`<html><head><script type="application/ld+json">${JSON.stringify(graph)}</script></head></html>`);
  const result = (await getScrapper(document as unknown as Document, new URL("https://example.org/source")).collect()).reference;
  expect(result).toMatchObject({ title: "Actual publication", doi: "10.1234/source", publication: "Actual Journal", volume: "12", issue: "3", year: "2025", publishedDate: "2025-03-10", authors: [{ firstName: "Jane", lastName: "Doe" }] });
});

test("Scholar/DOI network adapters bound destinations, report HTTP errors and cap response bytes", async () => {
  const { fetchScholarBibtex, fetchDoiBibtex } = await import("../src/connector/reference-network");
  const original = globalThis.fetch; const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => { calls.push(String(input)); return new Response(bib(), { status: 200 }); }) as typeof fetch;
  try {
    expect(await fetchScholarBibtex("https://scholar.googleusercontent.com/scholar.bib?q=source")).toContain("Research source");
    await expect(fetchScholarBibtex("https://attacker.example/scholar.bib")).rejects.toThrow("diizinkan");
    await expect(fetchScholarBibtex("https://scholar.google.com:444/scholar.bib")).rejects.toThrow("diizinkan");
    expect(calls.length).toBe(1);
    expect((await fetchDoiBibtex("https://doi.org/10.1234/source")).doi).toBe("10.1234/source");
    await expect(fetchDoiBibtex("javascript:alert(1)")).rejects.toThrow("DOI");
    globalThis.fetch = (async () => new Response("Rate limited", { status: 429 })) as typeof fetch;
    await expect(fetchScholarBibtex("https://scholar.google.com/scholar.bib?q=source")).rejects.toThrow("429");
    globalThis.fetch = (async () => { const response = new Response("Login"); Object.defineProperty(response, "url", { value: "https://accounts.google.com/login" }); return response; }) as typeof fetch;
    await expect(fetchScholarBibtex("https://scholar.google.com/scholar.bib?q=source")).rejects.toThrow("verifikasi");
    globalThis.fetch = (async () => new Response("a".repeat(500001))) as typeof fetch;
    await expect(fetchDoiBibtex("10.1234/source")).rejects.toThrow("500 KB");
  } finally { globalThis.fetch = original; }
});

test("background command owner separates extension privileges from Scholar page capture", async () => {
  const { handleConnectorMessage: handle } = await import("../src/connector/connector-handlers");
  const desktop = { save: async () => ({ saved: 0, queued: 0, errors: [] }), status: async () => ({ state: "offline" as const, workspace: null }) };
  const handleConnectorMessage = (library: Parameters<typeof handle>[0], message: Record<string, unknown>, sender: chrome.runtime.MessageSender) => handle(library, message, sender, desktop);
  const original = Object.getOwnPropertyDescriptor(globalThis, "chrome");
  Object.defineProperty(globalThis, "chrome", { configurable: true, value: { runtime: { id: "fixture", getURL: (value: string) => `chrome-extension://fixture/${value}` } } });
  const { store } = fixture();
  const internal = { id: "fixture", url: "chrome-extension://fixture/index.html" };
  const scholar = { id: "fixture", url: "https://scholar.google.com/scholar?q=source", tab: { id: 7 } } as chrome.runtime.MessageSender;
  try {
    await expect(handleConnectorMessage(store, { action: "connector:library:list" }, { id: "other", url: internal.url })).rejects.toThrow("Permintaan");
    await expect(handleConnectorMessage(store, { action: "connector:library:list" }, scholar)).rejects.toThrow("workspace extension");
    await expect(handleConnectorMessage(store, { action: "connector:library:remove", data: [] }, { id: "fixture", url: "https://attacker.example" })).rejects.toThrow("Permintaan");
    expect(await handleConnectorMessage(store, { action: "connector:library:list" }, internal)).toEqual([]);
    await expect(handleConnectorMessage(store, { action: "connector:scholar-capture", references: [] }, scholar)).rejects.toThrow("1 sampai 200");
    await expect(handleConnectorMessage(store, { action: "connector:scholar-bibtex", url: "https://scholar.google.com/scholar.bib" }, internal)).rejects.toThrow("harus berasal");
  } finally { if (original) Object.defineProperty(globalThis, "chrome", original); else Reflect.deleteProperty(globalThis, "chrome"); }
});

test("editor session validates stored fields and preserves an unfinished date with its bibliography", async () => {
  const { readSnapshot } = await import("../src/connector/editor-session");
  const fields = { ...emptyDraft(), title: "Draft title", publishedDate: "2026-04-" };
  expect(readSnapshot({ bibtex: bib(), fields, dirty: true, meta: { collection: "Thesis", tags: "review" } })?.fields?.publishedDate).toBe("2026-04-");
  expect(readSnapshot({ bibtex: bib(), fields: { ...fields, title: {} }, dirty: true })?.fields).toBeUndefined();
  expect(readSnapshot({ bibtex: {}, dirty: true })).toBeNull();
  expect(readSnapshot({ bibtex: bib(), dirty: false })).toBeNull();
});
