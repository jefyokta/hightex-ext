import { handleConnectorMessage } from "./connector-handlers";
import { captureTab } from "./capture-service";
import { ReferenceLibrary, LIBRARY_KEY } from "./library";
import { DesktopConnector } from "./desktop-connector";
const library = new ReferenceLibrary({ read: async () => (await chrome.storage.local.get(LIBRARY_KEY))[LIBRARY_KEY], write: async (records) => { await chrome.storage.local.set({ [LIBRARY_KEY]: records }); } });
const desktop = new DesktopConnector(library);
const installMenus = () => chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "scrapBibTex", title: "Simpan referensi ke HighTex", contexts: ["page"], documentUrlPatterns: ["http://*/*", "https://*/*"] });
    chrome.contextMenus.create({ id: "hightex-link", title: "Buka sumber untuk ditangkap di HighTex", contexts: ["link"], targetUrlPatterns: ["http://*/*", "https://*/*"] });
});
chrome.runtime.onInstalled.addListener(installMenus);
chrome.runtime.onStartup.addListener(installMenus);
chrome.runtime.onStartup.addListener(() => { void desktop.flush().catch(console.error); });
chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === "hightex-reference-delivery") void desktop.flush().catch(console.error);
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === "hightex-link" && info.linkUrl) {
        void chrome.tabs.create({ url: info.linkUrl });
        return;
    }
    if (info.menuItemId !== "scrapBibTex" || !tab)
        return;
    void captureTab(tab).then(() => chrome.action.openPopup()).catch(error => console.error("HighTex capture:", error instanceof Error ? error.message : String(error)));
});
chrome.runtime.onMessage.addListener((raw: unknown, sender, respond) => {
    if (!raw || typeof raw !== "object" || !("action" in raw) || typeof raw.action !== "string" || !raw.action.startsWith("connector:")) return false;
    void handleConnectorMessage(library, raw as Record<string, unknown>, sender, desktop).then(data => {
        respond({ ok: true, data, ...(data && typeof data === "object" && "count" in data ? { count: data.count } : {}) });
    }, error => respond({ ok: false, error: error instanceof Error ? error.message : String(error) }));
    return true;
});
