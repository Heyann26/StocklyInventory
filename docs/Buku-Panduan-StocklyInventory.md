# Buku Panduan Pengguna StocklyInventory

**Aplikasi:** StocklyInventory (`https://www.stocklyinventory.web.id`)  
**Versi:** 1.1.0 (PC, Tablet, & Mobile)  
**Pengembang:** Muhammad Febriansyah  

---

## Daftar Isi

1. [Bab 1 — Pengenalan StocklyInventory](#bab-1--pengenalan-stocklyinventory)
2. [Bab 2 — Daftar Akun, Masuk, & Pengelolaan Akun](#bab-2--daftar-akun-masuk--pengelolaan-akun)
3. [Bab 3 — Pengaturan Awal: Profil Toko & Kop Dokumen](#bab-3--pengaturan-awal-profil-toko--kop-dokumen)
4. [Bab 4 — Memahami Dashboard & Peringatan Stok](#bab-4--memahami-dashboard--peringatan-stok)
5. [Bab 5 — Mengelola Data Barang (Inventory)](#bab-5--mengelola-data-barang-inventory)
6. [Bab 6 — Cara Mendaftarkan, Memindai, & Mencetak Barcode](#bab-6--cara-mendaftarkan-memindai--mencetak-barcode)
7. [Bab 7 — Pesanan Keluar, Surat Jalan, & Struk Thermal](#bab-7--pesanan-keluar-surat-jalan--struk-thermal)
8. [Bab 8 — Melakukan Pencocokan Fisik (Stock Opname)](#bab-8--melakukan-pencocokan-fisik-stock-opname)
9. [Bab 9 — Laporan Inventaris (Reports)](#bab-9--laporan-inventaris-reports)
10. [Bab 10 — Settings, Reset Data, Feedback, & Menu Admin](#bab-10--settings-reset-data-feedback--menu-admin)

---

## Ringkasan Urutan Mulai Cepat (5 Menit Pertama)

1. **Buat Akun:** Daftar akun dengan Nama Pengguna unik dan Email aktif, lalu masuk ke dashboard.
2. **Lengkapi Profil Toko:** Isi nama toko, logo, alamat gudang, dan telepon agar kop Surat Jalan serta label otomatis terisi.
3. **Input Produk & Barcode:** Tambahkan produk lewat menu **Inventory** (satuan, scan kamera, atau Import CSV Excel).
4. **Operasional Harian & Opname:** Gunakan **Scan Barcode** & **Pesanan Baru** untuk transaksi harian, lalu cek rutin di **Stock Opname** dan **Reports**.

---

## Bab 1 — Pengenalan StocklyInventory

**StocklyInventory** adalah sistem berbasis web untuk membantu pemilik usaha, admin gudang, maupun staf toko mengelola persediaan barang secara teratur melalui PC, tablet, maupun HP.

### Fungsi Utama Aplikasi
- **Pencatatan Stok Real-Time:** Mengetahui jumlah barang tersedia, stok menipis, stok habis, serta tanggal kedaluwarsa terdekat.
- **Pemindai & Pembuat Barcode:** Memindai barcode kemasan pabrik langsung dari kamera atau alat scanner, serta mencetak label Barcode/QR untuk barang yang belum memiliki kode.
- **Alur Pesanan & Dokumen Pengiriman:** Mencatat pengiriman barang mulai dari pengemasan hingga faktur selesai, lengkap dengan cetak **Surat Jalan (A4)** dan **Struk Thermal (58mm/80mm)**.
- **Stock Opname:** Menghitung stok fisik di rak dan membandingkannya dengan data sistem secara berkala.
- **Laporan Excel/CSV:** Mengunduh daftar barang dan laporan selisih opname dalam format rapi yang langsung terbuka di Microsoft Excel.

---

## Bab 2 — Daftar Akun, Masuk, & Pengelolaan Akun

### 1. Mendaftar Akun Baru
1. Buka `https://www.stocklyinventory.web.id` dan pilih tab **Daftar akun**.
2. Masukkan **Nama Pengguna**. Setiap pengguna memiliki nama unik—jika nama sudah terpakai, sistem memberi tanda peringatan dan menampilkan **rekomendasi nama yang masih tersedia** untuk langsung diklik.
3. Masukkan alamat **Email** aktif (1 email untuk 1 akun) dan **Kata sandi** minimal 8 karakter.
4. Klik **Buat Akun Baru** untuk langsung masuk ke workspace pribadi Anda (data setiap akun terisolasi dan aman).

### 2. Masuk & Lupa Kata Sandi
- Anda dapat masuk menggunakan **Email** maupun **Nama Pengguna**.
- Jika lupa kata sandi, klik **Lupa kata sandi?**, masukkan email terdaftar, lalu masukkan **kode verifikasi 6 digit** yang dikirim ke email untuk membuat sandi baru.

### 3. Pusat Akun (Ganti Akun, Tambah Akun, & Keluar)
Klik ikon profil di **pojok kanan atas** layar untuk membuka menu **Kelola Akun**:
- **Beralih Cepat:** Pindah antar akun (misalnya akun Admin dan akun Staf) dalam satu perangkat tanpa mengetik ulang kata sandi.
- **+ Tambah Akun Lain:** Menyimpan akun tambahan pada perangkat yang sama.
- **Profil Toko →:** Pintasan langsung ke halaman pengaturan identitas toko.
- **Keluar dari Akun:** Mengakhiri sesi akun aktif dengan aman.

---

## Bab 3 — Pengaturan Awal: Profil Toko & Kop Dokumen

Langkah pertama setelah masuk adalah mengisi menu **Profil Toko** agar setiap cetakan resmi membawa identitas bisnis Anda.

1. Buka menu **Profil Toko** di sidebar kiri (atau lewat tombol Menu di HP).
2. Klik **Unggah Logo** untuk memilih gambar logo toko (format PNG, JPG, atau WebP maksimal 2 MB).
3. Isi kolom wajib: **Nama Toko / Perusahaan**, **Nama Penanggung Jawab**, **No. Telepon / WhatsApp**, dan **Alamat Lengkap Gudang**.
4. Isi **Catatan Kaki Dokumen** (misalnya ucapan terima kasih atau syarat retur yang tampil di bagian bawah struk).
5. Periksa tampilan pada kotak **Pratinjau Kop Surat Jalan** di sebelah kanan, lalu klik **Simpan Profil Usaha**.

---

## Bab 4 — Memahami Dashboard & Peringatan Stok

| Komponen Dashboard | Fungsi & Cara Pakai |
| :--- | :--- |
| **Filter Lokasi & Waktu** | Menyaring ringkasan stok dan aktivitas berdasarkan gudang tertentu serta rentang waktu (`Hari Ini`, `7 Hari`, `Bulan Ini`, `Semua`). |
| **4 Kartu Ringkasan Utama** | Menampilkan **Total Produk** (klik untuk buka Inventory), **Total Stok Fisik**, **Perlu Restock** (klik untuk langsung lihat barang menipis/habis), dan persentase **Produk Aktif**. |
| **Pesanan & Pengiriman** | Menampilkan progres barang keluar dalam 4 kotak status yang bisa diklik langsung untuk memproses pengiriman. |
| **Produk Terlaris** | Menampilkan produk dengan jumlah pengeluaran/penjualan terbanyak. |
| **Mendekati Kedaluwarsa** | Mengurutkan barang yang akan kedaluwarsa (`< 60 hari` atau Mendesak `< 30 hari`) agar segera dikeluarkan lebih dulu (*prinsip FEFO*). |
| **Aktivitas Terbaru** | Catatan real-time mutasi stok dan perubahan akun, dapat difilter berdasarkan tab `Semua`, `Stok`, atau `Akun`. |
| **Ikon Lonceng (Atas)** | Menampilkan daftar singkat produk stok menipis/habis dan kedaluwarsa `< 30 hari`. Titik merah menyala hanya saat ada peringatan aktif. |

---

## Bab 5 — Mengelola Data Barang (Inventory)

### 1. Menambah Produk Satu per Satu
1. Buka menu **Inventory** → klik **Tambah Produk**.
2. Isi **SKU / Kode Barcode** dan **Nama produk** (keduanya wajib diisi).
3. Lengkapi **Kategori**, **Lokasi penyimpanan** (contoh: `Rak A-01`), **Satuan**, **Stok tersedia**, **Stok minimum** (batas pengingat restock), **Harga modal (Rp)**, dan **Tanggal Kedaluwarsa** (opsional).
4. Klik **Simpan**.

### 2. Import Banyak Produk Sekaligus (CSV / Excel)
1. Di halaman **Inventory**, klik **Import CSV**.
2. Klik **Unduh Template CSV** untuk mendapatkan contoh format kolom yang benar.
3. Isi daftar produk Anda di Excel/Sheets lalu simpan sebagai `.csv` (UTF-8).
4. Seret file ke kotak unggah, periksa hasil pratinjau tabel, lalu klik **Mulai Import Produk** (centang opsi perbarui jika ingin menimpa data SKU lama).

### 3. Menambah atau Mengurangi Stok Harian (Mutasi Stok)
Pada baris produk di tabel **Inventory**, klik tombol ikon **`+` (Sesuaikan Stok)**:
- Pilih **Stok masuk** (untuk barang baru datang/restock) atau **Stok keluar** (untuk pemakaian/penjualan langsung).
- Masukkan jumlah dan alasan singkat (contoh: *Pembelian Supplier A*), lalu klik **Simpan Mutasi**.

### 4. Export Data ke Excel
Klik tombol **Export CSV** di kanan atas halaman Inventory untuk mengunduh seluruh daftar katalog dan valuasi barang.

---

## Bab 6 — Cara Mendaftarkan, Memindai, & Mencetak Barcode

Kode barcode setiap produk tersimpan pada kolom **SKU / Kode Barcode**.

### A. Scan Kemasan Produk Pabrik Langsung Masuk Data
1. Dari **Dashboard**, klik tombol merah **Scan Barcode**.
2. Klik **Aktifkan Kamera** lalu arahkan ke barcode kemasan barang *(atau tembak dengan scanner USB/Bluetooth pada kolom input)*.
3. Jika barang belum ada di sistem, akan muncul tombol **+ Daftarkan ke Data**.
4. Klik tombol tersebut—kolom **SKU / Kode Barcode** otomatis terisi angka hasil scan. Lengkapi Nama Produk, Stok, dan Harga → **Simpan**.

### B. Scan Kamera Langsung di Form Tambah Produk
Saat membuka **Inventory → Tambah Produk**, klik tombol **Scan** tepat di sebelah kolom SKU/Barcode untuk menangkap kode kemasan melalui kamera.

### C. Membuat & Mencetak Barcode untuk Barang Sendiri
1. Daftarkan barang dengan kode SKU buatan sendiri (contoh: `KOP-001`).
2. Pada baris produk di tabel **Inventory**, klik tombol ikon **Barcode**.
3. Pilih tipe **Barcode (Code 128)** atau **QR Code**, pilih ukuran stiker (`40x30 mm`, `50x30 mm`, atau `70x40 mm`), dan jumlah cetak (1–12 label).
4. Klik **Cetak Label** lalu tempelkan pada kemasan atau rak barang.

> **Info Perangkat:** Deteksi kamera langsung berjalan optimal pada Chrome/Edge di Android dan laptop. Jika memakai scanner USB/Bluetooth fisik, arahkan kursor ke kolom scan/SKU lalu tembak barcode seperti biasa—sistem mendukung pengisian instan otomatis.

---

## Bab 7 — Pesanan Keluar, Surat Jalan, & Struk Thermal

Gunakan bagian **Pesanan & Pengiriman** di **Dashboard** untuk mencatat pengeluaran barang yang membutuhkan resi, pelacakan pengiriman, dan bukti faktur.

1. Klik **+ Pesanan Baru** → pilih produk berstok, jumlah unit keluar, lokasi asal, tujuan/nama pembeli, dan catatan PO/kurir → klik **Buat Pesanan & Masuk Kemas**.
2. Klik salah satu kotak status (`Siap Dikemas`, `Siap Dikirim`, `Dalam Pengiriman`, atau `Faktur Selesai`) untuk memproses tahapannya:
   - **Siap Dikemas:** Klik **Kemas Paket** setelah barang dipacking.
   - **Siap Dikirim:** Klik **Kirim Pesanan** lalu isi nama ekspedisi & nomor resi.
   - **Dalam Pengiriman:** Klik **Terbitkan Faktur & Selesai** saat pengiriman tuntas—**stok produk otomatis terpotong** pada tahap ini dan nomor faktur dibuat otomatis.
3. Di tahap mana pun, klik tombol **Surat Jalan / Cetak Resi / Cetak Bukti**, pilih format **Surat Jalan (A4)**, **Thermal 58mm**, atau **Thermal 80mm**, lalu klik **Cetak Sekarang**.

---

## Bab 8 — Melakukan Pencocokan Fisik (Stock Opname)

Lakukan **Stock Opname** secara berkala (mingguan/bulanan) agar angka stok di aplikasi selalu sama dengan jumlah barang nyata di rak gudang.

1. Buka menu **Stock Opname** → klik **Mulai Stock Opname**.
2. Isi **Nama sesi** (contoh: *Opname Akhir Bulan Gudang Utama*), **Lokasi**, dan **Penanggung jawab** → klik **Buat Sesi**.
3. Hitung fisik barang di gudang, lalu ketikkan jumlah aslinya pada kolom **Jumlah fisik** di samping nama masing-masing produk.
4. Pilih salah satu tombol akhir:
   - **Simpan Progres:** Menyimpan hitungan sementara jika Anda ingin istirahat dan melanjutkannya nanti (klik *Lanjutkan Hitung* di riwayat sesi).
   - **Selesaikan Sesi:** Menutup sesi opname, mencatat item yang selisih, dan **memperbarui stok tersedia** di sistem sesuai hasil hitungan fisik Anda.

---

## Bab 9 — Laporan Inventaris (Reports)

Buka menu **Reports** untuk meninjau performa dan nilai stok toko:
- **4 Metrik Utama:** Total Nilai Stok (estimasi modal dalam Rupiah), Produk di Bawah Batas, Unit Stok Tersedia, dan Total Produk Terdaftar.
- **Komposisi Stok per Kategori:** Grafik batang perbandingan jumlah stok antar kategori barang.
- **Mutasi Stok Terbaru:** Riwayat kronologis siapa yang menambah atau mengurangi stok beserta alasannya.
- **Perlu Restock Segera:** Daftar otomatis produk yang stoknya di bawah batas minimum beserta saran jumlah pengisian ulang. Klik **+ Restock** untuk langsung menambah stoknya.
- **Unduh Laporan:** Klik tombol ini di kanan atas untuk mengunduh laporan hasil opname & selisih nilai stok dalam format CSV/Excel.

---

## Bab 10 — Settings, Reset Data, Feedback, & Menu Admin

### 1. Menu Settings
- **Notifikasi Perangkat:** Klik **Aktifkan Notifikasi** agar browser/HP menerima peringatan stok menipis (gunakan HTTPS dan pasang ke layar utama jika memakai iPhone).
- **Reset Data Workspace:** Fitur aman untuk membersihkan data akun Anda sendiri apabila ingin memulai ulang pembukuan. Tersedia 4 opsi cakupan (Reset Log Aktivitas, Reset Produk, Reset Transaksi/Opname, atau Reset Menyeluruh). Untuk mencegah ketidaksengajaan, Anda wajib mengetik kata `RESET` sebelum eksekusi.

### 2. Menu Feedback
Pengguna dapat mengirim laporan kendala, saran, atau ide fitur baru melalui menu **Feedback** dan memantau status tindak lanjutnya.

### 3. Menu Admin *(Khusus Pemilik / Role Admin)*
- **Tambah Admin / Staf Baru:** Membuatkan akun staf, manajer, atau admin tambahan langsung dari dashboard.
- **Manajemen Peran (RBAC):** Mengubah peran pengguna terdaftar antara `Admin`, `Manager`, `Staff`, dan `User`.
- **Pantau Feedback & Log Error:** Menandai masukan pengguna menjadi *Selesai* dan memeriksa laporan error teknis aplikasi.

---

> **Checklist Sebelum Menutup Harian:** Pastikan seluruh pesanan berstatus *Dalam Pengiriman* yang sudah sampai telah diklik **Terbitkan Faktur & Selesai** agar stok tercatat akurat, dan cek ikon **Lonceng** untuk memastikan tidak ada barang habis yang terlewat.
