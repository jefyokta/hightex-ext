import { useEffect, useState } from "react";
import { DESKTOP_STATE_KEY, type DesktopConnection } from "./desktop-connector";
import { desktopStatus } from "./desktop-client";

export function useDesktopConnection() {
  const [connection, setConnection] = useState<DesktopConnection>({ state: "offline", workspace: null });
  useEffect(() => {
    let active = true;
    const refresh = () => { void desktopStatus().then(value => { if (active) setConnection(value); }).catch(() => {}); };
    const changed = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (active && area === "local" && changes[DESKTOP_STATE_KEY]?.newValue) setConnection(changes[DESKTOP_STATE_KEY].newValue as DesktopConnection);
    };
    chrome.storage.onChanged.addListener(changed);
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => { active = false; clearInterval(timer); chrome.storage.onChanged.removeListener(changed); };
  }, []);
  return connection;
}
