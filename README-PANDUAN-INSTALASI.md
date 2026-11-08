# 🚀 Panduan Instalasi Kasir Toko di Perangkat Customer (Windows)

Aplikasi POS ini dirancang dengan prinsip **100% Client-Side & Offline-First**. Anda dapat menginstalnya di laptop atau PC kasir Windows customer tanpa perlu meng-install Node.js, Git, terminal, atau database tambahan.

---

## 📦 Pilihan Cara Instalasi di Device Customer

Ada **2 Mode** yang disediakan oleh installer otomatis:

### Opsi 1: Mode Offline Lokal (Paling Mudah & Tanpa Perlu Internet)
Sangat cocok jika toko customer tidak punya WiFi / internet, atau Anda ingin install langsung dari **Flashdisk**.

#### Langkah-langkah:
1. Di laptop Anda (Linux), jalankan build produksi:
   ```bash
   npm run build
   ```
2. Copy seluruh folder project ini (atau cukup folder `dist`, `installer`, dan file `Install-Kasir.bat`) ke dalam **Flashdisk**.
3. Di PC / Laptop Windows customer:
   - Colokkan Flashdisk.
   - Buka foldernya, lalu **klik 2x file `Install-Kasir.bat`**.
   - Pilih **[1] Mode Offline Lokal**.
4. **Selesai!** 
   - Di Desktop customer akan otomatis muncul shortcut **"Kasir Toko"** lengkap dengan icon.
   - Ketika diklik 2x, aplikasi **langsung terbuka di jendela mandiri** (tanpa tab browser, tanpa address bar, dan tanpa terminal hitam).

---

### Opsi 2: Mode PWA Online (Bisa Update Otomatis dari Rumah)
Sangat cocok jika toko customer memiliki koneksi internet/WiFi dan Anda ingin bisa memperbarui fitur/memperbaiki bug dari rumah tanpa harus datang ke toko.

#### Langkah-langkah:
1. Upload/deploy hasil build (`dist/`) sekali saja ke hosting gratis seperti **Vercel**, **Netlify**, atau **Cloudflare Pages**.
2. Buka file `installer/config.txt`, ganti `PWA_URL` dengan link website Anda:
   ```txt
   MODE=pwa
   PWA_URL=https://nama-toko-anda.vercel.app
   ```
3. Di PC Windows customer:
   - Klik 2x file `Install-Kasir.bat`.
   - Pilih **[2] Mode PWA Online**.
4. **Selesai!** 
   - Begitu dibuka pertama kali, PWA akan otomatis men-cache seluruh file aplikasi ke dalam harddisk.
   - Setelah itu, internet dimatikan pun aplikasi **tetap jalan 100% offline**.
   - Jika Anda melakukan update di Vercel, customer akan otomatis mendapatkan versi terbaru saat ada koneksi internet.

---

## 🛡️ Fitur Keamanan & Kenyamanan yang Otomatis Aktif

Installer 1-klik (`Install-Kasir.bat`) otomatis mengonfigurasi sistem Windows dengan standar profesional:

1. **Profil Data Terisolasi (`--user-data-dir`)**:
   - Database IndexedDB toko disimpan di folder sistem khusus: `%LOCALAPPDATA%\KasirToko\Profile`.
   - **Kebal dari Hapus Riwayat:** Meskipun kasir membuka Chrome/Edge biasa lalu melakukan *"Hapus Riwayat / Clear Browsing Data"*, database toko **tidak akan terhapus**.
2. **Kunci Penyimpanan Permanen (`navigator.storage.persist()`)**:
   - Sistem operasi Windows dilarang menghapus database toko secara otomatis saat kapasitas harddisk menipis.
3. **Cetak Struk Instan (*Silent Printing*)**:
   - Mode `--kiosk-printing` otomatis diaktifkan. Saat kasir menekan tombol **`P`** pada dialog struk, kertas struk langsung dicetak keluar dari printer thermal tanpa memunculkan jendela dialog print Windows.
4. **Uninstaller Bersih**:
   - Disediakan file `Uninstall.bat` di dalam folder `%LOCALAPPDATA%\KasirToko` jika sewaktu-waktu aplikasi ingin dihapus tanpa menghilangkan database transaksi cadangan.

---

## 💾 Pencadangan Rutin (*Backup*)
Meskipun database sudah aman di sistem internal, kasir/pemilik toko tetap dapat mencadangkan data secara berkala lewat menu:
👉 **Pengaturan $\rightarrow$ Data Toko & Backup**
- **Unduh Berkas Backup (.json)**: Menyimpan file backup manual ke flashdisk atau folder `D:\`.
- **Pilih Folder Komputer**: Menghubungkan aplikasi langsung ke folder lokal agar backup bisa disimpan secara instan.

