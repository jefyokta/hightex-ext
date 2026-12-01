/** UI requests capture; only the service worker writes capture tasks. */
export async function captureActiveSource(tab: chrome.tabs.Tab): Promise<void> {
  if (tab.id === undefined) throw Error("Pilih halaman sumber untuk ditangkap.");
  const result = await chrome.runtime.sendMessage({ action: "connector:capture", tabId: tab.id });
  if (!result?.ok) throw Error(result?.error || "Halaman sumber tidak dapat ditangkap.");
}
