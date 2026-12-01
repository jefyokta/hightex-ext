import { ChevronDown, Plus, Trash2, ArrowUp, ArrowDown, BookOpen, Fingerprint, SlidersHorizontal } from "lucide-react";
import type { ExternalReferenceName } from "../../shared/external-reference";
import { type ReferenceDraft } from "../translator/citation-model";
import { typeLabels } from "./reference-model";
type TextField = Exclude<keyof ReferenceDraft, "authors" | "editors" | "original">;
export function ReferenceEditor({ draft, onChange }: {
    draft: ReferenceDraft;
    onChange(draft: ReferenceDraft): void;
}) {
    const update = (field: TextField, value: string) => {
        const next = { ...draft, [field]: value };
        if (field === "publishedDate")
            next.year = value.split("-")[0];
        if (field === "year" && next.publishedDate)
            next.publishedDate = [value, ...next.publishedDate.split("-").slice(1)].join("-");
        onChange(next);
    };
    const field = (name: TextField, label: string, placeholder = "", wide = false) => <label className={wide ? "field wide" : "field"} key={name}>
    <span>{label}</span>
    <input name={name} value={draft[name]} onChange={event => update(name, event.target.value)} placeholder={placeholder} inputMode={name === "year" ? "numeric" : undefined} maxLength={name === "year" ? 4 : 3000}/>
  </label>;
    return <div className="reference-fields" data-metadata-editor>
    <div className="field-grid">
      <label className="field wide"><span>Judul</span><textarea name="title" rows={2} value={draft.title} onChange={event => update("title", event.target.value)} placeholder="Judul artikel, buku, atau halaman…" maxLength={3000}/></label>
      <label className="field"><span>Jenis referensi</span><select name="type" value={draft.type} onChange={event => update("type", event.target.value)}>{Object.entries(typeLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}</select></label>
      {field("year", "Tahun terbit", "Contoh: 2026")}
    </div>
    <section className="editor-section authors-section"><div className="section-heading"><h3>Penulis</h3></div>
      <NamesEditor role="authors" names={draft.authors} onChange={names => onChange({ ...draft, authors: names })}/>
    </section>
    <details className="disclosure editor-section advanced-fields"><summary>Detail referensi<ChevronDown size={13}/></summary>
      <div className="field-grid">{field("publishedDate", "Tanggal publikasi", "YYYY-MM-DD")}{field("key", "Citation key", "doe2026research")}</div>
      <details className="disclosure"><summary>Editor <span>{draft.editors.length || "Opsional"}</span><ChevronDown size={13}/></summary><NamesEditor role="editors" names={draft.editors} onChange={names => onChange({ ...draft, editors: names })}/></details>
    <details className="disclosure editor-section"><summary><BookOpen size={14}/> Detail publikasi<span>Detail</span><ChevronDown size={13}/></summary>
      <div className="field-grid">{field("publication", "Jurnal / buku / prosiding", "Nama publikasi", true)}{field("publisher", "Penerbit")}{field("publisherPlace", "Kota penerbit")}{field("volume", "Volume")}{field("issue", ["book", "chapter"].includes(draft.type) ? "Nomor seri" : "Nomor / issue")}{field("pages", "Halaman", "12-28")}{field("edition", "Edisi")}</div>
    </details>
    <details className="disclosure editor-section"><summary><Fingerprint size={14}/> Identitas & sumber<span>Detail</span><ChevronDown size={13}/></summary>
      <div className="field-grid">{field("doi", "DOI", "10.xxxx/…", true)}{field("url", "URL sumber", "https://…", true)}{field("isbn", "ISBN")}{field("issn", "ISSN")}{field("language", "Bahasa", "id / en")}{field("accessedDate", "Tanggal akses", "YYYY-MM-DD")}</div>
    </details>
    <details className="disclosure editor-section"><summary><SlidersHorizontal size={14}/> Tambahan <span>Judul singkat & catatan</span><ChevronDown size={13}/></summary><div className="field-grid">{field("shortTitle", "Judul singkat", "", true)}<label className="field wide"><span>Catatan bibliografi</span><textarea name="notes" rows={3} value={draft.notes} onChange={event => update("notes", event.target.value)} placeholder="Keterangan tambahan tentang publikasi…"/></label></div></details>
    </details>
  </div>;
}
function NamesEditor({ names, onChange, role }: {
    names: ExternalReferenceName[];
    onChange(names: ExternalReferenceName[]): void;
    role: "authors" | "editors";
}) {
    const replace = (index: number, value: ExternalReferenceName) => onChange(names.map((name, current) => current === index ? value : name));
    const move = (index: number, direction: number) => { const next = [...names]; [next[index], next[index + direction]] = [next[index + direction], next[index]]; onChange(next); };
    return <div className="names-editor" data-name-role={role}>
    {!names.length && <p className="empty-names">{role === "authors" ? "Penulis belum ditemukan." : "Belum ada editor."}</p>}
    {names.map((name, index) => <div className="name-row" key={index}>
      <span className="name-index">{String(index + 1).padStart(2, "0")}</span>
      <div className="name-inputs"><select aria-label={`Jenis nama ${index + 1}`} value={typeof name === "string" ? "literal" : "person"} onChange={event => replace(index, event.target.value === "literal" ? typeof name === "string" ? name : [name.firstName, name.lastName].filter(Boolean).join(" ") : typeof name === "string" ? { firstName: "", lastName: name } : name)}><option value="person">Personal</option><option value="literal">Nama lengkap / organisasi</option></select>
        {typeof name === "string" ? <input aria-label={`Nama ${role} ${index + 1}`} value={name} placeholder="Nama sesuai sumber" onChange={event => replace(index, event.target.value)}/> : <div className="name-pair"><input aria-label={`Nama depan ${index + 1}`} value={name.firstName} placeholder="Nama depan" onChange={event => replace(index, { ...name, firstName: event.target.value })}/><input aria-label={`Nama belakang ${index + 1}`} value={name.lastName} placeholder="Nama belakang" onChange={event => replace(index, { ...name, lastName: event.target.value })}/></div>}</div>
      <div className="name-actions"><button className="icon-button tiny" title="Naikkan urutan" aria-label={`Naikkan ${role} ${index + 1}`} disabled={!index} onClick={() => move(index, -1)}><ArrowUp size={12}/></button><button className="icon-button tiny" title="Turunkan urutan" aria-label={`Turunkan ${role} ${index + 1}`} disabled={index === names.length - 1} onClick={() => move(index, 1)}><ArrowDown size={12}/></button><button className="icon-button tiny danger-text" title="Hapus nama" aria-label={`Hapus ${role} ${index + 1}`} onClick={() => onChange(names.filter((_, current) => current !== index))}><Trash2 size={12}/></button></div>
    </div>)}
    <div className="name-add"><button className="text-button" onClick={() => onChange([...names, { firstName: "", lastName: "" }])}><Plus size={13}/>{role === "authors" ? "Tambah penulis" : "Tambah editor"}</button><button className="text-button muted" onClick={() => onChange([...names, ""])}>+ Organisasi / nama lengkap</button></div>
  </div>;
}
