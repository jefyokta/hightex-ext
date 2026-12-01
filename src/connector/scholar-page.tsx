import { ArrowUpRight, ChevronDown, Plus, RefreshCw } from "lucide-react";
import { nameText } from "./browser-actions";
import { type Workspace } from "./use-workspace";
type Props = Pick<Workspace, "busy" | "choose" | "fetchScholar" | "importScholar" | "scholar" | "scholarSelected" | "setScholarSelected">;
export function ScholarPage({ busy, choose, fetchScholar, importScholar, scholar, scholarSelected, setScholarSelected }: Props) {
    return (<div className="page-scroll scholar-page">
    <div className="scholar-hero">
    <h1>Google Scholar
    </h1>
    <p>Ambil referensi dari hasil pencarian atau profil penulis yang terbuka.
    </p>
    <div>
    <button className="button primary" onClick={fetchScholar} disabled={Boolean(busy)}>
    <RefreshCw size={14} className={busy === "scholar" ? "spin" : ""}/> Baca halaman
    </button>
    <button className="button secondary" onClick={() => void chrome.tabs.create({ url: "https://scholar.google.com/" })}>Buka Scholar 
    <ArrowUpRight size={13}/>
    </button>
    </div>
    </div>
        
        {scholar.length > 0 &&
            <>
            <div className="selection-bar">
            <label>
            <input type="checkbox" aria-label="Pilih semua hasil Scholar" checked={scholarSelected.size === scholar.length} onChange={event => setScholarSelected(event.target.checked ? new Set(scholar.map(item => item.id)) : new Set())}/> {scholarSelected.size || scholar.length} hasil {scholarSelected.size ? "dipilih" : "terlihat"}
            </label>
            <button className="button primary compact" disabled={Boolean(busy) || !scholarSelected.size} onClick={() => importScholar(scholar.filter(item => scholarSelected.has(item.id)))}>
            <Plus size={13}/> Simpan pilihan
            </button>
            </div>
            <div className="reference-list">{scholar.map(item => <article className="library-card scholar-card" key={item.id}>
                <input type="checkbox" aria-label={`Pilih ${item.reference.title}`} checked={scholarSelected.has(item.id)} onChange={() => choose(item.id, scholarSelected, setScholarSelected)}/>
                <div className="library-card-content">
                <div className="card-meta">
                <span>{item.source === "profile" ? "Profil penulis" : "Hasil Scholar"}
                </span>
                <b>{item.reference.year}
                </b>
                </div>
                <h3>{item.reference.title}
                </h3>
                <p>{nameText(item.reference.authors)}
                </p>
                <p>{item.reference.publication}
                </p>
                <div className="scholar-links">{item.citedByUrl &&
                        <button onClick={() => void chrome.tabs.create({ url: item.citedByUrl })}>Disitasi oleh 
                        <ArrowUpRight size={10}/>
                        </button>}{item.versionsUrl &&
                        <button onClick={() => void chrome.tabs.create({ url: item.versionsUrl })}>Semua versi 
                        <ArrowUpRight size={10}/>
                        </button>}
                </div>
                </div>
                <button className="icon-button" aria-label={`Simpan ${item.reference.title}`} onClick={() => importScholar([item])}>
                <Plus size={16}/>
                </button>
                </article>)}
            </div>
            </>}
        
    <details className="disclosure scholar-help">
      <summary>Butuh metadata lebih lengkap?<ChevronDown size={13}/></summary>
      <p>Di halaman Scholar, buka <strong>Cite</strong> → <strong>Export BibTeX to HighTex</strong>.</p>
    </details>
      
    </div>);
}
