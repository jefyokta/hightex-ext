import { ArrowUpRight, BookOpen, CheckCheck, GraduationCap, LibraryBig, Maximize2, Moon, Plus, Sun, Upload, X } from "lucide-react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PREF_KEY } from "./editor-session";
import { useWorkspace } from "./use-workspace";
import { ReferenceStudio } from "./reference-studio";
import { LibraryPage } from "./library-page";
import { ScholarPage } from "./scholar-page";
import { ImportPage } from "./import-page";
import logo from "./assets/hightex.svg";
import "./workspace.css";

const tabs = [
  ["capture", BookOpen, "Referensi"],
  ["library", LibraryBig, "Riwayat"],
  ["scholar", GraduationCap, "Scholar"],
  ["import", Upload, "Impor"],
] as const;

function App() {
  const workspace = useWorkspace();
  const { view, setView, setError, records, work, newReference, theme, setTheme,
    error, notice, setNotice, incoming, dirty, applyTask, expanded } = workspace;

  return <div className={`research-app ${expanded ? "expanded" : "popup"}`} data-connector>
    <header className="extension-header">
      <button className="brand" aria-label="HighTex Home" onClick={() => setView("capture")}>
        <img src={logo} alt="" width={32} height={32} />
        <span>HighTex<small>Referensi</small></span>
      </button>
      <div className="header-actions">
        <button className="icon-button" aria-label="Referensi baru" title="Referensi baru" onClick={() => void work("new", newReference)}><Plus size={16} /></button>
        <button className="icon-button" aria-label="Ganti tema" title="Ganti tema" onClick={() => {
          const next = theme === "light" ? "dark" : "light";
          setTheme(next);
          void chrome.storage.local.set({ [PREF_KEY]: { theme: next } });
        }}>{theme === "light" ? <Moon size={15} /> : <Sun size={15} />}</button>
        {!expanded && <button className="icon-button" aria-label="Buka workspace penuh" title="Buka di tab terpisah" onClick={() => void work("expand", async () => {
          const result = await chrome.runtime.sendMessage({ action: "connector:open-workspace" });
          if (!result?.ok) throw Error(result?.error || "Extension tidak dapat dibuka.");
        })}><Maximize2 size={14} /></button>}
      </div>
    </header>

    <nav className="extension-tabs" aria-label="Navigasi extension">
      {tabs.map(([key, Icon, label]) => <button key={key}
        aria-label={key === "scholar" ? "Google Scholar" : key === "import" ? "Impor & DOI" : label}
        aria-current={view === key ? "page" : undefined}
        onClick={() => { setView(key); setError(""); }}>
        <Icon size={15} /><span>{label}</span>{key === "library" && <b>{records.length}</b>}
      </button>)}
    </nav>

    {error && <div className="feedback error" role="alert"><span>{error}</span><button aria-label="Tutup pesan kesalahan" onClick={() => setError("")}><X size={14} /></button></div>}
    {notice && <div className="feedback success" role="status"><CheckCheck size={14} /><span>{notice}</span><button aria-label="Tutup notifikasi" onClick={() => setNotice("")}><X size={14} /></button></div>}
    {incoming && <div className="feedback capture-notice"><span>Referensi baru siap. {dirty ? "Simpan perubahan ini lebih dahulu." : "Buka untuk meninjau."}</span><button disabled={dirty} onClick={() => void applyTask(incoming)}>Buka <ArrowUpRight size={12} /></button></div>}

    <div className="app-main">
      {view === "capture" && <ReferenceStudio {...workspace} />}
      {view === "library" && <LibraryPage {...workspace} />}
      {view === "scholar" && <ScholarPage {...workspace} />}
      {view === "import" && <ImportPage {...workspace} />}
    </div>
  </div>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
