# PKL Companion

Pencatat aktivitas PKL pribadi. Local-first, offline-first, tanpa backend, tanpa akun, tanpa sinkronisasi otomatis. Data disimpan di IndexedDB (Dexie) pada browser masing-masing perangkat.

## Fitur
Dashboard · Jurnal aktivitas (daftar + kalender, catat cepat, duplikat, isi riwayat tanggal lampau) · Tugas mingguan · Jurnal belajar · Review mingguan (draf otomatis dari data nyata, bisa diedit) · Cari & riwayat · Laporan (CSV, cetak/PDF) · Backup/Restore JSON (Replace & Merge dengan deteksi konflik dan tombstone) · PWA.

## Instalasi & menjalankan
Butuh Node.js 20+ dan npm.

```bash
npm install
npm run dev        # http://localhost:5173
npm run test       # Vitest
npm run build      # hasil di dist/
npm run preview    # uji build produksi (service worker aktif)
```

Tidak ada tabel/SQL yang perlu dibuat. Database dibuat otomatis saat pertama dibuka.

## Backup & restore
Menu **Data**:
1. **Unduh backup** → `pkl-companion-backup-YYYY-MM-DD.json`. Lakukan rutin dan simpan di luar perangkat.
2. **Impor** → berkas divalidasi (JSON, versi format, skema, UUID, ID ganda). Berkas tidak valid ditolak tanpa mengubah data lokal. Pratinjau menampilkan baru / sudah ada / lebih baru / konflik / terhapus.
3. **Merge**: ID baru disisipkan, ID sama dengan isi sama dilewati, isi berbeda menjadi konflik yang harus kamu pilih (pertahankan lokal / pakai impor / bandingkan field). Tombstone penghapusan dihormati dan tidak pernah dibuang, jadi data yang sudah dihapus tidak muncul lagi dari backup lama.
4. **Replace**: snapshot pengaman disimpan dulu (di Riwayat Impor, dan diunduh sebagai berkas), lalu seluruh tabel diganti dalam satu transaksi (semua-atau-tidak-sama-sekali). Snapshot bisa dipulihkan dari Riwayat Impor (3 terakhir disimpan).

Memindahkan data antar perangkat: Unduh di perangkat A → kirim berkas (kabel, drive, dsb.) → Impor di perangkat B.

## Instal di ponsel
PWA butuh *secure context* (HTTPS, atau `localhost`).

- **Desktop**: `npm run dev` atau `npm run preview`, buka `http://localhost:...`. Ikon "Instal" di bilah alamat Chrome/Edge.
- **HP lewat LAN (HTTPS lokal)**: pasang [mkcert](https://github.com/FiloSottile/mkcert), buat sertifikat untuk IP laptop (`mkcert 192.168.x.x`), lalu jalankan Vite dengan `server.https` (`key`/`cert` dari mkcert) dan `--host`. CA mkcert harus dipasang dan dipercaya di HP agar instal PWA diizinkan.
- **Hosting statis HTTPS tanpa backend**: unggah isi `dist/` ke GitHub Pages / Netlify / Cloudflare Pages. Aplikasi memakai `HashRouter` dan `base: './'`, jadi tidak butuh aturan rewrite dan bisa di subfolder.

**Deploy otomatis ke GitHub Pages:** `.github/workflows/deploy.yml` menjalankan tes, build, dan deploy tiap `git push` ke `main`. Aktifkan sekali di repo: *Settings → Pages → Source: GitHub Actions*. URL: `https://<username>.github.io/pkl-companion/`. Jika tes gagal, deploy dibatalkan. Jangan commit berkas backup JSON (sudah di `.gitignore`).

Setelah dibuka sekali dan ter-cache, aplikasi berjalan offline. Di Android Chrome: menu ⋮ → *Instal aplikasi*. Di iOS Safari: Bagikan → *Tambahkan ke Layar Utama*.

**Penting:** data tiap perangkat terpisah. Memasang PWA yang sama di dua perangkat tidak membagikan data.

## Keputusan desain
- Tanggal `yyyy-MM-dd`, waktu ISO 8601 UTC. ID = UUID.
- Hapus = soft delete (`deletedAt`) + baris di `deletion_tombstones`, dalam satu transaksi.
- Minggu kerja didefinisikan pengguna (Pengaturan), jumlah hari bebas; "Buat otomatis" hanya membuat blok 7 hari sebagai titik awal.
- PDF lewat dialog cetak browser (*Simpan sebagai PDF*), tanpa library PDF.
- Konflik hapus vs ubah: jika perubahan lebih baru dari penghapusan, dianggap konflik (tidak ditimpa diam-diam).
- Teks pengguna selalu dirender sebagai teks (React escape), tidak pernah HTML.
- Skema DB v3. v2: indeks `technologies`. v3: `activities.images`. Migrasi v1→v2→v3 diuji.
- Foto aktivitas: maks 5 per aktivitas, dikompres di browser (sisi terpanjang 1280 px, JPEG), EXIF/GPS terbuang. Disimpan sebagai data URL di rekaman aktivitas, jadi ikut backup, merge, dan deteksi konflik tanpa tabel baru. Hanya `data:image/(jpeg|png|webp);base64` yang diterima (validasi Zod, juga saat impor), sehingga URL luar atau SVG tidak bisa masuk. Foto tidak ikut CSV/laporan cetak.
- UI Bahasa Indonesia; nama field JSON/CSV backup tetap Inggris agar portabel.

## Struktur
```
src/db        Dexie schema+migrasi, model Zod, repo (CRUD, tombstone)
src/lib       backup (export/validasi/merge/replace), filter, stats, csv, weeks
src/features  activities tasks learning reviews dashboard search reports data setup
src/tests     Vitest + fake-indexeddb + React Testing Library
```

## Pengujian
`npm run test` → 28 tes: CRUD, validasi, soft delete/tombstone, migrasi v1→v2, export/import, penolakan berkas rusak, Replace (+rollback saat gagal, +pemulihan snapshot), Merge, konflik, tombstone, integritas, statistik dashboard, filter, draf review, CSV, UI (wizard, CRUD aktivitas, XSS-sebagai-teks).

**Diverifikasi sekali lewat Edge headless (CDP), bukan tes otomatis di repo:** pada build produksi, service worker aktif, manifest valid (3 ikon, `standalone`), reload saat offline tetap menampilkan aplikasi, dan semua 10 rute di 1366×768, 390×844, 768×1024 tanpa overflow horizontal serta tanpa error konsol. **Belum diverifikasi:** dialog instal PWA di perangkat sungguhan, tampilan di iOS Safari, alur impor/ekspor lewat pemilih berkas di browser sungguhan (logikanya diuji via Vitest).

## Batasan yang diketahui
- Tidak ada sinkronisasi; pemindahan data manual lewat JSON.
- Backup tidak dienkripsi. Foto membuat file backup membesar (±100–150 KB per foto); batas impor 200 MB.
- Foto HEIC (iPhone) hanya bisa dipakai jika browser sanggup mendekodenya; kalau tidak, muncul pesan error.
- Storage browser bisa dihapus oleh pengguna/browser (terutama mode privat, atau iOS jika tidak dipakai lama). Backup rutin.
- Bundel JS ±980 KB (Recharts); belum di-code-split.
- Merge tidak menggabungkan field per-field; konflik dipilih per rekaman.
- Hanya satu `Settings` global; pada merge, minggu dari backup yang belum ada ditambahkan, pengaturan lokal lainnya dipertahankan.
- `npm audit` melaporkan 4 temuan moderat pada `glob`/`minimatch` di dalam `workbox-build` (alat build vite-plugin-pwa). Hanya berjalan saat build, tidak masuk bundel aplikasi.
- Tidak ada tes end-to-end di browser nyata (Playwright di luar lingkup).
