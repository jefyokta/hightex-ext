# HighTex Reference Connector

A separate Chrome extension project for capturing, editing, organizing and
exporting research references, with one-click saving to HighTex Desktop.

- Metadata studio with structured authors/editors and 20+ publication fields.
- Searchable save history with confirmed receipts, queued retry and BibTeX export.
- Google Scholar result/profile collection and in-dialog BibTeX export.
- Crossref DOI lookup, multi-reference BibTeX import, citation previews and copying.
- Popup and full-tab workspace, light/dark themes, recoverable local drafts.

```sh
bun install --frozen-lockfile
bun run build
```

Load **dist** using `chrome://extensions` → **Load unpacked**, or reload an
existing unpacked installation after building.

[Installation and usage](docs/desktop-connector.md) ·
[Architecture and ownership](docs/architecture.md)

The UI/background implementation is under `src/connector`; capture uses the
existing registry and scraper classes under `src/translator`. Historical cloud UI
remains separate from this build. Desktop is discovered automatically on loopback. A saved status is shown only
after Desktop confirms its database write; browser history retains queued
deliveries for retry.

```sh
bun run test:connector
```

GitHub Actions runs type-checks, connector tests and the extension build on pull
requests and pushes to main. Download `hightex-chrome-extension` from the run's
artifacts, extract it, then load that folder in Chrome. CI does not sign or publish.
