import type { DesktopConnection, DesktopSaveSummary } from "./desktop-connector";

export async function saveToDesktop(ids: string[]): Promise<DesktopSaveSummary> {
  const result = await chrome.runtime.sendMessage({ action: "connector:desktop:save", ids });
  if (!result?.ok) throw Error(result?.error || "HighTex belum tersambung.");
  const summary = result.data as DesktopSaveSummary;
  if (summary.errors.length) throw Error(summary.errors.join(" "));
  return summary;
}

export async function desktopStatus(): Promise<DesktopConnection> {
  const result = await chrome.runtime.sendMessage({ action: "connector:desktop:status" });
  if (!result?.ok) throw Error(result?.error || "HighTex belum tersambung.");
  return result.data;
}

export function saveMessage(result: DesktopSaveSummary): string {
  return result.queued ? `${result.queued} referensi dalam antrean HighTex.`
    : result.saved === 1 ? "Tersimpan di HighTex." : `${result.saved} referensi tersimpan di HighTex.`;
}
