import { ArrowUpRight, Copy, FileText, RefreshCw, SlidersHorizontal } from "lucide-react";
import { ReferenceEditor } from "./reference-editor";
import { PreviewPanel } from "./preview-panel";
import type { Workspace } from "./use-workspace";

type Props = Pick<Workspace,
  "busy" | "task" | "captureCurrent" | "mode" | "showFields" | "showBibtex" | "showPreview" |
  "connection" | "dirty" | "draft" | "updateDraft" | "raw" | "updateRaw" | "copy" |
  "cancelChanges" |
  "sendCurrent" | "work" | "style" | "setStyle" | "narrative" |
  "setNarrative" | "preview" | "missing"
>;

export function ReferenceStudio(props: Props) {
  const {
    busy, task, captureCurrent, mode, showFields, showBibtex, showPreview, dirty, connection, draft,
    updateDraft, raw, updateRaw, copy,
    cancelChanges, sendCurrent, work,
  } = props;
  let source = "Referensi baru";
  try { source = new URL(draft.url).hostname.replace(/^www\./, ""); } catch { /* Manual references may have no URL. */ }
  const cannotSave = Boolean(busy) || task?.status === "pending" || !(mode === "bibtex" ? raw.trim() : draft.title.trim());

  return <>
    <div className="editor-heading">
      <div>
        <h1 title={draft.url}>{source}</h1>
      </div>
      <button
        className="button secondary capture-button"
        disabled={Boolean(busy) || task?.status === "pending"}
        onClick={() => void work("capture", captureCurrent)}
      >
        <RefreshCw size={14} className={task?.status === "pending" ? "spin" : ""} />
        {task?.status === "pending" ? "Mengambil…" : "Ambil halaman"}
      </button>
    </div>

    <div className="editor-toolbar">
      <div className="segmented">
        <button className={mode === "fields" ? "selected" : ""} onClick={showFields}>
          <SlidersHorizontal size={13} /> Metadata
        </button>
        <button className={mode === "bibtex" ? "selected" : ""} onClick={showBibtex}>
          <FileText size={13} /> BibTeX
        </button>
        <button className={mode === "preview" ? "selected" : ""} onClick={showPreview}>Pratinjau</button>
      </div>
    </div>

    <div className="studio-layout">
      {mode === "preview" ? <PreviewPanel {...props} /> : <div className="editor-scroll">
        {mode === "fields" ? <ReferenceEditor draft={draft} onChange={updateDraft} /> :
          <div className="raw-editor">
            <div className="raw-heading">
              <span>BibTeX</span>
              <button className="text-button" aria-label="Salin BibTeX" onClick={() => copy(raw, "BibTeX")}>
                <Copy size={13} /> Salin
              </button>
            </div>
            <textarea
              aria-label="BibTeX referensi"
              value={raw}
              onChange={event => updateRaw(event.target.value)}
              spellCheck={false}
            />
          </div>
        }

      </div>}
    </div>

    <footer className="studio-footer">
      <div className="footer-status">
        <span className={`save-state ${dirty ? "unsaved" : ""}`}>
          {connection.state === "connected" ? `Tersambung ke ${connection.workspace?.name}` : connection.state === "workspace-required" ? "Pilih workspace di HighTex" : connection.state === "busy" ? "HighTex sedang beralih workspace" : "HighTex belum tersambung"}
        </span>
        {dirty && <button className="text-button" onClick={() => void work("cancel", cancelChanges)}>Batalkan</button>}
      </div>
      <div className="footer-actions">
        <button className="button primary" data-send-desktop disabled={cannotSave} onClick={sendCurrent}>
          {busy === "send" ? "Menyimpan..." : "Simpan ke HighTex"}<ArrowUpRight size={15} />
        </button>
      </div>
    </footer>
  </>;
}
