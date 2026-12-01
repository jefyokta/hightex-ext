import { REFERENCE_CONNECTOR_URL, type ReferenceConnectorStatus, type ReferenceConnectorResult } from "../../shared/reference-connector";
import { ReferenceLibrary, type LibraryReference } from "./library";

export const DESKTOP_STATE_KEY = "connector.desktop.v1";
export interface DesktopConnection {
  state: "connected" | "offline" | "workspace-required" | "busy";
  workspace: { id: string; name: string } | null;
}
export interface DesktopSaveSummary { saved: number; queued: number; errors: string[] }

/** The worker owns connection discovery, durable delivery and confirmed save state. */
export class DesktopConnector {
  private connection: DesktopConnection = { state: "offline", workspace: null };
  private running?: Promise<void>;
  private openedAt = 0;

  constructor(private readonly library: ReferenceLibrary, private readonly request: typeof fetch = globalThis.fetch.bind(globalThis)) {}

  async status(): Promise<DesktopConnection> {
    await this.discover();
    if (this.connection.state === "connected") void this.flush().catch(console.error);
    return this.connection;
  }

  async save(ids: string[]): Promise<DesktopSaveSummary> {
    const connection = await this.status();
    await this.library.queue(ids, connection.workspace ?? undefined);
    if (this.running) await this.running;
    await this.flush();
    let summary = await this.summary(ids);
    if (summary.queued && ["offline", "workspace-required"].includes(this.connection.state) && Date.now() - this.openedAt > 15000) {
      this.openedAt = Date.now();
      await chrome.tabs.create({ url: "hightex://reference/connect" });
      for (let attempt = 0; attempt < 10 && summary.queued; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        await this.flush();
        summary = await this.summary(ids);
        if (this.connection.state === "workspace-required" || this.connection.state === "busy") break;
      }
    }
    return summary;
  }

  flush(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.deliver().finally(() => { this.running = undefined; });
    return this.running;
  }

  private async deliver(): Promise<void> {
    try {
      const queued = (await this.library.all()).filter(record => record.delivery === "queued");
      if (!queued.length) return;
      const status = await this.discover();
      if (!status || status.state !== "ready" || !status.workspace) return;
      for (const record of queued) {
        if (record.workspaceId && record.workspaceId !== status.workspace.id) continue;
        if (!await this.deliverOne(record, status)) break;
      }
    } finally {
      if ((await this.library.all()).some(record => record.delivery === "queued"))
        await chrome.alarms.create("hightex-reference-delivery", { periodInMinutes: 1 });
      else await chrome.alarms.clear("hightex-reference-delivery");
    }
  }

  private async discover(): Promise<ReferenceConnectorStatus | null> {
    try {
      const response = await this.request(`${REFERENCE_CONNECTOR_URL}/v1/status`, {
        headers: { "X-HighTex-Connector": chrome.runtime.id }, credentials: "omit", redirect: "error", signal: AbortSignal.timeout(1500),
      });
      const value: ReferenceConnectorStatus = await response.json();
      if (!response.ok || value.app !== "hightex" || value.version !== 1 || !["ready", "workspace-required", "busy"].includes(value.state)
        || typeof value.token !== "string" || !/^[a-f0-9]{64}$/.test(value.token)
        || (value.workspace !== null && (typeof value.workspace?.id !== "string" || typeof value.workspace?.name !== "string"))
        || value.state === "ready" && !value.workspace) throw Error("HighTex connector response invalid");
      this.connection = { state: value.state === "ready" ? "connected" : value.state, workspace: value.workspace };
      await chrome.storage.local.set({ [DESKTOP_STATE_KEY]: this.connection });
      return value;
    } catch {
      const stored = (await chrome.storage.local.get(DESKTOP_STATE_KEY))[DESKTOP_STATE_KEY] as DesktopConnection | undefined;
      const workspace = stored?.workspace && typeof stored.workspace.id === "string" && typeof stored.workspace.name === "string" ? stored.workspace : this.connection.workspace;
      this.connection = { state: "offline", workspace };
      await chrome.storage.local.set({ [DESKTOP_STATE_KEY]: this.connection });
      return null;
    }
  }

  private async deliverOne(record: LibraryReference, status: ReferenceConnectorStatus): Promise<boolean> {
    if (!record.requestId || !status.workspace) return false;
    const workspace = status.workspace;
    // Bind a queued delivery before sending so a workspace switch cannot redirect a retry.
    await this.library.delivery(record.id, record.requestId, record.bibtex, { delivery: "queued", workspaceId: workspace.id, workspaceName: workspace.name });
    try {
      const response = await this.request(`${REFERENCE_CONNECTOR_URL}/v1/references`, {
        method: "POST", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(20000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${status.token}`, "X-HighTex-Connector": chrome.runtime.id },
        body: JSON.stringify({ id: record.requestId, workspaceId: workspace.id, reference: { format: "bibtex", bibtex: record.bibtex } }),
      });
      const result: ReferenceConnectorResult & { error?: string } = await response.json();
      if (response.ok && result.state === "saved" && result.id === record.requestId && result.workspaceId === workspace.id
        && typeof result.key === "string" && result.key && typeof result.workspaceName === "string" && Number.isFinite(result.savedAt)) {
        await this.library.delivery(record.id, record.requestId, record.bibtex, { delivery: "saved", desktopKey: result.key,
          workspaceId: result.workspaceId, workspaceName: result.workspaceName, savedAt: result.savedAt, deliveryError: undefined });
      } else if (result.state === "pending" && result.id === record.requestId || response.status >= 500 || [401, 409].includes(response.status)) {
        // The same request ID is retried; Desktop returns its durable receipt if already committed.
        return false;
      } else {
        await this.library.delivery(record.id, record.requestId, record.bibtex, { delivery: "error", deliveryError: result.error || "Referensi belum dapat disimpan di HighTex." });
      }
    } catch {
      // The server may have committed before a disconnect. Keep the request ID for safe retry.
      await this.discover();
      return false;
    }
    return true;
  }

  private async summary(ids: string[]): Promise<DesktopSaveSummary> {
    const records = (await this.library.all()).filter(record => ids.includes(record.id));
    return { saved: records.filter(record => record.delivery === "saved").length,
      queued: records.filter(record => record.delivery === "queued").length,
      errors: records.filter(record => !["saved", "queued"].includes(record.delivery)).map(record => record.deliveryError || "Perubahan terbaru belum dikirim. Klik Simpan ke HighTex.") };
  }
}
