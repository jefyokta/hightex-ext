import { ArrowUpRight, FilePlus2, Plus, Upload } from "lucide-react";
import { libraryRequest, type LibraryReference } from "./library";
import { reason } from "./browser-actions";
import { type Workspace } from "./use-workspace";
import { saveToDesktop, saveMessage } from "./desktop-client";
type Props = Pick<Workspace, "busy" | "dirtyRef" | "doi" | "importText" | "newReference" | "reloadLibrary" | "saveCurrent" | "setDoi" | "setError" | "setImportText" | "setNotice" | "setView" | "work">;
export function ImportPage({ busy, dirtyRef, doi, importText, newReference, reloadLibrary, saveCurrent, setDoi, setError, setImportText, setNotice, setView, work }: Props) {
    return (<div className="page-scroll import-page">
    <div className="page-title">
    <div>
    <span className="eyebrow">
    </span>
    <h1>Impor referensi
    <span>.
    </span>
    </h1>
    <p>Gunakan DOI, berkas .bib, atau tulis referensi manual.
    </p>
    </div>
    </div>
        
    <section className="doi-card">
    <div className="doi-icon">
    <FingerprintIcon />
    </div>
    <div>
    <h2>Punya DOI?
    </h2>
    <p>Ambil metadata publikasi melalui Crossref.
    </p>
    </div>
    <div className="doi-input">
    <input aria-label="DOI untuk dicari" value={doi} onChange={event => setDoi(event.target.value)} placeholder="10.1038/nphys1170 atau https://doi.org/…"/>
    <button className="button primary" disabled={Boolean(busy) || !doi.trim()} onClick={() => void work("doi", async () => { if (dirtyRef.current)
        await saveCurrent(); const result = await chrome.runtime.sendMessage({ action: "connector:lookup-doi", doi }); if (!result?.ok)
        throw Error(result?.error || "DOI tidak ditemukan."); setView("capture"); if (result.data?.errors?.length) throw Error(result.data.errors.join(" ")); setNotice(saveMessage(result.data)); })}>{busy === "doi" ? "Mencari…" : "Simpan DOI"}
    <ArrowUpRight size={13}/>
    </button>
    </div>
    </section>
        
    <div className="import-grid">
    <section className="import-card">
    <div className="section-heading">
    <Upload size={19}/>
    <div>
    <h2>Impor koleksi BibTeX
    </h2>
    <p>Satu atau beberapa referensi dalam satu berkas.
    </p>
    </div>
    </div>
    <label className="dropzone">
    <div>
    <FilePlus2 size={24}/>
    <strong>Pilih berkas .bib
    </strong>
    <span>atau tempel BibTeX di bawah · maksimal 500 KB
    </span>
    </div>
    <input type="file" accept=".bib,application/x-bibtex,text/plain" aria-label="Unggah BibTeX" onChange={event => { const file = event.target.files?.[0]; if (!file)
        return; if (file.size > 500000) {
        setError("Berkas melebihi 500 KB.");
        return;
    } void file.text().then(setImportText).catch(cause => setError(reason(cause))); }}/>
    </label>
    <textarea aria-label="BibTeX untuk diimpor" value={importText} onChange={event => setImportText(event.target.value)} placeholder={'@article{doe2026,\n  title = {Your next discovery},\n  author = {Doe, Jane},\n  year = {2026}\n}'} spellCheck={false}/>
    <div className="import-bottom">
    <span>Duplikat digunakan kembali.
    </span>
    <button className="button primary" disabled={Boolean(busy) || !importText.trim()} onClick={() => void work("import", async () => {
            const saved = await libraryRequest<LibraryReference[]>("save", { bibtex: importText, collection: "Impor BibTeX" });
            const result = await saveToDesktop(saved.map(record => record.id));
            await reloadLibrary();
            setImportText("");
            setView("library");
            setNotice(saveMessage(result));
        })}>Simpan ke HighTex
    <ArrowUpRight size={13}/>
    </button>
    </div>
    </section>
    <section className="manual-card">
    <span className="eyebrow">
    </span>
    <FilePlus2 size={35} strokeWidth={1}/>
    <h2>Referensi manual
    <br />
    </h2>
    <p>Tulis referensi manual dengan 20+ field, penulis personal atau organisasi, dan pratinjau sitasi langsung.
    </p>
    <button className="button secondary" onClick={() => void work("new", newReference)}>Tulis manual 
    <Plus size={14}/>
    </button>
    <div className="manual-types">Jurnal · Buku · Bab · Konferensi
    <br />Tesis · Laporan · Web · Dataset
    </div>
    </section>
    </div>
      
    </div>);
}
function FingerprintIcon() { return <span aria-hidden="true">10.</span>; }
