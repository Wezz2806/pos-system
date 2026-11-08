import { useState } from 'react'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { formatRupiah } from '../../domain/money'
import { seedDemoData } from '../../db/seed'
import { db } from '../../db/db'

interface DemoCheatsheetModalProps {
  open: boolean
  initialTab?: 'shortcuts' | 'barcodes' | 'customers' | 'scenarios'
  onClose: () => void
  onSelectBarcode: (code: string) => void
  onReloadData?: () => void
}

interface BarcodeItem {
  code: string
  name: string
  unit: string
  retail: number
  semi?: number
  wholesale?: number
  category: string
}

const DEMO_BARCODES: BarcodeItem[] = [
  // Mie
  { code: '089686010947', name: 'Indomie Goreng Spesial 85g', unit: 'pcs', retail: 3500, semi: 3300, wholesale: 3150, category: 'Mie' },
  { code: '089686010954', name: 'Indomie Goreng Spesial 85g', unit: 'dus (40)', retail: 135000, semi: 129000, wholesale: 124000, category: 'Mie' },
  { code: '089686010114', name: 'Indomie Kuah Kari Ayam 72g', unit: 'pcs', retail: 3500, semi: 3300, wholesale: 3150, category: 'Mie' },
  { code: '8998866200215', name: 'Mie Sedaap Goreng 90g', unit: 'pcs', retail: 3500, semi: 3300, wholesale: 3100, category: 'Mie' },

  // Sembako
  { code: '8991001100011', name: 'Beras Rojolele Super 5 kg', unit: 'karung', retail: 75000, semi: 72000, wholesale: 69500, category: 'Sembako' },
  { code: '8991001100028', name: 'Beras Ramos Setra 10 kg', unit: 'karung', retail: 145000, semi: 140000, wholesale: 136000, category: 'Sembako' },
  { code: '8992741911116', name: 'Gula Pasir Kristal Putih', unit: 'kg (desimal)', retail: 18000, semi: 17000, wholesale: 16500, category: 'Sembako' },
  { code: '8999999030101', name: 'Minyak Goreng Bimoli 1 L', unit: 'pouch', retail: 19000, semi: 18000, wholesale: 17200, category: 'Sembako' },
  { code: '8999999030125', name: 'Minyak Goreng Bimoli 1 L', unit: 'dus (12)', retail: 222000, semi: 212000, wholesale: 204000, category: 'Sembako' },
  { code: '8999999030200', name: 'Minyak Goreng Filma 2 L', unit: 'pouch', retail: 37000, semi: 35500, wholesale: 34000, category: 'Sembako' },
  { code: '8990001000015', name: 'Telur Ayam Negeri Fresh', unit: 'kg (desimal)', retail: 28000, semi: 27000, wholesale: 26000, category: 'Sembako' },
  { code: '8992775211012', name: 'Tepung Terigu Segitiga Biru', unit: 'kg', retail: 13500, semi: 12500, wholesale: 11800, category: 'Sembako' },

  // Minuman
  { code: '8991111020030', name: 'Kopi Kapal Api Special Mix', unit: 'sachet', retail: 1500, semi: 1400, wholesale: 1300, category: 'Minuman' },
  { code: '8991111020108', name: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', retail: 14000, semi: 13200, wholesale: 12500, category: 'Minuman' },
  { code: '8992753211440', name: 'Luwak White Koffie Original', unit: 'sachet', retail: 1500, semi: 1400, wholesale: 1300, category: 'Minuman' },
  { code: '8999777010019', name: 'Teh Botol Sosro 450 ml', unit: 'btl', retail: 5000, semi: 4600, wholesale: 4300, category: 'Minuman' },
  { code: '8996001600269', name: 'Le Minerale 600 ml', unit: 'btl', retail: 3500, semi: 3200, wholesale: 3000, category: 'Minuman' },
  { code: '8991002101345', name: 'Teh Pucuk Harum 350 ml', unit: 'btl', retail: 3500, semi: 3200, wholesale: 3000, category: 'Minuman' },

  // Rumah Tangga
  { code: '8999999052025', name: 'Sunlight Jeruk Nipis 650 ml', unit: 'pouch', retail: 15000, semi: 14000, wholesale: 13200, category: 'Kebersihan' },
  { code: '8999999040404', name: 'Sabun Mandi Lifebuoy Total 10', unit: 'pcs', retail: 4500, semi: 4200, wholesale: 4000, category: 'Kebersihan' },
  { code: '8999999014101', name: 'Pasta Gigi Pepsodent 190 g', unit: 'pcs', retail: 14500, semi: 13800, wholesale: 13000, category: 'Kebersihan' },
  { code: '8999999021208', name: 'Deterjen Rinso Anti Noda 770 g', unit: 'bks', retail: 21000, semi: 20000, wholesale: 19000, category: 'Kebersihan' },

  // Rokok
  { code: '8999988001015', name: 'Sampoerna A Mild 16', unit: 'bks', retail: 34000, semi: 33500, wholesale: 33000, category: 'Rokok' },
  { code: '8999988001107', name: 'Sampoerna A Mild 16', unit: 'slop (10)', retail: 335000, semi: 330000, wholesale: 326000, category: 'Rokok' },
  { code: '8992761011117', name: 'Djarum Super 12', unit: 'bks', retail: 24000, semi: 23500, wholesale: 23000, category: 'Rokok' },
  { code: '8992761011100', name: 'Djarum Super 12', unit: 'slop (10)', retail: 235000, semi: 230000, wholesale: 226000, category: 'Rokok' },
]

export function DemoCheatsheetModal({ open, initialTab = 'shortcuts', onClose, onSelectBarcode, onReloadData }: DemoCheatsheetModalProps) {
  const toast = useToast()
  const [tab, setTab] = useState<'shortcuts' | 'barcodes' | 'customers' | 'scenarios'>(initialTab)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [isResetting, setIsResetting] = useState(false)

  if (!open) return null

  const copyToClipboard = (code: string) => {
    navigator.clipboard.writeText(code)
    setCopiedCode(code)
    toast.show(`Barcode ${code} disalin ke clipboard`)
    setTimeout(() => setCopiedCode(null), 2000)
  }

  const handlePickBarcode = (code: string) => {
    onSelectBarcode(code)
    toast.show(`Barcode ${code} dimasukkan ke pencarian kasir`)
    onClose()
  }

  const handleReloadDemo = async () => {
    if (confirm('Apakah Anda ingin memuat ulang seluruh data contoh (24 produk, pelanggan, bon, dan riwayat)?')) {
      setIsResetting(true)
      try {
        await seedDemoData(db, true)
        toast.show('Data contoh berhasil diperbarui')
        onReloadData?.()
        onClose()
        setTimeout(() => window.location.reload(), 600)
      } catch {
        toast.show('Gagal memuat ulang data demo', 'warning')
      } finally {
        setIsResetting(false)
      }
    }
  }

  return (
    <Modal
      open
      title="💡 Panduan & Data Dummy Uji Coba Kasir"
      onClose={onClose}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
          <button
            className="btn btn-sm btn-outline"
            style={{ color: 'var(--primary)' }}
            onClick={handleReloadDemo}
            disabled={isResetting}
          >
            <Icon name="box" size={14} /> {isResetting ? 'Memuat ulang...' : 'Muat Ulang Data Demo'}
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Tutup
          </button>
        </div>
      }
    >
      <div className="stack" style={{ gap: '16px' }}>
        {/* Tab Buttons */}
        <div className="segmented" style={{ width: '100%' }}>
          <button
            type="button"
            className={tab === 'shortcuts' ? 'active' : ''}
            onClick={() => setTab('shortcuts')}
          >
            ⌨️ Shortcut Keyboard
          </button>
          <button
            type="button"
            className={tab === 'barcodes' ? 'active' : ''}
            onClick={() => setTab('barcodes')}
          >
            Daftar Barcode ({DEMO_BARCODES.length})
          </button>
          <button
            type="button"
            className={tab === 'customers' ? 'active' : ''}
            onClick={() => setTab('customers')}
          >
            Pelanggan &amp; Bon
          </button>
          <button
            type="button"
            className={tab === 'scenarios' ? 'active' : ''}
            onClick={() => setTab('scenarios')}
          >
            Skenario Pengujian
          </button>
        </div>

        {/* TAB 0: SHORTCUTS */}
        {tab === 'shortcuts' && (
          <div className="stack" style={{ gap: '14px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              Kasir dapat beroperasi <strong>100% menggunakan keyboard</strong> tanpa menyentuh mouse atau touchpad:
            </div>

            <div style={{ maxHeight: '380px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <table className="table" style={{ fontSize: '13px', margin: 0 }}>
                <thead>
                  <tr>
                    <th style={{ width: '140px' }}>Tombol</th>
                    <th>Fungsi / Aksi Kasir</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><kbd className="badge">Ketik langsung</kbd></td>
                    <td>Langsung mencari produk dari mana saja (tanpa perlu klik kolom cari)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">↑ / ↓</kbd></td>
                    <td>Navigasi daftar hasil produk katalog</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Enter</kbd></td>
                    <td>Masukkan produk terpilih ke keranjang belanja (atau buka pilihan varian jika produk bervarian)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">↑ / ↓ (di Varian)</kbd></td>
                    <td>Pilih baris varian produk (rasa/ukuran)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">← / → (di Varian)</kbd></td>
                    <td>Kurangi / tambah kuantitas varian terpilih (-1 / +1)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Ketik Angka (di Varian)</kbd></td>
                    <td>Isi jumlah kuantitas varian langsung (0-9)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">+ / -</kbd></td>
                    <td>Tambah / kurangi jumlah (qty) item keranjang</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Delete</kbd></td>
                    <td>Hapus item keranjang yang sedang terpilih</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Alt + ↑ / ↓</kbd></td>
                    <td>Pindah baris item di keranjang belanja</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F1</kbd></td>
                    <td>Buka panduan shortcut kasir ini</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F2</kbd></td>
                    <td>Fokus kembali ke kolom pencarian</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F3</kbd></td>
                    <td>Pilih / ganti pelanggan (bisa cari nama &amp; enter)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F4</kbd></td>
                    <td>Ganti tingkat harga (Eceran ↔ Semi Grosir ↔ Grosir)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F5</kbd></td>
                    <td>Tahan transaksi antrean sementara (Hold)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F6</kbd></td>
                    <td>Buka daftar transaksi yang ditahan</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F7</kbd></td>
                    <td>Lihat riwayat transaksi kasir &amp; pembatalan (Void)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F8</kbd></td>
                    <td>Fokus ke potongan / diskon nota</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F9 / F12</kbd></td>
                    <td>Buka pembayaran (Bayar)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F10</kbd></td>
                    <td>Ubah harga kustom item keranjang</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Esc</kbd></td>
                    <td>Tutup modal dialog / bersihkan pencarian</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Enter (di Bayar)</kbd></td>
                    <td>Selesaikan transaksi / simpan pembayaran (atau otomatis buka pilih pelanggan jika bon)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F1 / F2 / F3 (di Bayar)</kbd></td>
                    <td>Pilih metode bayar (F1: Tunai · F2: QRIS · F3: Transfer)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">↑ / ↓ (di Bayar)</kbd></td>
                    <td>Pilih pecahan uang cepat (Smart Cash: Uang Pas, 50rb, 100rb, dll.)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F4 / Alt+P (di Bayar)</kbd></td>
                    <td>Reset kembali ke Uang Pas</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F5 / Alt+B (di Bayar)</kbd></td>
                    <td>Bon Penuh (Rp 0)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F6 / Alt+C (di Bayar)</kbd></td>
                    <td>Pilih atau ganti pelanggan</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">F7 / Alt+N (di Bayar)</kbd></td>
                    <td>Tulis catatan nota penjualan</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Alt+I (di Bayar)</kbd></td>
                    <td>Izinkan transaksi melebihi limit bon pelanggan</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">P / Ctrl+P (di Struk)</kbd></td>
                    <td>Cetak struk ke printer thermal</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Enter (di Struk)</kbd></td>
                    <td>Mulai transaksi baru (kasir langsung siap scan barang berikutnya)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">Shift + Enter (di Struk)</kbd></td>
                    <td>Cetak struk lalu otomatis mulai transaksi baru</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">K / 1 / 2 (di Struk)</kbd></td>
                    <td>Ganti ukuran kertas thermal (58mm ↔ 80mm)</td>
                  </tr>
                  <tr>
                    <td><kbd className="badge">↑ / ↓ (di Struk)</kbd></td>
                    <td>Gulung pratinjau struk ke atas / bawah</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 1: BARCODES */}
        {tab === 'barcodes' && (
          <div className="stack" style={{ gap: '10px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              Klik <strong>Pilih</strong> untuk langsung memasukkan barcode ke kasir, atau <strong>Salin</strong> untuk uji coba scanner USB / paste:
            </div>

            <div style={{ maxHeight: '380px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <table className="table" style={{ fontSize: '12px', margin: 0 }}>
                <thead>
                  <tr>
                    <th>Barcode</th>
                    <th>Nama Produk</th>
                    <th>Satuan</th>
                    <th>Harga (Satuan / Grosir)</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {DEMO_BARCODES.map((b) => (
                    <tr key={b.code}>
                      <td>
                        <code style={{ fontSize: '11px', background: 'var(--bg-card-subtle)', padding: '2px 4px', borderRadius: 4 }}>
                          {b.code}
                        </code>
                      </td>
                      <td>
                        <strong>{b.name}</strong>
                      </td>
                      <td>
                        <span className="badge">{b.unit}</span>
                      </td>
                      <td className="num">
                        {formatRupiah(b.retail)}
                        {b.wholesale && (
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            Grosir: {formatRupiah(b.wholesale)}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          className="btn btn-sm btn-subtle"
                          style={{ marginRight: '4px', padding: '2px 6px' }}
                          onClick={() => copyToClipboard(b.code)}
                          title="Salin Barcode"
                        >
                          {copiedCode === b.code ? '✓' : 'Salin'}
                        </button>
                        <button
                          className="btn btn-sm btn-primary"
                          style={{ padding: '2px 8px' }}
                          onClick={() => handlePickBarcode(b.code)}
                          title="Gunakan di Kasir"
                        >
                          Pilih
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: CUSTOMERS & BON */}
        {tab === 'customers' && (
          <div className="stack" style={{ gap: '12px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              Data pelanggan dummy dengan variasi batas kredit dan hutang aktif untuk menguji sistem pembayaran bon:
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
              <div className="card" style={{ padding: '12px', borderLeft: '4px solid var(--primary)' }}>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Bu Sri (Tetangga RT 03)</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>📱 0812-3456-7890</div>
                <div style={{ fontSize: '12px' }}>Batas Limit: <strong>{formatRupiah(500000)}</strong></div>
                <div style={{ fontSize: '12px', color: 'var(--warning)', fontWeight: 600 }}>Bon Aktif: {formatRupiah(85000)}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Sisa limit bon: {formatRupiah(415000)}</div>
              </div>

              <div className="card" style={{ padding: '12px', borderLeft: '4px solid #0284c7' }}>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Pak Joko (Warung Kopi)</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>📱 0813-8888-9999</div>
                <div style={{ fontSize: '12px' }}>Batas Limit: <strong>{formatRupiah(2000000)}</strong></div>
                <div style={{ fontSize: '12px', color: 'var(--warning)', fontWeight: 600 }}>Bon Aktif: {formatRupiah(450000)}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Pelanggan semi-grosir &amp; grosir</div>
              </div>

              <div className="card" style={{ padding: '12px', borderLeft: '4px solid var(--danger)' }}>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Pak Bambang (Bengkel Motor)</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>📱 0818-1234-5678</div>
                <div style={{ fontSize: '12px' }}>Batas Limit: <strong>{formatRupiah(300000)}</strong></div>
                <div style={{ fontSize: '12px', color: 'var(--danger)', fontWeight: 700 }}>Bon Aktif: {formatRupiah(280000)}</div>
                <div style={{ fontSize: '11px', color: 'var(--danger)' }}>⚠️ Sisa limit tinggal Rp 20.000 (Bagus untuk uji limit kredit)</div>
              </div>

              <div className="card" style={{ padding: '12px', borderLeft: '4px solid #10b981' }}>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Bu Ratna (Katering Berkah)</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>📱 0815-7777-6666</div>
                <div style={{ fontSize: '12px' }}>Batas Limit: <strong>{formatRupiah(1500000)}</strong></div>
                <div style={{ fontSize: '12px', color: 'var(--success)', fontWeight: 600 }}>Bon Aktif: Rp 0 (Lunas)</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Pelanggan bersih, bisa uji coba bon dari nol</div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SCENARIOS */}
        {tab === 'scenarios' && (
          <div className="stack" style={{ gap: '12px', fontSize: '0.8125rem' }}>
            <div className="card card-pad" style={{ padding: '14px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--primary-ink)' }}>
                1. Uji Coba Scan Barcode &amp; Pencarian Cepat
              </div>
              <div>
                Klik kolom pencarian kasir lalu ketik <code>089686010947</code> (Indomie Goreng) atau <code>8991111020030</code> (Kopi Kapal Api), atau klik tombol <strong>Pilih</strong> pada tab Daftar Barcode.
              </div>
            </div>

            <div className="card card-pad" style={{ padding: '14px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--primary-ink)' }}>
                2. Uji Coba 3-Tingkat Harga (Satuan, Semi Grosir, Grosir)
              </div>
              <div>
                Masukkan Indomie Goreng ke keranjang (default Satuan Rp 3.500). Ganti tingkat harga di pojok kanan atas keranjang ke <strong>Semi Grosir</strong> (Rp 3.300) atau <strong>Grosir</strong> (Rp 3.150). Seluruh item non-custom otomatis menyesuaikan.
              </div>
            </div>

            <div className="card card-pad" style={{ padding: '14px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--primary-ink)' }}>
                3. Uji Coba Multi-Satuan &amp; Desimal
              </div>
              <div>
                - Ganti satuan Indomie dari <code>pcs</code> ke <code>dus (40)</code> langsung di keranjang.
                <br />
                - Masukkan Gula Pasir atau Telur Ayam, lalu ubah kuantitasnya menjadi desimal seperti <code>1.5</code> kg atau <code>0.5</code> kg.
              </div>
            </div>

            <div className="card card-pad" style={{ padding: '14px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--primary-ink)' }}>
                4. Uji Coba Harga Khusus (Custom Price) &amp; Proteksi HPP
              </div>
              <div>
                Klik nominal harga satuan pada salah satu baris produk di keranjang. Coba turunkan harga di bawah harga modal (HPP) toko. Sistem akan memberikan indikator peringatan agar kasir waspada tidak menjual rugi.
              </div>
            </div>

            <div className="card card-pad" style={{ padding: '14px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--primary-ink)' }}>
                5. Uji Coba Pembayaran Bon &amp; Batas Kredit
              </div>
              <div>
                Pilih pelanggan <strong>Pak Bambang</strong>. Klik tombol <strong>Bayar</strong> dengan total belanja di atas Rp 20.000, lalu pilih bayar 0 atau kurang dari total. Sistem akan memvalidasi apakah transaksi melewati batas limit kredit Rp 300.000.
              </div>
            </div>

            <div className="card card-pad" style={{ padding: '14px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--primary-ink)' }}>
                6. Uji Coba Tahan Transaksi &amp; Struk Belanja
              </div>
              <div>
                Klik tombol <strong>Tahan</strong> di bagian bawah keranjang saat pembeli masih mengambil barang lain. Lakukan transaksi lain, kemudian klik tombol <strong>Ditahan</strong> di bagian atas halaman kasir untuk melanjutkan kembali keranjang sebelumnya. Selesaikan pembayaran untuk melihat tampilan struk thermal belanja!
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
