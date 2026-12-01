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

```sh
bun install --frozen-lockfile
bun run build
```

Di `chrome://extensions`, aktifkan **Developer mode**, pilih **Load unpacked**
dan pilih **dist**. Klik **Reload** setelah memperbarui build. Gunakan Desktop
yang sudah memuat connector lokal versi ini. Extension membutuhkan akses ke
`127.0.0.1` untuk berkomunikasi dengan Desktop.

## Pengembangan

[Arsitektur dan kepemilikan modul](architecture.md).

```sh
bun run test:connector
bun run build
```

Kedua proyek membawa kontrak `shared/external-reference.ts` dan
`shared/reference-connector.ts`. UI cloud lama tetap di luar build connector.
