# 📖 Buku Panduan Penggunaan Aplikasi Kasir Toko

Selamat datang di **Aplikasi Kasir Toko (POS Kelontong UMKM)**!
Panduan ini disusun secara berurutan dan mudah dipahami agar **Pemilik Toko** maupun **Kasir** dapat langsung mengoperasikan seluruh fitur aplikasi dengan lancar.

---

## Daftar Isi
1. [Cara Membuka Aplikasi & Mengatur Nama Toko](#1-cara-membuka-aplikasi--mengatur-nama-toko)
2. [Urutan Kerja Harian Kasir (Buka Toko s/d Tutup Toko)](#2-urutan-kerja-harian-kasir-buka-toko-sd-tutup-toko)
3. [Cara Transaksi Jualan di Menu Kasir](#3-cara-transaksi-jualan-di-menu-kasir)
4. [Daftar Tombol Cepat Keyboard (Bisa Kasir Tanpa Mouse!)](#4-daftar-tombol-cepat-keyboard-bisa-kasir-tanpa-mouse)
5. [Cara Input Barang, Satuan Bertingkat, & Barcode (Menu Produk)](#5-cara-input-barang-satuan-bertingkat--barcode-menu-produk)
6. [Cara Mencatat Kulakan, Stok Opname, & Barang Rusak (Menu Stok)](#6-cara-mencatat-kulakan-stok-opname--barang-rusak-menu-stok)
7. [Cara Mencatat Bon Pelanggan & Hutang ke Supplier](#7-cara-mencatat-bon-pelanggan--hutang-ke-supplier)
8. [Cara Mencatat Biaya Toko & Melihat Laporan Untung/Rugi](#8-cara-mencatat-biaya-toko--melihat-laporan-untungrugi)
9. [Cara Backup Data Agar Data Toko Selalu Aman](#9-cara-backup-data-agar-data-toko-selalu-aman)
10. [Tanya Jawab Singkat (FAQ)](#10-tanya-jawab-singkat-faq)

---

## 1. Cara Membuka Aplikasi & Mengatur Nama Toko

### Membuka Aplikasi
- Klik 2 kali ikon **"Kasir Toko"** yang ada di layar **Desktop** komputer Anda.
- Aplikasi akan langsung terbuka penuh dan **tetap bisa digunakan meskipun internet sedang mati**.

### Mengatur Nama Toko & Ukuran Kertas Struk (Cukup Sekali di Awal)
1. Klik menu **Pengaturan** di pojok kiri bawah.
2. Isi **Nama Toko**, **Alamat Toko**, **Nomor Telepon**, dan **Pesan Kaki Struk** (ucapan terima kasih di bagian bawah struk).
3. Pilih **Ukuran Kertas Printer Thermal** sesuai printer Anda (**58mm** untuk struk kecil, atau **80mm** untuk struk lebar).
4. Klik tombol **Simpan Pengaturan**.

---

## 2. Urutan Kerja Harian Kasir (Buka Toko s/d Tutup Toko)

Agar uang di laci kasir selalu cocok dengan catatan komputer, ikuti 3 langkah harian ini:

### ☀️ Pagi Hari (Saat Buka Toko): Buka Sesi Kasir
1. Klik tombol **"Kasir Tutup"** di pojok kanan atas layar (atau buka menu **Keuangan**).
2. Klik tombol **"Buka Sesi Kasir"**.
3. Masukkan jumlah **Uang Modal Kembalian** yang ditaruh di laci kasir pagi itu (contoh: `Rp 200.000`).
4. Klik **Buka Kasir**. Sekarang status di kanan atas berubah menjadi hijau **"Kasir Buka"**.

### 🛒 Siang Hari: Melayani Pembeli di Menu Kasir
- Lakukan transaksi penjualan seperti biasa di menu **Kasir**. Setiap uang tunai yang masuk maupun keluar akan otomatis dihitung oleh sistem.

### 🌙 Malam Hari (Saat Tutup Toko): Tutup Sesi Kasir
1. Buka menu **Keuangan** lalu klik tombol **"Tutup Sesi Kasir"**.
2. Hitung uang tunai fisik yang ada di dalam laci kasir Anda, lalu ketikkan jumlahnya pada kolom **Uang Fisik Aktual di Laci**.
3. Sistem akan langsung memberitahu apakah uang laci **Pas (Sesuai)**, **Kurang (Selisih Minus)**, atau **Lebih (Selisih Plus)**.
4. Klik **Tutup Sesi Kasir** untuk menyimpan laporan *shift* hari tersebut.

---

## 3. Cara Transaksi Jualan di Menu Kasir

Buka menu **Kasir** di sebelah kiri. Ada **3 cara mudah** memasukkan barang ke keranjang belanja:

1. **Pakai Alat Scanner Barcode (Paling Cepat)**:
   - Langsung tembakkan alat scanner ke barcode kemasan barang (tidak perlu mengklik kolom pencarian terlebih dahulu).
   - Barang otomatis masuk ke keranjang! Jika ditembak 2 kali, jumlahnya otomatis menjadi 2.
2. **Ketik Nama Barang di Keyboard**:
   - Ketik sebagian nama barang (misal: `indomie` atau `beras`), pilih dengan tombol panah `↑` / `↓`, lalu tekan **`Enter`**.
3. **Klik Kartu Produk di Layar**:
   - Klik langsung kotak barang di sebelah kiri layar.
   - Jika barang memiliki banyak rasa (seperti *NutriSari* atau *Pop Ice*), akan muncul jendela pilihan rasa — Anda bisa memilih beberapa rasa sekaligus lalu klik **Tambahkan ke Keranjang**.

### Fitur Penting Saat Transaksi di Keranjang:
- **Ganti Satuan Beli (Pcs / Renteng / Dus)**:
  Pada baris barang di keranjang, klik pilihan satuan (misal ubah dari `pcs` ke `dus`), maka harga otomatis berubah mengikuti harga dus.
- **Ganti Tingkat Harga (Eceran / Semi Grosir / Grosir)**:
  Tekan tombol **`F4`** (atau klik tombol tingkat harga di atas keranjang) jika pembeli membeli untuk dijual lagi (harga warung/grosir).
- **Ubah Harga Tawar / Diskon Manual per Barang**:
  Klik harga barang di keranjang (atau tekan **`F10`**) untuk memberikan harga khusus pada barang tersebut. Jika harga di bawah modal (rugi), sistem akan memberi peringatan otomatis.
- **Tahan Transaksi Sementara (Hold / Antrean)**:
  Jika pembeli masih mengambil barang lain yang tertinggal sedangkan antrean di belakangnya ingin bayar duluan, tekan **`F5`** (Tahan). Setelah antrean belakang selesai, tekan **`F6`** untuk memanggil kembali belanjaan pembeli tadi.
- **Proses Pembayaran & Cetak Struk**:
  1. Tekan **`F9`** atau **`F12`** (atau klik tombol **Bayar** di kanan bawah).
  2. Pilih metode pembayaran: **Tunai**, **QRIS**, atau **Transfer**.
  3. Ketik nominal uang yang diterima dari pembeli (atau tekan **`Enter`** jika uang pas).
  4. Tekan **`Enter`** untuk menyelesaikan transaksi, lalu tekan **`Enter`** sekali lagi untuk **Cetak Struk**!

---

## 4. Daftar Tombol Cepat Keyboard (Bisa Kasir Tanpa Mouse!)

Seluruh proses kasir dirancang agar bisa dijalankan **100% menggunakan keyboard** supaya pelayanan lebih cepat:

### A. Tombol di Halaman Kasir Utama
| Tombol Keyboard | Fungsi |
| :--- | :--- |
| **`F1`** | Buka panduan bantuan & daftar barcode contoh |
| **`F2`** | Fokus ke kolom pencarian barang |
| **`F3`** | Pilih Pelanggan (wajib dipilih jika pembeli ingin **Nge-Bon / Hutang**) |
| **`F4`** | Ganti tingkat harga: **Eceran &rarr; Semi Grosir &rarr; Grosir** |
| **`F5`** | **Tahan Transaksi (Hold)** sementara |
| **`F6`** | Buka daftar transaksi yang sedang ditahan |
| **`F7`** | Buka **Riwayat Struk Terakhir** (untuk cetak ulang struk atau batalkan/Void nota) |
| **`F8`** | Isi potongan **Diskon Total** (Rp) |
| **`F9`** atau **`F12`** | Lanjut ke jendela **Pembayaran** |
| **`F10`** | Ubah harga jual manual (*Custom Price*) pada barang yang dipilih |
| **`Alt + ↑`** / **`Alt + ↓`** | Pindah memilih baris barang di dalam keranjang |
| **`+`** / **`-`** | Tambah / kurangi jumlah (`Qty`) barang yang dipilih di keranjang |
| **`*` (Bintang)** | Ketik jumlah (`Qty`) barang secara langsung (misal beli 25 pcs sekaligus) |
| **`Delete`** | Hapus barang yang dipilih dari keranjang (`Ctrl + Delete` = kosongkan keranjang) |

### B. Tombol di Jendela Pembayaran
| Tombol Keyboard | Fungsi |
| :--- | :--- |
| **`F1`** / **`F2`** / **`F3`** | Pilih metode bayar: **Tunai (`F1`)**, **QRIS (`F2`)**, **Transfer (`F3`)** |
| **`F4`** | Isi otomatis **Uang Pas** |
| **`Alt + 1`** s/d **`Alt + 9`** | Pilih tombol uang cepat (Rp 10.000, Rp 20.000, Rp 50.000, Rp 100.000, dst.) |
| **`F8`** | Fokus ke kolom Catatan Nota |
| **`Enter`** / **`F9`** / **`F12`** | **Selesaikan Pembayaran** |
| **`Esc`** | Batal / kembali ke keranjang |

### C. Tombol di Jendela Cetak Struk
| Tombol Keyboard | Fungsi |
| :--- | :--- |
| **`Enter`** atau **`P`** | **Cetak Struk** ke printer kasir |
| **`Esc`** atau **`Spasi`** | Tutup & langsung mulai **Transaksi Baru** |

---

## 5. Cara Input Barang, Satuan Bertingkat, & Barcode (Menu Produk)

Buka menu **Produk** di sebelah kiri. Aplikasi membagi barang menjadi **2 jenis** agar mudah dikelola:

### A. Kapan Memilih "+ Produk Biasa" vs "+ Grup Varian"?
1. **Klik `+ Produk Biasa`**:
   Untuk barang standar yang berdiri sendiri, seperti *Beras Rojolele 5kg*, *Minyak Goreng Bimoli 2L*, *Gula Pasir 1kg*, atau *Gas LPG 3kg*.
2. **Klik `+ Grup Varian`**:
   Khusus untuk barang yang **1 merek punya banyak rasa dengan harga yang mirip**, seperti *NutriSari (10 rasa)*, *Pop Ice (15 rasa)*, *Ale-Ale*, atau *Mie Instan*.
   - Keuntungannya: Anda bisa langsung memasukkan 10 rasa sekaligus dalam satu tabel, dan saat ada kenaikan harga dari pabrik, Anda cukup klik **Edit Grup & Harga** untuk mengubah harga seluruh rasa sekaligus!

### B. Cara Mengatur Satuan Bertingkat (Pcs, Renteng, Dus)
Saat menambah atau mengubah produk:
1. **Satuan Dasar** adalah satuan terkecil tempat stok dihitung (contoh: `pcs` atau `sachet`, dengan Isi = `1`).
2. Klik tombol **`+ Tambah Satuan`** jika barang tersebut juga dijual per **Renteng** atau per **Dus**:
   - Contoh 1: Nama satuan = `renteng`, Isi = `10` (artinya 1 renteng otomatis memotong 10 pcs stok).
   - Contoh 2: Nama satuan = `dus`, Isi = `40` (artinya 1 dus otomatis memotong 40 pcs stok).
3. Anda bisa mengisi **Barcode berbeda** untuk kemasan `pcs` dan kemasan `dus`.

### C. Cara Memasukkan Barcode Barang
- **Jika Barang Punya Barcode Kemasan Pabrik**:
  Buka form Tambah/Ubah Produk, lalu **langsung tembakkan alat scanner ke barcode barang**. Kode barcode otomatis masuk!
- **Jika Barang Curah / Tidak Punya Barcode (Telur, Gula Plastik, Gorengan)**:
  1. Klik tombol **"Buat Barcode Otomatis / Internal"** di form produk.
  2. Setelah produk disimpan, klik ikon **Barcode (Cetak Label)** pada baris produk tersebut di tabel.
  3. Pilih jumlah stiker yang ingin dicetak, lalu cetak dan tempelkan di toples, rak, atau kemasan barang.

---

## 6. Cara Mencatat Kulakan, Stok Opname, & Barang Rusak (Menu Stok)

Buka menu **Stok** di sebelah kiri. Terdapat 4 tab utama:

1. **Tab Pembelian (Kulakan Barang Masuk)**:
   - Gunakan setiap kali barang datang dari agen/supplier.
   - Pilih Supplier, pilih barang dan satuannya (misal beli `5 dus`), lalu masukkan harga beli kulakan.
   - Jika dibayar lunas, pilih **Lunas**. Jika hutang/tempo ke sales, masukkan jumlah yang dibayar sekarang (boleh `Rp 0`), maka sisanya otomatis tercatat di menu **Supplier & Hutang**.
   - Begitu disimpan, **stok barang otomatis bertambah** dan **Harga Modal (HPP) otomatis dihitung rata-rata**.
2. **Tab Stok Opname (Cek Fisik Rak)**:
   - Gunakan seminggu atau sebulan sekali untuk mencocokkan jumlah barang di komputer dengan jumlah barang nyata di rak toko.
   - Masukkan jumlah fisik yang Anda hitung di rak; sistem otomatis menyesuaikan selisihnya.
3. **Tab Barang Rusak / Kadaluarsa**:
   - Gunakan jika ada barang yang **Kadaluarsa (Expired)**, **Kemasan Rusak/Bocor**, atau **Hilang** sehingga harus dikeluarkan dari etalase.
   - Stok otomatis dikurangi dan nilai kerugiannya tercatat rapi di laporan.
4. **Tab Kartu Stok (Riwayat Mutasi)**:
   - Menampilkan jejak lengkap keluar-masuk setiap barang (kapan terjual, kapan kulakan, kapan dikoreksi).

---

## 7. Cara Mencatat Bon Pelanggan & Hutang ke Supplier

### A. Mencatat Pelanggan yang Nge-Bon (Hutang di Kasir)
1. Saat transaksi di **Kasir**, tekan **`F3`** (atau klik **Pilih Pelanggan**) lalu pilih nama pelanggan (bisa tambah pelanggan baru langsung di situ).
2. Tekan **Bayar (`F9`)**, lalu masukkan jumlah uang yang dibayar saat ini:
   - Jika pelanggan belum bayar sama sekali, isi uang diterima = **`0`**.
   - Jika pelanggan baru bayar sebagian (misal belanja Rp 50.000, baru bayar Rp 20.000), isi uang diterima = **`20.000`**.
3. Sisa kekurangan bayar otomatis tercatat sebagai **Bon Pelanggan**.
4. **Saat Pelanggan Datang Membayar Bon**:
   - Buka menu **Pelanggan & Bon** &rarr; klik tombol **"Terima Bayar Bon"** pada nama pelanggan tersebut &rarr; masukkan nominal uang yang dibayarkan.

### B. Melunasi Hutang Kulakan ke Supplier
- Buka menu **Supplier & Hutang**.
- Anda akan melihat daftar agen/sales yang masih memiliki tagihan belum lunas.
- Klik tombol **"Bayar Hutang"** saat Anda melunasi atau mencicil tagihan ke sales supplier.

---

## 8. Cara Mencatat Biaya Toko & Melihat Laporan Untung/Rugi

### Mencatat Pengeluaran Harian Toko (Menu Keuangan)
- Buka menu **Keuangan** &rarr; klik **"Catat Pengeluaran"**.
- Catat biaya operasional seperti: *Token Listrik, Beli Kresek & Kertas Struk, Bensin Angkut Barang, Gaji Karyawan, atau Uang Makan*.

### Melihat Omzet & Keuntungan Bersih (Menu Laporan)
- Buka menu **Laporan**.
- Anda bisa memilih periode waktu: **Hari Ini, Kemarin, 7 Hari Terakhir, Bulan Ini, atau Pilih Tanggal Sendiri**.
- Sistem menampilkan secara otomatis:
  - **Omzet Penjualan Bersih**
  - **HPP (Modal Barang yang Terjual)**
  - **Laba Kotor** (Omzet dikurangi Modal Barang)
  - **Total Pengeluaran Operasional Toko**
  - **Laba Bersih Toko** (Keuntungan bersih setelah dikurangi biaya operasional)
  - **Daftar Produk Paling Laris** & **Grafik Tren Penjualan**.
- Anda juga bisa mengklik tombol **Ekspor (.xlsx / .csv)** untuk mengunduh laporan ke Microsoft Excel.

---

## 9. Cara Backup Data Agar Data Toko Selalu Aman

Meskipun data Anda sudah tersimpan otomatis di dalam komputer dan aman dari penghapusan riwayat internet biasa, sangat disarankan melakukan **Backup Mingguan** untuk berjaga-jaga jika komputer rusak fisik:

1. Buka menu **Pengaturan**.
2. Pada bagian **Pencadangan & Pemulihan Data (Backup)**:
   - **Cara 1 (Pilih Folder Sekali, Simpan 1-Klik)**: Klik **Pilih Folder Penyimpanan Lokal** (arahkan ke `Data D:` atau Flashdisk), lalu klik **Simpan Backup Sekarang**.
   - **Cara 2 (Unduh Langsung)**: Klik tombol **"Unduh Berkas Backup (.json)"**.
3. Simpan file `.json` tersebut di Flashdisk atau Google Drive/WhatsApp Anda. Jika suatu saat Anda ganti komputer baru, cukup klik **"Pulihkan dari File (.json)"** dan seluruh data barang, stok, bon, serta laporan akan kembali 100% seperti semula!

---

## 10. Tanya Jawab Singkat (FAQ)

- **T: Apakah aplikasi tetap bisa dipakai jualan kalau Wi-Fi / internet toko mati?**
  **J:** **Bisa 100%!** Seluruh data barang dan transaksi tersimpan di dalam komputer toko Anda, sehingga kasir tetap berjalan cepat tanpa internet.
- **T: Bagaimana jika kasir salah input struk yang sudah terlanjur dibayar?**
  **J:** Di halaman **Kasir**, klik tombol **"Riwayat & Void" (`F7`)** di kanan atas, cari nomor nota yang salah, lalu klik **"Void (Batalkan)"**. Stok barang dan saldo kas/bon akan otomatis dikembalikan seperti semula.
- **T: Bagaimana cara membersihkan data contoh (simulasi) saat toko saya ingin mulai input barang asli?**
  **J:** Buka menu **Pengaturan** &rarr; gulir ke kotak merah paling bawah (**Zona Bahaya**) &rarr; klik **"Kosongkan Seluruh Data"** &rarr; ketik kata **`RESET`** &rarr; klik konfirmasi. Aplikasi akan bersih 0 dan siap diisi barang toko Anda.

