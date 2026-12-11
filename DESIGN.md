# DESIGN.md — StocklyInventory

Panduan sistem desain resmi untuk **StocklyInventory** (`stocklyinventory.web.id`). Dokumen ini menjadi kontrak visual tunggal agar halaman publik maupun seluruh layar aplikasi tetap bersih, terstruktur, fungsional, dan bebas dari pola generik (*anti-slop*).

---

## 1. Arah Desain (*tasteskill v2*)

Proyek ini menggabungkan dua mode dalam satu palet dan satu keluarga huruf:

1. **Halaman Publik (`/` sebelum masuk)** — Mode **Landing (`product-performs`)**:
   - *Ide inti*: Produk menunjukkan cara kerjanya langsung di halaman depan melalui fragmen antarmuka interaktif (`data-ui`) berskala nyata, bukan kolase gambar pasif atau klaim pemasaran kosong.
   - *Inspirasi struktur*: Header bersih, hero terpusat dengan CTA jelas + pratinjau aplikasi interaktif di bawahnya, diikuti daftar kemampuan interaktif, simulasi 4 tahap Stock Opname berbasis slider, tanya jawab berindeks, dan langkah awal langsung ke akun — dengan identitas visual Stockly sendiri (merah crimson + batu hangat), **tanpa** palet biru-kuning maupun elemen dekoratif kloningan.
2. **Layar Aplikasi (`Beranda`, `Data Barang`, `Stock Opname`, `Laporan`, `Profil Toko`, `Kritik & Saran`, `Admin`, `Pengaturan`)** — Mode **App Screen (`framed-sheet`)**:
   - *Ide inti*: Chrome aplikasi membentuk bingkai huruf **L** gelap kontras tinggi (**Obsidian Ink `#14161a`**) yang menyatukan sidebar dan topbar **tanpa garis pemisah di antara keduanya**. Area kerja utama duduk di atas lembar mist lembut (`#f1f3f6`) dengan jarak `8px` dari tepi kanan dan bawah, sudut `16px`, tepi `1px solid #262932`, sehingga setiap kartu putih (`#ffffff`) dan KPI berwarna semantik tampil menonjol **tanpa bayangan**.
3. **Bab Warna Halaman Publik (*Colour Fields* — Tanpa Kesan Bendera Merah-Putih):**
   - **Logo Merek**: Kubus merah `#dc2626` dengan ikon kubus putih dipertahankan konsisten di header publik, modal akun, dan sidebar aplikasi.
   - **Hero (`#preview`)**: Latar **Obsidian Ink (`#14161a`)** yang tegas dengan tipografi putih dan tombol merah Stockly, membelah ke latar **Cool Steel Mist (`#e8ebf0`)** di bawah fragmen pratinjau aplikasi.
   - **Kemampuan (`#kemampuan`)**: Latar **Cool Steel Mist (`#e8ebf0`)** dengan sorotan merah Stockly `#dc2626` saat baris dipilih.
   - **Alur Opname (`#alur-opname`)**: Latar **Warehouse Teal (`#134e4a`)** dengan teks putih-mint dan kartu pratinjau putih.
   - **Tanya Jawab (`#tanya-jawab`)**: Latar **Warm Pearl (`#f0efec`)** dengan panel jawaban putih.
   - **CTA & Footer**: Latar **Obsidian Ink (`#14161a`)** dengan ubin aksen **Warehouse Teal (`#0f766e`)**.

---

## 2. Token Warna (`:root`)

Warna dikunci agar merek tetap dikenali sebagai **Stockly** sambil menjaga area kerja tetap tenang:

| Token | Nilai Hex | Peran |
| --- | --- | --- |
| `--chrome` | `#14161a` | Bingkai L-frame sidebar/topbar & latar pembuka hero |
| `--teal-field` | `#134e4a` | Bidang warna bab Alur Opname (Warehouse Teal) |
| `--mist-field` | `#e8ebf0` | Latar Cool Steel Mist pada bab Kemampuan |
| `--pearl-field` | `#f0efec` | Latar Warm Pearl pada bab Tanya Jawab |
| `--sheet-bg` | `#f1f3f6` | Dasar lembar kerja aplikasi agar kartu putih menonjol |
| `--ground` | `#f4f5f7` | Latar permukaan lembut di dalam komponen |
| `--surface` | `#ffffff` | Kartu, panel datar, & kotak dialog |
| `--raised` | `#eceef1` | Bidang interaktif sekunder |
| `--active` | `#fef2f2` | Tint peringatan & aksi merah |
| `--border` | `#e2e5ec` | Garis tepi panel dan input |
| `--rule` | `#eef0f4` | Pemisah baris tabel horizontal |
| `--control` | `#cfd4de` | Garis tombol sekunder & input interaktif |
| `--text` | `#141413` | Teks utama, angka KPI, judul halaman |
| `--muted` | `#52565e` | Teks pendukung, label tabel, subjudul |
| `--faint` | `#6c7079` | Metadata, satuan angka, placeholder |
| `--accent` | `#dc2626` | Logo kubus Stockly, tombol aksi utama, status kritis |
| `--accent-hover` | `#a61616` | Kondisi hover tombol utama |
| `--accent-soft` | `#fef2f2` | Tint lembut untuk sorotan merek & peringatan stok |
| `--accent-ink` | `#7f1d1d` | Teks kontras tinggi di atas `--accent-soft` |
| `--positive` | `#1f7a4c` | Stok aman, selesai opname, selisih nol |
| `--warning` | `#a16207` | Stok menipis, mendekati kedaluwarsa |
| `--negative` | `#c4242a` | Stok habis, selisih kurang, aksi hapus/reset |

**Anggaran warna:** Di dalam aplikasi, warna merah hanya dipakai pada logo, tombol aksi utama, indikator menu aktif, dan penanda status data (maksimal ~3–5% area layar). Di luar itu, antarmuka tetap netral.

---

## 3. Tipografi

* **Huruf utama:** `"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` (bobot `400`, `500`, `600`, `700`).
* **Huruf kode literal:** `"IBM Plex Mono", monospace` — **hanya** di dalam elemen `<code>` untuk kode barang (`SKU`), nomor resi/ID, dan token konfirmasi.
* **Angka:** Semua KPI, tabel stok, nilai rupiah, dan selisih opname wajib memakai `font-variant-numeric: tabular-nums` dan rata kanan pada kolom angka.
* **Skala ukuran:**
  * Landing `h1`: `clamp(2rem, 3.6vw, 3.25rem)`, `line-height: 1.08`, `letter-spacing: -0.03em`, maksimal 2 baris di semua lebar layar.
  * App Title (`h1`): `22px`, bobot `600`, `letter-spacing: -0.02em`.
  * Section / Panel Heading (`h2`): `15px`–`16px`, bobot `600`.
  * KPI Value: `26px`–`28px`, bobot `600` (`tabular-nums`).
  * Body UI: `13px`–`14px` (landing body `16px`–`17px`).
  * Caption / table header: `12px`–`13px` dalam *sentence case* (hindari huruf kapital kecil berjarak lebar / *tracked micro-labels*).

---

## 4. Layout & Komponen

* **Shell Desktop (`>= 960px`):**
  * Sidebar kiri lebar `232px` dengan latar `--chrome` (`#17181c`), tanpa border kanan.
  * Topbar tinggi `52px` di atas `--chrome` (`#17181c`), tanpa border bawah.
  * `.main-sheet` membungkus konten halaman dengan `background: var(--surface)`, `border: 1px solid #2b2d34`, `border-radius: 16px`, `margin: 0 8px 8px 0`, `padding: 24px`, tanpa bayangan.
* **Shell Mobile (`<= 959px`):**
  * L-frame menyatu menjadi kanvas putih penuh dengan topbar `52px` dan navigasi bawah datar (`1px solid var(--border)`, tanpa *backdrop-filter blur*).
* **Strip KPI (Beranda & Laporan):**
  * 4 metrik digabung dalam satu strip datar berbatas `1px solid var(--border)` dengan pemisah vertikal internal `1px` — tanpa kotak ikon warna-warni dan tanpa sparkline hiasan.
* **Tabel Data:**
  * Header netral tanpa latar abu-abu penuh atau garis tebal, pemisah baris tipis `--rule`, tanpa *zebra striping*, kolom identitas terlebar, angka rata kanan, tombol aksi pil datar (`± Stok`, `Barcode`, `Edit`, `Hapus`).
* **Fragmen Interaktif (`data-ui`):**
  * Semua pratinjau aplikasi di halaman landing diberi atribut `data-ui` dan dirender dengan komponen HTML aktif yang benar-benar bisa diklik, difilter, dan dihitung langsung oleh pengunjung.

---

## 5. Aturan Larangan (*Anti-Slop Gate*)

Setiap perubahan HTML/CSS/JS harus lulus `lint.mjs` dan `inspect.mjs`:

1. **Dilarang gradien** pada latar halaman, tombol, maupun teks.
2. **Dilarang bayangan (`box-shadow`) pada elemen diam** — bayangan ringan hanya boleh untuk elemen mengambang nyata (dialog modal, menu dropdown, toast).
3. **Dilarang efek kaca (`backdrop-filter: blur`)** pada kartu atau navigasi bawah.
4. **Dilarang warna ungu / indigo (`violet`, `purple`, `#6254d9`)**.
5. **Dilarang emoji sebagai ikon antarmuka** — gunakan SVG garis bersih (`stroke-width: 1.75`) atau penanda teks singkat.
6. **Dilarang *eyebrow label*, angka urut dekoratif (`01/02/03`), atau *tiny tracked caps***.
7. **Dilarang animasi berkedip terus-menerus (`animate-pulse` / `animate-bounce`)** kecuali indikator pemindai aktif di dalam kamera barcode saat menyala.
8. **Dilarang teks memanjang terlalu banyak dengan *em-dash* (`—`)** pada salinan UI.

