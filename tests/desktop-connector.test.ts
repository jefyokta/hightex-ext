import { expect, test } from "bun:test";
import { DesktopConnector } from "../src/connector/desktop-connector";
import { ReferenceLibrary, type LibraryReference } from "../src/connector/library";

const bib = (title = "Reference") => `@article{source,title={${title}},author={Doe, Jane},year={2026}}`;
const token = "a".repeat(64);
const workspace = { id: "first", name: "My workspace" };
const status = (target = workspace) => new Response(JSON.stringify({ app: "hightex", version: 1, state: "ready", workspace: target, token }));
function library() {
  let records: LibraryReference[] | undefined;
  const storage = { read: async () => structuredClone(records), write: async (value: LibraryReference[]) => { records = structuredClone(value); } };
  return { store: new ReferenceLibrary(storage), storage };
}
async function chromeFixture(run: (opened: string[]) => Promise<void>) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "chrome"), data: Record<string, unknown> = {}, opened: string[] = [];
  Object.defineProperty(globalThis, "chrome", { configurable: true, value: {
    runtime: { id: "a".repeat(32) }, tabs: { create: async ({ url }: { url: string }) => { opened.push(url); } },
    storage: { local: { get: async (key: string) => ({ [key]: structuredClone(data[key]) }), set: async (patch: Record<string, unknown>) => { Object.assign(data, structuredClone(patch)); } } },
    alarms: { create: async () => {}, clear: async () => true },
  } });
  try { await run(opened); }
  finally { if (descriptor) Object.defineProperty(globalThis, "chrome", descriptor); else Reflect.deleteProperty(globalThis, "chrome"); }
}

test("one save reaches Desktop and only a matching database receipt marks it saved", async () => chromeFixture(async opened => {
  const { store } = library(), [record] = await store.save({ bibtex: bib() });
  const posts: unknown[] = [];
  const connector = new DesktopConnector(store, (async (url, options) => {
    if (String(url).endsWith("/status")) return status();
    const request = JSON.parse(String(options?.body)); posts.push(request);
    expect((options?.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`);
    return new Response(JSON.stringify({ state: "saved", id: request.id, workspaceId: workspace.id, workspaceName: workspace.name, key: "desktop-key", savedAt: 100 }));
  }) as typeof fetch);
  expect(await connector.save([record.id])).toEqual({ saved: 1, queued: 0, errors: [] });
  expect((await store.all())[0]).toMatchObject({ delivery: "saved", desktopKey: "desktop-key", workspaceId: "first" });
  expect(posts).toHaveLength(1); expect(opened).toEqual([]);
  expect(await connector.save([record.id])).toEqual({ saved: 1, queued: 0, errors: [] });
  expect(posts).toHaveLength(1);
}));

test("a lost acknowledgement retries the durable request ID without duplicating a Desktop save", async () => chromeFixture(async () => {
  const { store, storage } = library(), [record] = await store.save({ bibtex: bib() });
  await store.queue([record.id], workspace);
  const receipts = new Map<string, unknown>(); const ids: string[] = []; let lose = true;
  const transport = (async (url: string | URL | Request, options?: RequestInit) => {
    if (String(url).endsWith("/status")) return status();
    const request = JSON.parse(String(options?.body)); ids.push(request.id);
    if (!receipts.has(request.id)) receipts.set(request.id, { state: "saved", id: request.id, workspaceId: workspace.id, workspaceName: workspace.name, key: "stored", savedAt: 100 });
    if (lose) { lose = false; throw Error("Disconnected after commit"); }
    return new Response(JSON.stringify(receipts.get(request.id)));
  }) as typeof fetch;
  await new DesktopConnector(store, transport).flush();
  expect((await store.all())[0].delivery).toBe("queued");
  const restarted = new ReferenceLibrary(storage);
  await new DesktopConnector(restarted, transport).flush();
  expect((await restarted.all())[0].delivery).toBe("saved");
  expect(ids).toHaveLength(2); expect(ids[0]).toBe(ids[1]); expect(receipts.size).toBe(1);
}));

test("offline saves stay queued across restarts and never silently move into another workspace", async () => chromeFixture(async () => {
  const { store, storage } = library(), [record] = await store.save({ bibtex: bib() });
  await store.queue([record.id], workspace);
  await new DesktopConnector(store, (async () => { throw Error("Offline"); }) as typeof fetch).flush();
  expect((await store.all())[0].delivery).toBe("queued");
  let posts = 0;
  const restarted = new ReferenceLibrary(storage);
  const connector = new DesktopConnector(restarted, (async () => { posts++; return status({ id: "other", name: "Other workspace" }); }) as typeof fetch);
  await connector.flush();
  expect(posts).toBe(1);
  expect((await restarted.all())[0]).toMatchObject({ delivery: "queued", workspaceId: "first" });
}));

test("pending or invalid responses do not claim success, and an edit invalidates an old receipt", async () => chromeFixture(async () => {
  const { store } = library(), [record] = await store.save({ bibtex: bib() });
  await store.queue([record.id], workspace);
  const queued = (await store.all())[0];
  await new DesktopConnector(store, (async (url, options) => String(url).endsWith("/status") ? status()
    : new Response(JSON.stringify({ state: "pending", id: JSON.parse(String(options?.body)).id }), { status: 202 })) as typeof fetch).flush();
  expect((await store.all())[0].delivery).toBe("queued");
  await new DesktopConnector(store, (async url => String(url).endsWith("/status") ? status()
    : new Response(JSON.stringify({ error: "Lengkapi penulis dan tahun" }), { status: 422 })) as typeof fetch).flush();
  expect((await store.all())[0]).toMatchObject({ delivery: "error", deliveryError: "Lengkapi penulis dan tahun" });
  await store.save({ ...record, bibtex: bib("Edited reference") });
  await store.delivery(record.id, queued.requestId!, queued.bibtex, { delivery: "saved", desktopKey: "stale", savedAt: 100 });
  expect((await store.all())[0].delivery).toBe("local");
  expect((await store.all())[0].desktopKey).toBeUndefined();
}));
