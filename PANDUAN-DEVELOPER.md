# 🛠️ Panduan Sistem POS (Developer & Teknisi)

Dokumen ini adalah referensi teknis menyeluruh untuk **Developer, Maintainer, dan Teknisi Instalasi** sistem **Kasir Toko - POS Kelontong UMKM**. Panduan ini mencakup arsitektur kode, skema database, logika bisnis, alur *keyboard/scanner*, pengujian, hingga prosedur *deployment* dan *onboarding* di perangkat customer.

---

## Daftar Isi
1. [Arsitektur & Tech Stack](#1-arsitektur--tech-stack)
2. [Struktur Direktori Proyek](#2-struktur-direktori-proyek)
3. [Skema Database Lokal (Dexie / IndexedDB)](#3-skema-database-lokal-dexie--indexeddb)
4. [Logika Bisnis Inti (Domain & Services)](#4-logika-bisnis-inti-domain--services)
5. [Sistem Mouseless (Keyboard) & Barcode Scanner](#5-sistem-mouseless-keyboard--barcode-scanner)
6. [Perintah Development, Linting, & Testing](#6-perintah-development-linting--testing)
7. [Prosedur Deployment (Skenario A & Skenario B)](#7-prosedur-deployment-skenario-a--skenario-b)
8. [Prosedur Serah Terima & Setup Awal di PC Customer](#8-prosedur-serah-terima--setup-awal-di-pc-customer)
9. [Troubleshooting Teknis](#9-troubleshooting-teknis)
10. [Roadmap Pengembangan ke Multi-Cabang (Cloud Sync)](#10-roadmap-pengembangan-ke-multi-cabang-cloud-sync)

---

## 1. Arsitektur & Tech Stack

Aplikasi ini dirancang dengan arsitektur **Local-First Single Page Application (SPA) + Progressive Web App (PWA)**:
- **UI Framework**: React 19 + TypeScript (`strict` mode)
- **Build Tool**: Vite 8 + `vite-plugin-pwa` (Workbox `generateSW`, `registerType: 'autoUpdate'`)
- **Routing**: `react-router-dom` v7 (`BrowserRouter`)
- **Database Lokal**: `dexie` v4 + `dexie-react-hooks` (`useLiveQuery`) di atas **IndexedDB** browser
- **Barcode Generator**: `jsbarcode` (EAN-13 internal barcode `200xxxxxxxxxx` & Code128)
- **Spreadsheet Export/Import**: `xlsx` (SheetJS) & native CSV parser
- **Unit Testing**: `vitest` + `fake-indexeddb` (menguji seluruh *service layer* dan *domain logic* secara terisolasi)

### Mengapa Local-First IndexedDB + Chromium App Mode?
1. **Kecepatan Transaksi 0ms Latency**: Seluruh pembacaan katalog, pencarian barcode, dan penyimpanan transaksi langsung dieksekusi di disk lokal tanpa menunggu *network round-trip*.
2. **100% Kebal Gangguan Internet**: Kasir tetap beroperasi penuh meskipun koneksi internet toko terputus berhari-hari.
3. **Biaya Server Rp 0**: Seluruh beban komputasi dan penyimpanan berada di perangkat masing-masing toko.
4. **Profil Browser Terisolasi**: Melalui installer (`--user-data-dir="%LOCALAPPDATA%\KasirToko\Profile"`), database IndexedDB aplikasi terpisah secara fisik dari browser Chrome/Edge reguler milik user.

---

## 2. Struktur Direktori Proyek

```text
POS system/
├── Install-Kasir.bat              # Master 1-Click Installer untuk Windows 10/11
├── installer/
│   ├── config.txt                 # Konfigurasi mode instalasi (offline vs pwa) & URL
│   ├── launcher-offline.vbs       # Hidden VBScript launcher (0 console window)
│   ├── serve-offline.ps1          # PowerShell HttpListener static SPA server (port 41731)
│   ├── uninstall.bat              # Uninstaller bersih (opsi simpan/hapus database)
│   └── app-icon.ico               # Icon aplikasi multi-resolusi Windows
├── public/
│   ├── _redirects                 # Aturan rewrite SPA untuk Netlify / Cloudflare Pages
│   ├── app-icon.ico               # Icon aplikasi
│   ├── favicon.svg                # Vector icon utama
│   ├── pwa-192.png & pwa-512.png  # Icon manifest PWA
├── vercel.json                    # Aturan rewrite SPA untuk Vercel
├── src/
│   ├── main.tsx                   # Entry point, BrowserRouter, & Persistent Storage lock
│   ├── App.tsx                    # Definisi route aplikasi
│   ├── app/
│   │   └── Layout.tsx             # Sidebar, Topbar, indikator kasir, & auto-seed check
│   ├── db/
│   │   ├── db.ts                  # Definisi class PosDB (Dexie schema v1 - v3)
│   │   ├── types.ts               # Kontrak TypeScript seluruh entitas tabel database
│   │   ├── counters.ts            # Generator nomor dokumen berurutan (INV, PO, ADJ, WO)
│   │   ├── seed.ts                # Data simulasi (Toko Kelontong Barokah) & proteksi seed
│   │   └── db.test.ts             # Unit test skema & seed database
│   ├── domain/                    # Pure functions (tanpa side-effect database)
│   │   ├── barcode.ts             # Normalisasi barcode & generator EAN-13 checksum
│   │   ├── costing.ts             # Kalkulasi HPP Moving Average & pembulatan kuantitas
│   │   ├── date.ts                # Utilitas tanggal ISO & rentang periode laporan
│   │   ├── money.ts               # Formatter Rupiah & kuantitas
│   │   ├── pricing.ts             # Resolusi harga bertingkat (Eceran, Semi, Grosir)
│   │   ├── productForm.ts         # Validasi form produk & multi-satuan
│   │   ├── reports.ts             # Kalkulasi metrik laporan laba/rugi & stok
│   │   └── sales.ts               # Kalkulasi subtotal, diskon, HPP, & kembalian
│   ├── services/                  # Transaksi database atomik (Dexie RW transactions)
│   │   ├── products.ts            # CRUD produk, grup varian, satuan, barcode, & CSV import
│   │   ├── sales.ts               # Simpan penjualan, void nota, & transaksi ditahan (hold)
│   │   ├── purchases.ts           # Kulakan supplier, update HPP moving average, & stok masuk
│   │   ├── stockOpname.ts         # Penyesuaian stok fisik (opname) & koreksi cepat
│   │   ├── writeOffs.ts           # Pencatatan barang rusak, kadaluarsa, hilang (write-off)
│   │   ├── customers.ts           # CRUD pelanggan & pelunasan bon (FIFO allocation)
│   │   ├── suppliers.ts           # CRUD supplier & pembayaran hutang (FIFO allocation)
│   │   ├── finances.ts            # Sesi kasir (buka/tutup shift), mutasi kas, & biaya toko
│   │   ├── reports.ts             # Agregasi data dashboard, grafik tren, & laporan
│   │   ├── exportData.ts          # Ekspor laporan/tabel ke Excel (.xlsx) & CSV (.csv)
│   │   └── backup.ts              # Ekspor/impor full database (.json) & reset data
│   ├── hooks/
│   │   └── useBarcodeScanner.ts   # Hook global penangkap tembakan scanner USB/Bluetooth
│   ├── components/                # Komponen UI reusable (Modal, InputRupiah, Charts, dll.)
│   ├── features/                  # Modul halaman utama aplikasi
│   │   ├── dashboard/             # Ringkasan bisnis harian & peringatan stok/bon
│   │   ├── pos/                   # Kasir penjualan, keranjang, bayar, & cetak struk
│   │   ├── products/              # Master produk biasa, grup varian, & cetak label barcode
│   │   ├── stock/                 # Kulakan, stok opname, barang rusak, & kartu stok
│   │   ├── customers/             # Pelanggan & buku piutang (bon)
│   │   ├── suppliers/             # Supplier & buku hutang kulakan
│   │   ├── finances/              # Sesi kasir, buku kas (cash ledger), & pengeluaran
│   │   ├── reports/               # Laporan penjualan, laba rugi, & produk terlaris
│   │   └── settings/              # Profil struk toko, backup JSON, & reset database
│   └── styles/                    # Design system CSS (tokens, base, components, features)
```

---

## 3. Skema Database Lokal (Dexie / IndexedDB)

Database bernama `pos-kelontong` didefinisikan di [`src/db/db.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/db/db.ts) dan saat ini berada pada **Schema Version 3**. Semua nilai uang disimpan sebagai **integer Rupiah** (`type Rupiah = number`).

| Nama Tabel | Primary Key & Indexes | Fungsi Utama |
| :--- | :--- | :--- |
| `categories` | `++id, name` | Kategori produk (Sembako, Minuman, Rokok, dll.) |
| `productGroups` | `++id, name, categoryId, active` | Induk produk yang memiliki banyak varian rasa (misal: *NutriSari*) |
| `products` | `++id, name, categoryId, active, stock, groupId` | Master barang, menyimpan `baseUnit`, `costPrice` (HPP per satuan dasar), dan `stock` (dalam satuan dasar) |
| `productUnits` | `++id, productId, isBase` | Satuan jual per produk (`conversion` terhadap satuan dasar, `priceRetail`, `priceSemi`, `priceWholesale`) |
| `barcodes` | `code, productUnitId, productId` | Pemetaan kode barcode unik (`code`) ke satuan jual spesifik (`productUnitId`) |
| `customers` | `++id, name, phone, active` | Data pelanggan, batas piutang (`debtLimit`), dan saldo bon aktif (`balance`) |
| `suppliers` | `++id, name, active` | Data supplier dan total saldo hutang toko ke supplier (`balance`) |
| `sales` | `++id, &invoiceNo, date, customerId, status, sessionId, debtRemaining` | Header nota penjualan (`completed` / `void`), metode bayar, HPP (`totalCogs`), dan sisa bon (`debtRemaining`) |
| `saleItems` | `++id, saleId, productId` | Rincian baris barang pada nota penjualan beserta snapshot `costPerBase` saat terjual |
| `debtPayments` | `++id, groupId, customerId, saleId, date` | Riwayat pembayaran/cicilan bon pelanggan per nota |
| `purchases` | `++id, refNo, date, supplierId, status, debtRemaining` | Faktur pembelian/kulakan stok dari supplier |
| `purchaseItems` | `++id, purchaseId, productId` | Rincian barang pada faktur kulakan |
| `supplierPayments` | `++id, groupId, supplierId, purchaseId, date` | Riwayat pelunasan hutang toko ke supplier |
| `stockMovements` | `++id, productId, date, type, [refType+refId]` | Kartu stok / buku besar mutasi keluar-masuk barang (`initial`, `purchase`, `sale`, `void`, `opname`, `adjustment`, `writeoff`) |
| `stockOpnames` | `++id, date` | Header dokumen stok opname fisik |
| `stockOpnameItems` | `++id, opnameId, productId` | Selisih stok sistem vs fisik saat opname |
| `stockWriteOffs` | `++id, &docNo, date, reason, status` | Dokumen pemusnahan barang (`expired`, `damaged`, `lost`, `other`) |
| `stockWriteOffItems`| `++id, writeOffId, productId` | Rincian barang dan nilai kerugian HPP pada dokumen write-off |
| `expenses` | `++id, date, category` | Pengeluaran operasional toko (listrik, kresek, gaji, dll.) |
| `cashSessions` | `++id, status, openedAt` | Sesi buka/tutup laci kasir (*shift*) beserta selisih uang fisik |
| `cashLedger` | `++id, date, type, sessionId, refId` | Buku mutasi kas masuk/keluar (`opening`, `sale`, `debt_payment`, `purchase_cash`, `supplier_payment`, `expense`, `cash_in`, `cash_out`, `void_refund`) |
| `heldCarts` | `++id, createdAt` | Keranjang belanja yang ditahan sementara (*Hold*) |
| `settings` | `key` | Key-value konfigurasi toko (`storeName`, `paperWidth`, `seedVersion`, dll.) |
| `counters` | `key` | Sequence counter nomor dokumen per tanggal (`INV-YYYYMMDD`, `PO-YYYYMMDD`, `WO-YYYYMMDD`) |

---

## 4. Logika Bisnis Inti (Domain & Services)

### 4.1. Multi-Satuan & Konversi Stok (`qtyBase`)
- Stok produk di tabel `products.stock` dan HPP di `products.costPrice` **selalu disimpan dalam Satuan Dasar (`isBase = true`, `conversion = 1`)**.
- Ketika kasir menjual dalam satuan lebih besar (misal `1 dus` dengan `conversion = 40`), sistem menghitung:
  $$\text{qtyBase} = \text{qty} \times \text{conversion}$$
  Sehingga stok produk berkurang sebesar `40 pcs`, dan HPP baris transaksi dihitung sebesar $\text{qtyBase} \times \text{costPrice}$.

### 4.2. Perhitungan HPP Moving Average ([`src/domain/costing.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/domain/costing.ts))
Saat toko menginput pembelian/kulakan baru di [`src/services/purchases.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/services/purchases.ts), HPP (`costPrice`) produk diperbarui secara otomatis menggunakan metode **Rata-Rata Tertimbang (*Moving Average*)**:
- Jika stok lama $> 0$:
  $$\text{HPP Baru} = \frac{(\text{Stok Lama} \times \text{HPP Lama}) + (\text{Qty Masuk Dasar} \times \text{Biaya Beli per Dasar})}{\text{Stok Lama} + \text{Qty Masuk Dasar}}$$
- Jika stok lama $\le 0$ (stok habis atau minus), maka $\text{HPP Baru} = \text{Biaya Beli per Dasar}$ dari pembelian terbaru.

### 4.3. Resolusi 3 Tingkat Harga ([`src/domain/pricing.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/domain/pricing.ts))
Setiap `ProductUnit` memiliki `priceRetail` (wajib), `priceSemi` (opsional), dan `priceWholesale` (opsional).
- Jika kasir memilih tingkat harga **Grosir**, sistem menggunakan `priceWholesale`. Apabila kosong (`0` atau `undefined`), otomatis *fallback* ke `priceSemi`, lalu ke `priceRetail`.

### 4.4. Pelunasan Piutang & Hutang Metode FIFO
Pada [`src/services/customers.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/services/customers.ts) (`payCustomerDebt`) dan [`src/services/suppliers.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/services/suppliers.ts) (`paySupplierDebt`):
- Ketika pelanggan membayar sebagian bon (cicilan), nominal pembayaran otomatis dialokasikan untuk melunasi **nota yang paling tua terlebih dahulu (FIFO)** berdasarkan tanggal transaksi, memperbarui `debtRemaining` pada masing-masing nota, dan mencatat grup pembayaran (`groupId`).

### 4.5. Transaksi Atomik (ACID di IndexedDB)
Seluruh operasi tulis di `src/services/` dibungkus dalam `db.transaction('rw', [...tables], async () => { ... })`. Apabila terjadi kegagalan validasi di tengah proses (misal batas bon pelanggan terlampaui atau barcode duplikat), seluruh perubahan pada tabel terkait otomatis di-*rollback*.

---

## 5. Sistem Mouseless (Keyboard) & Barcode Scanner

### 5.1. Cara Kerja Hook `useBarcodeScanner` ([`src/hooks/useBarcodeScanner.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/hooks/useBarcodeScanner.ts))
- Barcode scanner fisik (USB / Wireless 2.4GHz / Bluetooth) bekerja dalam mode *HID Keyboard Emulation*: alat mengetikkan rangkaian karakter dengan sangat cepat (`< 30ms` antar karakter) dan diakhiri tombol `Enter`.
- `useBarcodeScanner` mendengarkan event `keydown` pada `window` di fase **capture (`true`)** dengan batas `maxIntervalMs = 60`.
- Jika karakter masuk beruntun dengan jeda $\le 60\text{ ms}$ dan diakhiri `Enter` (panjang minimal 3 karakter):
  - Event `Enter` dihentikan (`e.preventDefault()`, `e.stopPropagation()`) agar tidak men-submit form atau menekan tombol yang sedang fokus.
  - Fungsi `onScan(code)` dipanggil.
- **Pengecualian Input Barcode Khusus**: Jika kursor sedang berada di dalam elemen dengan atribut `data-barcode-input="true"` (seperti komponen [`BarcodeChips.tsx`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/features/products/BarcodeChips.tsx) saat menginput barcode satuan ke-2/ke-3), `useBarcodeScanner` membiarkan input tersebut memproses `Enter` secara mandiri.
- **Auto-Clean di Form Produk**: Di [`ProductFormModal.tsx`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/features/products/ProductFormModal.tsx) dan [`AddVariantModal.tsx`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/features/products/AddVariantModal.tsx), jika operator menembak scanner saat kursor masih di kolom *Nama Produk*, sistem otomatis menghapus ekor angka barcode yang sempat terketik di *Nama Produk* dan memindahkannya ke daftar **Barcode Satuan Dasar**.

### 5.2. Arsitektur Mouseless di Kasir, Pembayaran, & Struk
1. **Halaman Kasir ([`PosPage.tsx`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/features/pos/PosPage.tsx))**:
   - Mendukung penuh tombol fungsi `F1` s/d `F12`, navigasi katalog dengan panah `↑`/`↓` + `Enter`, navigasi item keranjang dengan `Alt + ↑/↓` (atau `Ctrl + ↑/↓`), ubah qty dengan `+`/`-`/`*`, dan hapus item dengan `Delete`.
2. **Modal Pembayaran ([`PayModal.tsx`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/features/pos/PayModal.tsx))**:
   - Listener dipasang pada `window` fase *capture* sehingga berfungsi penuh meskipun fokus berada di dalam `<dialog>`.
   - `F1`/`F2`/`F3` untuk pindah metode bayar (*Tunai / QRIS / Transfer*), `Alt + 1..9` untuk tombol nominal uang cepat, `F4` untuk uang pas, `F8` fokus catatan, dan `Enter` / `F9` / `F12` untuk menyelesaikan pembayaran.
3. **Modal Cetak Struk ([`ReceiptModal.tsx`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/features/pos/ReceiptModal.tsx))**:
   - Saat terbuka, fokus otomatis diarahkan ke tombol **Cetak Struk**.
   - Tekan `Enter` atau `P` atau `F9`/`F12` untuk mencetak struk, atau `Esc` / `Space` / `N` untuk lanjut ke transaksi berikutnya.

---

## 6. Perintah Development, Linting, & Testing

Pastikan **Node.js v20+** terpasang di komputer development Anda.

```bash
# 1. Install seluruh dependencies
npm install

# 2. Jalankan server development lokal (Hot Module Replacement)
npm run dev

# 3. Jalankan pemeriksaan ESLint & TypeScript
npm run lint

# 4. Jalankan seluruh unit test (13 test suites, 124 tests)
npm test

# 5. Buat production build (output ke folder dist/ lengkap dengan Service Worker PWA)
npm run build

# 6. Pratinjau hasil production build secara lokal
npm run preview
```

---

## 7. Prosedur Deployment (Skenario A & Skenario B)

Sistem dilengkapi installer otomatis Windows ([`Install-Kasir.bat`](file:///run/media/wezz/New%20Volume/project/POS%20system/Install-Kasir.bat)) yang mendukung **2 Skenario Deployment**:

### Skenario B (Rekomendasi Utama): Mode PWA Online via GitHub + Vercel
Pada mode ini, *frontend* di-hosting gratis di Vercel/Netlify (agar mudah *auto-update* dari jarak jauh), sedangkan database tetap disimpan **100% lokal di PC masing-masing customer**.

1. **Push Kode ke Repository GitHub (Private)**:
   ```bash
   git init
   git add .
   git commit -m "Release POS System v1.0"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/NAMA_REPO.git
   git push -u origin main
   ```
2. **Deploy ke Vercel**:
   - Buka [vercel.com](https://vercel.com), login dengan GitHub, lalu klik **Add New Project** &rarr; pilih repository Anda &rarr; klik **Deploy**.
   - File [`vercel.json`](file:///run/media/wezz/New%20Volume/project/POS%20system/vercel.json) (dan [`public/_redirects`](file:///run/media/wezz/New%20Volume/project/POS%20system/public/_redirects) untuk Netlify) sudah dikonfigurasi agar seluruh URL SPA (`/kasir`, `/produk`, dll.) diarahkan ke `index.html`.
   - Salin URL produksi Anda (contoh: `https://pos-kasir-toko.vercel.app`).
3. **Siapkan Paket Installer Customer (`.zip` ~50 KB)**:
   - Edit [`installer/config.txt`](file:///run/media/wezz/New%20Volume/project/POS%20system/installer/config.txt):
     ```ini
     MODE=pwa
     PWA_URL=https://pos-kasir-toko.vercel.app
     NAMA_APLIKASI=Kasir Toko
     ```
   - Kompres hanya file berikut ke dalam `.zip`:
     - `Install-Kasir.bat`
     - `installer/config.txt`
     - `installer/app-icon.ico`
     - `installer/uninstall.bat`
4. **Instalasi di PC Customer**:
   - Ekstrak file `.zip`, pastikan internet menyala sebentar, jalankan `Install-Kasir.bat`, pilih opsi `2` (Mode PWA Online), dan buka aplikasi 1 kali agar Service Worker mengunduh seluruh aset offline ke PC customer.

### Skenario A: Mode Offline Lokal 100% (Via USB Flashdisk Tanpa Internet)
Digunakan jika lokasi toko customer sama sekali tidak memiliki sinyal internet bahkan saat instalasi awal.
1. Jalankan `npm run build` di komputer developer (membuat folder `dist/`).
2. Pastikan [`installer/config.txt`](file:///run/media/wezz/New%20Volume/project/POS%20system/installer/config.txt) berisi `MODE=offline`.
3. Salin `Install-Kasir.bat`, folder `installer/`, dan folder `dist/` ke USB Flashdisk.
4. Di PC customer, jalankan `Install-Kasir.bat` dan pilih opsi `1` (Mode Offline Lokal).
5. Installer akan menyalin `dist/`, `serve-offline.ps1` (server HTTP lokal port `41731`), dan `launcher.vbs` (pembuka server tanpa jendela CMD/terminal) ke `%LOCALAPPDATA%\KasirToko`.

### Parameter Khusus Browser yang Dipasang oleh Installer
Shortcut Desktop dan Start Menu yang dibuat oleh `Install-Kasir.bat` menjalankan Microsoft Edge / Chrome dengan *flags* berikut:
- `--app="<URL>"`: Membuka jendela mandiri tanpa tab, tanpa address bar, dan tanpa tombol bookmark layaknya aplikasi `.exe`.
- `--user-data-dir="%LOCALAPPDATA%\KasirToko\Profile"`: Mengisolasi profil dan database IndexedDB kasir dari browser harian user.
- `--kiosk-printing`: Melewati jendela *Print Preview* Windows sehingga saat tombol cetak struk ditekan, struk langsung keluar di printer thermal *default*.

---

## 8. Prosedur Serah Terima & Setup Awal di PC Customer

Saat aplikasi pertama kali dibuka pada profil yang benar-benar baru, fungsi [`ensureSimulationData`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/db/seed.ts#L465-L475) akan memuat data simulasi (**Toko Kelontong Barokah**) agar fitur dapat didemokan kepada pemilik toko.

Ketika pemilik toko sudah siap menginput data barang asli mereka:
1. Buka menu **Pengaturan** di sidebar kiri bawah.
2. Gulir ke bagian **Zona Bahaya (Reset Database)** &rarr; klik **"Kosongkan Seluruh Data"**.
3. Ketik `RESET` lalu konfirmasi.
   *(Catatan teknis: Fungsi `handleResetData` akan memanggil `resetAllData(db)` dan menyimpan `{ key: 'seedVersion', value: SEED_VERSION }` ke tabel `settings` sehingga saat halaman dimuat ulang, data simulasi tidak akan diisi kembali).*
4. Masih di menu **Pengaturan**, ubah:
   - **Nama Toko**, **Alamat Toko**, **Nomor Telepon**, dan **Catatan Kaki Struk**.
   - **Ukuran Kertas Printer Thermal** (`58mm` atau `80mm`).
   - Klik **Simpan Pengaturan**.
5. Pada kartu **Backup ke Folder Komputer**, klik **Pilih Folder Penyimpanan Lokal** dan arahkan ke partisi non-OS (misal `D:\Backup-Kasir`) untuk memudahkan backup rutin.
6. Di pengaturan **Printers & Scanners** Windows customer, pastikan printer thermal telah ditetapkan sebagai **Default Printer**.

---

## 9. Troubleshooting Teknis

| Gejala / Masalah | Penyebab | Solusi Teknis |
| :--- | :--- | :--- |
| **Muncul dialog Print Preview saat cetak struk** | Proses `msedge.exe` / `chrome.exe` dibuka tanpa flag `--kiosk-printing` atau printer default belum diset | Pastikan membuka aplikasi dari shortcut Desktop **"Kasir Toko"** dan set printer thermal sebagai **Default Printer** di Windows. |
| **Scanner barcode tidak langsung menambah barang ke keranjang** | Scanner diset tanpa akhiran `Enter` (CR/LF) atau jeda karakter $> 60\text{ ms}$ | Scan barcode konfigurasi *"Add CR/Enter Suffix"* pada buku manual scanner. |
| **Port 41731 gagal dibuka (Mode Offline Lokal)** | Proses `powershell.exe` zombie dari sesi sebelumnya | Buka Task Manager &rarr; akhiri proses `powershell.exe` latar belakang, atau jalankan ulang shortcut (script otomatis mendeteksi jika port 41731 sudah aktif). |
| **Update terbaru belum muncul di PC Customer (Mode PWA)** | Service Worker baru sedang menunggu di background | Pastikan PC customer terhubung ke internet, tutup jendela aplikasi **Kasir Toko**, lalu buka kembali. |

---

## 10. Roadmap Pengembangan ke Multi-Cabang (Cloud Sync)

Jika di masa mendatang customer membuka cabang baru dan membutuhkan sinkronisasi antar-cabang serta pemantauan *real-time* dari perangkat pemilik (Owner):
1. **Pertahankan Arsitektur Local-First (`PosDB`)**: Jangan mengubah pembacaan kasir menjadi *direct HTTP query* agar kasir tetap instan dan tahan gangguan internet.
2. **Tambahkan Atribut Sinkronisasi di [`src/db/types.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/db/types.ts)**:
   - Tambahkan `branchId: string` dan `syncedAt?: ISODate` pada entitas transaksi (`Sale`, `Purchase`, `StockMovement`, `CashSession`, `Expense`).
   - Gunakan prefix kode cabang pada generator nomor nota di [`src/db/counters.ts`](file:///run/media/wezz/New%20Volume/project/POS%20system/src/db/counters.ts) (misal: `CBG1-INV-20261108-0001`).
3. **Tambahkan Background Sync Worker (Supabase / Firebase)**:
   - Buat *service* sinkronisasi latar belakang yang mendorong baris dengan `syncedAt == null` ke PostgreSQL Cloud (Supabase) saat `navigator.onLine === true`, serta menarik pembaruan master produk/harga dari pusat.

