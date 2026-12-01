export interface CaptureTask {
  id: string;
  status: "pending" | "done" | "error";
  sourceUrl: string;
  tabId: number;
  createdAt: number;
  bibtex: string;
  error: string;
  warning?: string;
  referenceId?: string;
}

/** The service worker owns writes. The queue makes ID checks and updates atomic. */
export class TaskManager {
  static readonly key = "connector.capture.v1";
  private static tail: Promise<unknown> = Promise.resolve();

  private static mutate<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.tail.then(operation);
    this.tail = result.catch(() => {});
    return result;
  }

  static async get(): Promise<CaptureTask | null> {
    const value = (await chrome.storage.local.get(this.key))[this.key] as CaptureTask | undefined;
    if (!value || typeof value.id !== "string" || !["pending", "done", "error"].includes(value.status)
      || typeof value.bibtex !== "string" || !Number.isFinite(value.createdAt)
      || typeof value.sourceUrl !== "string" || !Number.isInteger(value.tabId) || typeof value.error !== "string"
      || (value.warning !== undefined && typeof value.warning !== "string")
      || (value.referenceId !== undefined && (typeof value.referenceId !== "string" || value.referenceId.length > 100))) return null;
    return value;
  }

  static begin(tabId: number, sourceUrl: string): Promise<CaptureTask> {
    return this.mutate(async () => {
      const task: CaptureTask = { id: crypto.randomUUID(), status: "pending", sourceUrl, tabId, createdAt: Date.now(), bibtex: "", error: "" };
      await chrome.storage.local.set({ [this.key]: task });
      return task;
    });
  }

  static finish(task: CaptureTask): Promise<void> {
    return this.mutate(async () => {
      if ((await this.get())?.id === task.id) await chrome.storage.local.set({ [this.key]: task });
    });
  }

  static edit(id: string, bibtex: string): Promise<void> {
    return this.mutate(async () => {
      const current = await this.get();
      if (current?.id === id) await chrome.storage.local.set({ [this.key]: { ...current, status: "done", bibtex, error: "" } });
    });
  }

  static watch(callback: (task: CaptureTask | null) => void) {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "local" && changes[this.key]) void this.get().then(callback);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }
}
