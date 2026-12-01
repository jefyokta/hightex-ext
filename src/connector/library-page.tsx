import { ArrowUpRight, ArrowDownToLine, ChevronDown, BookOpen, FileText, FolderOpen, Search, Star, Trash2, X } from "lucide-react";
import { libraryRequest } from "./library";
import { typeLabels } from "./reference-model";
import { nameText } from "./browser-actions";
import { type Workspace } from "./use-workspace";
type Props = Pick<Workspace, "connection" | "choose" | "collection" | "collections" | "confirmDelete" | "exportLibrary" | "favorite" | "filtered" | "openRecord" | "query" | "records" | "sendRecords" | "reloadLibrary" | "selected" | "setCollection" | "setConfirmDelete" | "setFavorite" | "setQuery" | "setSelected" | "setSort" | "setType" | "setView" | "sort" | "type" | "work">;
export function LibraryPage({ connection, choose, collection, collections, confirmDelete, exportLibrary, favorite, filtered, openRecord, query, records, sendRecords, reloadLibrary, selected, setCollection, setConfirmDelete, setFavorite, setQuery, setSelected, setSort, setType, setView, sort, type, work }: Props) {
    return (<div className="page-scroll library-page">
    <div className="page-title">
    <div>
    <h1>Riwayat
    
    </h1>
    <p>{records.length} referensi
    </p>
    </div>
    </div>
        
    <div className="search-bar">
    <Search size={15}/>
    <input aria-label="Cari riwayat" value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari judul, penulis, DOI, tahun, atau tag…"/>{query &&
            <button className="icon-button" aria-label="Hapus pencarian" onClick={() => setQuery("")}>
            <X size={13}/>
            </button>}
    </div>
        
    <details className="disclosure history-tools"><summary>Filter dan ekspor<ChevronDown size={13}/></summary>
    <div className="library-filters">
    <button className="button compact secondary" aria-pressed={favorite} onClick={() => setFavorite(value => !value)}><Star size={12} fill={favorite ? "currentColor" : "none"} />Favorit</button>
    <select aria-label="Filter jenis" value={type} onChange={event => setType(event.target.value)}>
    <option value="">Semua jenis
    </option>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label}
        </option>)}
    </select>
    {collections.length > 0 && <select aria-label="Filter koleksi" value={collection} onChange={event => setCollection(event.target.value)}>
    <option value="">Semua koleksi
    </option>{collections.map(name => <option key={name}>{name}
        </option>)}
    </select>}
    <select aria-label="Urutan pustaka" value={sort} onChange={event => setSort(event.target.value)}>
    <option value="recent">Terbaru disunting
    </option>
    <option value="title">Judul A sampai Z
    </option>
    <option value="year">Tahun terbit
    </option>
    </select>
    <button className="button compact secondary" disabled={!filtered.length && !selected.size} onClick={exportLibrary}>
    <ArrowDownToLine size={13}/> Ekspor .bib
    </button>
    </div></details>
        {(filtered.length > 1 || selected.size > 0) &&
            <div className="selection-bar">
            <label>
            <input type="checkbox" aria-label="Pilih semua referensi" checked={filtered.every(({ record }) => selected.has(record.id))} onChange={event => setSelected(event.target.checked ? new Set(filtered.map(({ record }) => record.id)) : new Set())}/> {selected.size ? `${selected.size} dipilih` : `${filtered.length} referensi`}
            </label>{selected.size > 0 && <>
                    <button className="button primary compact" onClick={() => sendRecords([...selected])}>Simpan ke HighTex</button>
                    <button className="text-button danger-text" onClick={() => setConfirmDelete(true)}>
                    <Trash2 size={12}/> Hapus pilihan
                    </button></>}
            </div>}
        {confirmDelete &&
            <div className="delete-confirm" role="alert">
            <span>Hapus {selected.size} referensi dari riwayat browser?
            </span>
            <button className="button compact secondary" onClick={() => setConfirmDelete(false)}>Batal
            </button>
            <button className="button compact danger" onClick={() => void work("delete", async () => { await libraryRequest("remove", [...selected]); setSelected(new Set()); setConfirmDelete(false); await reloadLibrary(); })}>Hapus
            </button>
            </div>}
        
    <div className="reference-list">{filtered.map(({ record, draft: item }) => <article key={record.id} className="library-card" data-library-id={record.id}>
        <input type="checkbox" aria-label={`Pilih ${item.title}`} checked={selected.has(record.id)} onChange={() => choose(record.id, selected, setSelected)}/>
        <div className="paper-icon">
        <FileText size={18}/>
        </div>
        <div className="library-card-content">
        <div className="card-meta">
        <span>{typeLabels[item.type]}
        </span>{item.year &&
                <b>{item.year}
                </b>}<span className="delivery-label" title={record.deliveryError || record.workspaceName}>
                  {record.delivery === "saved" ? "Tersimpan di HighTex" : record.delivery === "queued" ? "Dalam antrean" : record.delivery === "error" ? "Perlu diperbaiki" : "Belum dikirim"}
                </span>
        </div>
        <button className="card-title" onClick={() => void work("open", async () => openRecord(record))}>{item.title}
        </button>
        <p>{nameText(item.authors) || "Nama belum tersedia"}{item.publication && ` · ${item.publication}`}
        </p>
        <div className="card-tags">{record.collection &&
                <span>
                <FolderOpen size={10}/>{record.collection}
                </span>}{record.tags.map(tag => <span key={tag}>#{tag}
            </span>)}
        </div>
        </div>
        <button className={`icon-button star-button ${record.starred ? "starred" : ""}`} aria-label={record.starred ? "Hapus dari favorit" : "Tambah favorit"} onClick={() => void work("star", async () => { await libraryRequest("save", { ...record, starred: !record.starred }); await reloadLibrary(); })}>
        <Star size={15} fill={record.starred ? "currentColor" : "none"}/>
        </button>
        {(record.delivery !== "saved" || record.workspaceId !== connection.workspace?.id) && <button className="button secondary compact" aria-label={`Simpan ${item.title} ke HighTex`} onClick={() => sendRecords([record.id])}>Simpan</button>}
        </article>)}
    </div>
        {!filtered.length &&
            <div className="empty-state">
            <div className="empty-illustration">
            <BookOpen size={32} strokeWidth={1.2}/>
            <i />
            <i />
            </div>
            <h2>{records.length ? "Tidak ada hasil." : "Belum ada referensi."}
            </h2>
            <p>{records.length ? "Ubah kata pencarian atau filter pustaka." : "Referensi yang Anda simpan akan muncul di sini."}
            </p>
            <button className="button primary" onClick={() => { if (records.length) {
                setQuery("");
                setType("");
                setCollection("");
                setFavorite(false);
            }
            else
                setView("import"); }}>{records.length ? "Reset filter" : "Impor referensi"}
            <ArrowUpRight size={14}/>
            </button>
            </div>}
      
    </div>);
}
