import { TaskManager } from "@/task/manager";
import { getScrapper } from "@/translator/scrapper/scrapper-map";

/** Adapter for the historical popup task format; extraction stays in the translator. */
export class ContextMenuWorker {
  constructor(private readonly info?: chrome.contextMenus.OnClickData) {}

  async resolve(): Promise<void> {
    if (!this.info?.pageUrl) return;
    const url = new URL(this.info.pageUrl);
    const response = await fetch(url.href);
    const document = new DOMParser().parseFromString(await response.text(), "text/html");
    const citation = await getScrapper(document, url).collect();
    await TaskManager.set("bib.scrap", { status: "done", createdAt: Date.now(), result: { bibtex: citation.toBib() } });
  }

  static make(): void {
    chrome.contextMenus.create({ id: "scrapBibTex", title: "Cite this", contexts: ["link", "page"] });
  }
}
