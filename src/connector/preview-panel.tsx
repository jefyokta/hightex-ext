import { ArrowUpRight, Copy, ExternalLink } from "lucide-react";
import { nameText, safeUrl } from "./browser-actions";
import { typeLabels } from "./reference-model";
import type { Workspace } from "./use-workspace";

type Props = Pick<Workspace, "draft" | "style" | "setStyle" | "narrative" | "setNarrative" | "preview" | "copy" | "missing" | "work">;

export function PreviewPanel({ draft, style, setStyle, narrative, setNarrative, preview, copy, missing, work }: Props) {
  return <aside className="preview-panel">
    <span className="type-tag">{typeLabels[draft.type]}</span>
    <h2>{draft.title || "Referensi baru Anda"}</h2>
    <p className="preview-authors">{nameText(draft.authors) || "Penulis belum ditambahkan"}</p>
    <p className="preview-publication">{[draft.publication, draft.year].filter(Boolean).join(" · ") || "Detail publikasi belum lengkap"}</p>
    <div className="preview-divider" />

    <div className="preview-label">
      <h3>Format sitasi</h3>
      <select aria-label="Gaya sitasi" value={style} onChange={event => setStyle(event.target.value as typeof style)}>
        <option value="apa">APA 7</option><option value="harvard1">Harvard</option><option value="vancouver">Vancouver</option>
      </select>
    </div>
    <p className="formatted-reference">{preview?.bibliography || "Lengkapi metadata untuk menampilkan daftar pustaka."}</p>
    <button className="button preview-copy" disabled={!preview} onClick={() => preview && copy(preview.bibliography, "Daftar pustaka")}>
      <Copy size={12} /> Salin daftar pustaka
    </button>

    <div className="preview-label intext-label">
      <h3>Dalam teks · APA</h3>
      <button className="text-button" onClick={() => setNarrative(value => !value)}>{narrative ? "Naratif" : "Parentetik"}</button>
    </div>
    <p className="intext">{narrative ? preview?.narrative : preview?.inText}</p>
    <button className="text-button" disabled={!preview} onClick={() => preview && copy(narrative ? preview.narrative : preview.inText, "Sitasi")}>
      <Copy size={12} /> Salin sitasi
    </button>

    {missing.length > 0 && <p className="missing-fields">Belum tersedia: {missing.join(", ")}.</p>}
    <button className="source-link" disabled={!draft.url && !draft.doi} onClick={() => void work("source", async () => {
      const value = draft.doi ? `https://doi.org/${draft.doi.replace(/^https?:\/\/(?:dx\.)?doi.org\//i, "")}` : draft.url;
      await chrome.tabs.create({ url: safeUrl(value) });
    })}>
      <ExternalLink size={12} /> Buka sumber asli <ArrowUpRight size={12} />
    </button>
  </aside>;
}
