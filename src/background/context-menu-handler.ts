import { DOMParser } from "linkedom";
import { getScrapper } from "@/translator/scrapper/scrapper-map";
import type { ScrapperDocument } from "@/translator/scrapper/base-scrapper";

type MenuHandler = (info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab) => Promise<void>;

export const ContextMenuHandler: Record<string, MenuHandler> = {
  copyBibtex: async info => {
    if (!info.pageUrl) return;
    const response = await fetch(info.pageUrl);
    const document = new DOMParser().parseFromString(await response.text(), "text/html") as unknown as ScrapperDocument;
    const citation = await getScrapper(document, new URL(info.pageUrl)).collect();
    await chrome.storage.local.set({ bib: citation.toBib() });
    await chrome.action.openPopup();
  },
};
