# HighTex Reference Connector

Simpan referensi dari browser langsung ke HighTex Desktop.

## Mulai

1. Buka HighTex Desktop dan aktifkan workspace tujuan.
2. Buka halaman publikasi, lalu klik ikon HighTex di Chrome.
3. Periksa judul, penulis dan tahun, lalu klik **Simpan ke HighTex**.

Workspace yang tersambung terlihat di bagian bawah popup. Referensi langsung
masuk ke pustaka Desktop tanpa form penyimpanan kedua. **Tersimpan di HighTex**
berarti Desktop sudah mengonfirmasi penulisan ke pustakanya.

Jika Desktop belum terbuka, tombol simpan meminta Chrome membuka HighTex.
Referensi tetap berada dalam antrean sampai Desktop tersedia. Pengiriman ulang
memakai ID yang sama agar koneksi terputus tidak membuat duplikat. Jika belum
ada workspace aktif, pilih workspace di Desktop terlebih dahulu.

## Metadata dan fallback

Pengambilan halaman memakai registry translator yang sudah ada. IEEE memakai
ekspor BibTeX aslinya dengan fallback metadata halaman; ScienceDirect dapat
melengkapi nama dari halaman. Scraper umum membaca Highwire, Dublin Core,
JSON-LD, judul dokumen, heading dan URL. Penulis dan tahun yang tidak ditemukan
perlu dilengkapi di popup sebelum referensi dapat disimpan ke Desktop.

**Detail referensi** berisi jurnal, penerbit, volume, nomor, halaman, editor,
identitas publikasi, tanggal dan catatan. Tab **BibTeX** dan **Pratinjau** tetap
tersedia. Draft yang sedang diedit dipulihkan saat popup dibuka kembali.

## Google Scholar, DOI dan berkas

- Pada hasil atau profil Scholar, klik **Simpan ke HighTex** untuk menyimpan
  langsung. Checkbox dan toolbar mendukung beberapa hasil yang terlihat.
- Pada dialog **Cite**, gunakan **Export BibTeX to HighTex** untuk metadata yang
  lebih lengkap. Hasil ekspor langsung dikirim ke Desktop.
- Tab **Impor** menerima DOI, berkas atau teks BibTeX. Tombol simpan mengirimkan
  referensi ke Desktop tanpa ekspor dan impor berkas ulang.

Scholar mendukung `.com`, `.co.id`, `.co.uk`, `.co.in` dan `.com.au`.
Login atau verifikasi Scholar tetap ditangani pada halaman Scholar.

## Riwayat

**Riwayat** menunjukkan referensi yang dikirim dari profil Chrome ini, beserta
status **Tersimpan di HighTex**, **Dalam antrean**, **Perlu diperbaiki**, atau
**Belum dikirim** untuk data lama. Referensi lama bisa dikirim langsung dari
riwayat menggunakan tombol **Simpan**, termasuk pilihan beberapa referensi.
Pencarian, favorit, koleksi, tag dan ekspor BibTeX tetap tersedia.

Menghapus riwayat browser tidak menghapus referensi di Desktop. Riwayat yang
sudah terkonfirmasi menyimpan identitas workspace tujuan dan kunci referensinya.

## Pasang atau perbarui

Untuk memasang dari tag/rilis GitHub, unduh aset
**hightex-chrome-extension-v<versi>.zip** dari
[Releases](https://github.com/jefyokta/hightex-ext/releases), lalu ekstrak.
Di `chrome://extensions`, aktifkan **Developer mode**, pilih **Load unpacked**,
dan pilih folder hasil ekstrak yang berisi `manifest.json`.

Arsip otomatis **Source code (zip)** / **Source code (tar.gz)** berisi source
yang belum dibuild. Memuat folder seperti `hightex-ext-2.1.1` langsung di Chrome
akan menyebabkan error `Could not load javascript 'scholar.js'`.
Untuk memasang dari source, jalankan:

```sh
bun install --frozen-lockfile
bun run build
```

Build menghasilkan folder `dist` dan file `dist.crx`. Packaging menggunakan
Chrome/Chromium yang terpasang; `CHROME_PATH` bisa menentukan executable-nya.
Signing key dibuat sekali di `.keys/hightex.pem` dan dipakai kembali. Simpan
backup key tersebut. Untuk build folder saja, gunakan `bun run build:unpacked`.
Setelah build, `bun run pack:zip` menghasilkan ZIP siap distribusi tanpa Chrome
atau signing key.

Di `chrome://extensions`, aktifkan **Developer mode**, pilih **Load unpacked**
dan pilih **dist**. Klik **Reload** setelah memperbarui build. Gunakan Desktop
yang sudah memuat connector lokal versi ini. Extension membutuhkan akses ke
`127.0.0.1` untuk berkomunikasi dengan Desktop.

CRX dapat dibuat secara lokal, tetapi instalasi di luar Web Store pada Chrome
Windows/macOS dibatasi. Untuk pengembangan gunakan **Load unpacked**. Lihat
[aturan distribusi Chrome](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions).

## CI build

Push tag `v*` menjalankan pemeriksaan dan build, menyamakan versi manifest paket
dengan tag, lalu menerbitkan ZIP hasil build sebagai aset GitHub Release.

Artifact `hightex-chrome-extension` berisi extension unpacked. Ekstrak ZIP, lalu
pilih folder yang berisi `manifest.json` melalui **Load unpacked** di Chrome.
CI menjalankan `bun run build:unpacked` tanpa packaging CRX atau signing secret.
Build CRX tetap tersedia secara lokal melalui `bun run build` atau `bun run pack:crx`.

## Pengembangan

[Arsitektur dan kepemilikan modul](architecture.md).

```sh
bun run test:connector
bun run build
```

Kedua proyek membawa kontrak `shared/external-reference.ts` dan
`shared/reference-connector.ts`. UI cloud lama tetap di luar build connector.
