# Connector architecture

The extension UI and Chrome orchestration are under `src/connector`; extraction
is owned by the existing `src/translator` registry and scraper classes. Desktop
remains a separate project. Historical cloud UI and background entries remain
excluded from the connector build.

## Ownership

| Owner | Responsibility |
| --- | --- |
| `background.ts` | Service-worker lifecycle, context menus, Chrome message registration. |
| `connector-handlers.ts` | Validate message origin and route typed use cases. Only extension pages can edit/delete the browser library; Scholar content pages can submit explicitly captured references. |
| `reference-network.ts` | Scholar/Crossref URL validation, credentials, timeouts, redirect checks, bounded response reads. It never persists or renders results. |
| `capture-service.ts` | Inject `translator.js` into the live page, invoke its translator entry, validate the returned data and recover with tab title/URL when access is unavailable. |
| `translator/scrapper/scrapper-map.ts` | Select IEEE or ScienceDirect by source origin, otherwise GeneralScraper. |
| `translator/scrapper/general.ts`, `page-metadata.ts`, `linked-data.ts` | General extraction, one case-insensitive metadata reader and bounded JSON-LD graph resolution. Site scrapers override only their specific extraction behavior. |
| `capture-client.ts` | Renderer capture request. Capture-task writes stay in the service worker. |
| `scholar-dom.ts`, `scholar.ts` | Pure result/profile extraction and idempotent in-page controls. No automatic crawling, bulk citation downloads or anti-bot bypass. |
| `translator/citation-model.ts`, `translator/scrapper/citation-data.ts`, `translator/serialization.ts` | One draft/CSL/BibTeX model for capture, edit, import and handoff. Structured names, dates and Unicode escaping are shared. Abstracts/attachments are excluded. |
| `connector/reference-model.ts` | UI labels, missing-field hints and citation previews. It does not extract pages or parse BibTeX. |
| `desktop-connector.ts` | Worker-owned Desktop discovery, queued delivery, retry and confirmed database receipts. |
| `desktop-client.ts`, `use-desktop-connection.ts` | Typed popup messaging and connection subscription lifecycle. |
| `library.ts` | Browser delivery history/cache. The worker owns its instance; mutations serialize, multi-entry imports commit atomically, duplicate captures reuse existing records, storage errors preserve originals. |
| `task-manager.ts` | Latest capture lifecycle and stale-completion protection; writes serialize in the worker. Subscribers receive a disposer. |
| `editor-session.ts` | Validate persisted unsaved draft snapshots, including unfinished date edits. |
| `use-workspace.ts` | Coordinate editor sessions, task reception, source navigation, pending saves and Desktop handoff. It protects new edits made during an earlier save. |
| `use-library-catalog.ts`, `use-scholar-results.ts` | Own library subscriptions/search/filter/export and Scholar result-selection state respectively. |
| `popup.tsx`, `*-page.tsx`, `reference-studio.tsx`, `reference-editor.tsx`, `preview-panel.tsx` | Shell and focused presentation components. Props expose only the operations used by each view. |

The same app runs as a 420×600 popup or a full extension tab via
`index.html?workspace=1`. All privileged capture/network/persistent library
operations enter through the background owner. Draft scratch storage and theme
preferences belong to the editor UI; they do not claim to be Desktop storage.

## Translator execution

The build emits `translator.js` as an IIFE with the `HighTexTranslator` namespace.
The worker injects this bundle using `chrome.scripting.executeScript({files})`,
then invokes its entry through a small serialized bridge. The entry returns the
translator's complete BibTeX, validated once as a single citation in the worker.
The capture path does not apply the legacy metadata URL author-count limits. This lets the actual
registry/classes execute against the rendered document; no scraping rules are
copied into a self-contained injection function and no HTML refetch is needed.

Scrapers return `CitationData`, without Chrome messaging or task/storage writes.
IEEE keeps its native same-origin BibTeX request with bounded response reading,
timeout and rendered-document fallback. ScienceDirect uses DOM author names only
when shared metadata is absent. Dublin Core is handled by the same general reader.
The historical ContextMenuWorker adapts the citation into its old task format;
it does not maintain a second scraper registry.

## Capture recovery and popup flow

Capture runs on the rendered page. Title recovery follows citation/DC/social
metadata, JSON-LD, document title, the first nonempty h1, then source URL.
Malformed optional text is omitted at extraction; citation text uses bounded input.
Invalid publication dates retain an available real year rather than invalidating
the reference. Missing authors and dates remain empty. If script injection is
unavailable, the worker recovers the tab title/URL and reports a nonfatal warning.

A clean popup starts capture when the active source differs from the last task;
it does not reuse another page's result. Unsaved drafts still take precedence.
The popup shows title, type, year and authors first. Publication fields, editors,
identifiers and notes remain under Detail referensi. Browser-only collection/tag
inputs are omitted from the save form; historical values remain in the cache. The footer shows the active Desktop workspace and one save action.
Capturing a page only prepares the editor; explicit save, Scholar save or import
queues a delivery. Capture alone does not add a fake saved-library record.

## Source integrity

A source capture never silently replaces an unsaved editor draft. A new capture
is offered separately until changes are saved. A pending save only clears the
revision it actually saved; newer edits remain dirty and retain their snapshot.
Partial input such as `2026-04-` survives popup reload and is validated before
bibliography generation. Session restore does not override a user's navigation.

Imported references are normalized once through the model. An explicit edit
retains its library ID; a repeated capture does not overwrite richer existing
metadata. Only the worker instance mutates the library and capture tasks. The
library commits an imported batch after every entry passes validation; quota or
write failure leaves previous records intact.

## Desktop boundary

The worker discovers Desktop at `http://127.0.0.1:23120/v1/status`. The session
has a random per-process token. POST `/v1/references` supplies that token, the
extension ID header, an idempotency ID and the expected workspace ID. Desktop
binds only to loopback, checks the Host and extension origin/identity, limits
request bodies and refuses a changed or unavailable workspace. Ordinary web
origins cannot discover or write through this transport.

Desktop queues an automatic request and the guarded main-window renderer imports
it through ReferenceRepository. Only after IndexedDB commits does the renderer
acknowledge its saved key via the owned main-frame IPC. Main persists a receipt
before replying to the extension. A repeated delivery returns the receipt; if a
commit survived but its acknowledgement did not, repository equivalence prevents
duplicate references. Validation/persistence failures never produce saved state.
The extension stores confirmed workspace/key information only for the matching
request ID and exact BibTeX revision, preserving newer edits during pending saves.

Network failure or an unavailable workspace leaves the browser delivery queued.
The save action can open `hightex://reference/connect` once; bounded retries,
background alarms and popup discovery resume pending delivery. Known targets
stay bound to their workspace. A new explicit save can choose the newly displayed
active workspace. Large or invalid references remain editable in browser history.

The version-1 `hightex://reference/add` URL remains compatible with the existing
manual review path for older external senders. It is not the connector's save
transport. The browser connector has no second Desktop review form. Both shared
contracts are distributed with the independent extension project.

## Verification

`bun run test:connector` covers metadata capture,
Unicode, dates, all draft fields, atomic imports, duplicates, concurrent mutation,
write failure, source guards, bounded network reads, sessions and task cleanup.
Type-check the active entry with `tsc --noEmit -p tsconfig.connector.json`.

`tests/workspace.cjs` is a bounded Electron fixture for the built popup/full-tab,
real background bundle and injected Scholar controls. It uses temporary data and
simulates Chrome APIs, publisher pages and network responses. Run it with an
Electron binary, for example:

```sh
env -u ELECTRON_RUN_AS_NODE ../hightex-desktop/node_modules/.bin/electron tests/workspace.cjs
```

Actual Chrome extension installation/permissions, live Scholar DOM/network
availability and OS protocol launches require manual verification. The fixture
is not a packaged-browser certification.

## Build CI

`.github/workflows/build.yml` runs on main pushes, `v*` tags, pull requests and manual
dispatch. It installs from bun.lock with frozen resolution, checks active types,
runs connector unit tests and runs `bun run build:unpacked`. The
`hightex-chrome-extension` artifact contains the unpacked extension files from
dist/. CI requires no signing key or installed Chrome.

Tagged builds set `RELEASE_VERSION` from the tag for the generated manifest.
`pack-zip.ts` validates content scripts, background, popup assets, icons and the
injected translator before packaging files from dist/ at the ZIP root. A separate
release job with contents-write permission attaches the ZIP to the tag's GitHub
Release. Automatic GitHub source archives still require a local build.

Local `bun run build` still produces dist/ and dist.crx. `pack-extension.ts` owns
local CRX packaging through installed Chrome in a temporary browser profile, using
the reusable key under ignored .keys/. `bun run pack:crx` packages an existing dist/.
Native Desktop fixtures stay in the Desktop workspace and run separately.
