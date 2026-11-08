import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import { PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { Modal } from '../../components/Modal'
import { ExportModal } from '../../components/ExportModal'
import {
  getStoreSettings,
  saveStoreSettings,
  exportDatabaseJson,
  importDatabaseJson,
  resetAllData,
  type StoreSettings,
  DEFAULT_STORE_SETTINGS,
} from '../../services/backup'
import { seedDemoData, SEED_VERSION } from '../../db/seed'

export function SettingsPage() {
  const toast = useToast()
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)

  // Modals
  const [exportOpen, setExportOpen] = useState(false)
  const [resetModalOpen, setResetModalOpen] = useState(false)
  const [resetConfirmText, setResetConfirmText] = useState('')
  const [isResetting, setIsResetting] = useState(false)

  // Local folder handle (File System Access API)
  const [dirHandle, setDirHandle] = useState<FileSystemDirectoryHandle | null>(null)
  const [folderName, setFolderName] = useState<string>('')

  useEffect(() => {
    getStoreSettings(db).then((res) => {
      setSettings(res)
      setLoading(false)
    })
  }, [])

  const handleSaveSettings = async () => {
    setIsSaving(true)
    try {
      await saveStoreSettings(db, settings)
      toast.show('Pengaturan toko & struk berhasil disimpan')
    } catch {
      toast.show('Gagal menyimpan pengaturan toko.', 'warning')
    } finally {
      setIsSaving(false)
    }
  }

  // Unduh backup JSON langsung ke browser
  const handleDownloadBackup = async () => {
    try {
      const jsonStr = await exportDatabaseJson(db)
      const blob = new Blob([jsonStr], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')

      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '')
      a.href = url
      a.download = `backup-pos-kelontong-${dateStr}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      toast.show('Berkas backup JSON berhasil diunduh')
    } catch {
      toast.show('Gagal mengekspor data backup.', 'warning')
    }
  }

  // Impor backup JSON dari file
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = async (evt) => {
      const content = evt.target?.result as string
      if (!content) return

      if (
        confirm(
          'PERINGATAN: Memulihkan backup akan menggantikan SELURUH data saat ini dengan data dari file backup. Lanjutkan?',
        )
      ) {
        try {
          const res = await importDatabaseJson(db, content)
          toast.show(`Data berhasil dipulihkan (${res.stats.products ?? 0} produk dimuat)`)
          setTimeout(() => window.location.reload(), 1000)
        } catch (err) {
          alert(err instanceof Error ? err.message : 'Gagal memulihkan backup.')
        }
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // Pilih folder backup lokal (File System Access API)
  const handleSelectFolder = async () => {
    if (!('showDirectoryPicker' in window)) {
      alert(
        'Browser Anda tidak mendukung File System Access API langsung. Silakan gunakan tombol "Unduh Berkas Backup (.json)".',
      )
      return
    }

    try {
      const picker = (
        window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> }
      ).showDirectoryPicker
      if (!picker) return
      const handle = await picker()
      setDirHandle(handle)
      setFolderName(handle.name)
      toast.show(`Folder "${handle.name}" berhasil dipilih untuk backup`)
    } catch {
      // User cancelled picker
    }
  }

  // Simpan ke folder yang dipilih
  const handleSaveToFolder = async () => {
    if (!dirHandle) return
    try {
      const jsonStr = await exportDatabaseJson(db)
      const now = new Date()
      const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filename = `backup-pos-kelontong-${timestamp}.json`

      const fileHandle = await dirHandle.getFileHandle(filename, { create: true })
      const writable = await fileHandle.createWritable()
      await writable.write(jsonStr)
      await writable.close()

      toast.show(`Backup berhasil disimpan ke file: ${filename}`)
    } catch {
      toast.show('Gagal menyimpan file ke folder komputer.', 'warning')
    }
  }

  // Muat data demo
  const handleSeedDemo = async () => {
    try {
      const count = await db.products.count()
      let force = false
      if (count > 0) {
        if (
          !confirm(
            'Database sudah berisi produk. Apakah Anda ingin mereset dan memuat ulang data contoh demo lengkap (24 produk, bon pelanggan, dan kasir)?',
          )
        ) {
          return
        }
        force = true
      }
      const ok = await seedDemoData(db, force)
      if (ok) {
        toast.show('Data contoh toko kelontong berhasil dimuat')
        setTimeout(() => window.location.reload(), 1000)
      } else {
        toast.show('Gagal memuat data demo.', 'warning')
      }
    } catch {
      toast.show('Gagal memuat data demo.', 'warning')
    }
  }

  // Reset database
  const handleResetData = async () => {
    if (resetConfirmText !== 'RESET') {
      alert('Ketik kata "RESET" untuk mengonfirmasi penghapusan data.')
      return
    }

    setIsResetting(true)
    try {
      await resetAllData(db)
      await db.settings.put({ key: 'seedVersion', value: SEED_VERSION })
      toast.show('Seluruh data berhasil dikosongkan')
      setResetModalOpen(false)
      setTimeout(() => window.location.reload(), 1000)
    } catch {
      toast.show('Gagal mengosongkan data.', 'warning')
    } finally {
      setIsResetting(false)
    }
  }

  if (loading) {
    return (
      <div className="page">
        <PageHeader title="Pengaturan" subtitle="Memuat data pengaturan…" />
      </div>
    )
  }

  return (
    <div className="page">
      <PageHeader
        title="Pengaturan &amp; Backup Sistem"
        subtitle="Identitas toko pada struk kasir, ukuran kertas thermal printer, dan pencadangan data lokal"
      />

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        {/* Kolom Kiri: Profil Toko & Struk */}
        <div className="card card-flush">
          <div className="card-head">
            <div className="card-title">
              <Icon name="receipt" size={18} />
              <span>Profil Toko &amp; Struk Belanja</span>
            </div>
          </div>

          <div className="card-pad">
            <div className="stack">
              <div className="field">
                <label className="field-label" htmlFor="input-store-name">
                  Nama Toko *
                </label>
                <input
                  id="input-store-name"
                  className="input"
                  placeholder="mis. TOKO KELONTONG BAROKAH"
                  value={settings.storeName}
                  onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="input-store-address">
                  Alamat Toko
                </label>
                <input
                  id="input-store-address"
                  className="input"
                  placeholder="mis. Jl. Raya Pasar Baru No. 12"
                  value={settings.storeAddress}
                  onChange={(e) => setSettings({ ...settings, storeAddress: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="input-store-phone">
                  Nomor Telepon / WhatsApp Toko
                </label>
                <input
                  id="input-store-phone"
                  className="input"
                  placeholder="mis. 0812-3456-7890"
                  value={settings.storePhone}
                  onChange={(e) => setSettings({ ...settings, storePhone: e.target.value })}
                />
              </div>

              <div className="field">
                <span className="field-label">Ukuran Kertas Thermal Printer</span>
                <div className="segmented" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={settings.paperWidth === '58mm' ? 'active' : ''}
                    onClick={() => setSettings({ ...settings, paperWidth: '58mm' })}
                  >
                    58 mm (Printer Mini)
                  </button>
                  <button
                    type="button"
                    className={settings.paperWidth === '80mm' ? 'active' : ''}
                    onClick={() => setSettings({ ...settings, paperWidth: '80mm' })}
                  >
                    80 mm (Printer Lebar)
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="input-receipt-footer">
                  Pesan Penutup Struk (Footer)
                </label>
                <textarea
                  id="input-receipt-footer"
                  className="textarea"
                  rows={3}
                  placeholder="Pesan ucapan terima kasih di bagian bawah struk"
                  value={settings.receiptFooter}
                  onChange={(e) => setSettings({ ...settings, receiptFooter: e.target.value })}
                />
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveSettings}
                disabled={isSaving}
                id="btn-simpan-pengaturan-toko"
              >
                <Icon name="check" size={16} /> {isSaving ? 'Menyimpan…' : 'Simpan Profil & Struk'}
              </button>
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Backup & Pemulihan */}
        <div className="stack" style={{ gap: '20px' }}>
          {/* Card Backup Manual & Lokal */}
          <div className="card card-flush">
            <div className="card-head">
              <div className="card-title">
                <Icon name="download" size={18} />
                <span>Pencadangan Data (Backup Lokal)</span>
              </div>
            </div>

            <div className="card-pad">
              <p className="muted" style={{ marginBottom: '16px', lineHeight: 1.55 }}>
                Seluruh data POS disimpan secara aman di browser lokal Anda. Sangat disarankan untuk rutin
                mengunduh berkas backup agar data transaksi dan stok selalu aman.
              </p>

              <div className="btn-group" style={{ marginBottom: '16px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleDownloadBackup}
                  id="btn-download-backup"
                >
                  <Icon name="download" size={16} /> Unduh Backup JSON
                </button>

                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setExportOpen(true)}
                  id="btn-settings-ekspor-spreadsheet"
                >
                  <Icon name="download" size={16} /> Ekspor Data (.csv / .xlsx)
                </button>

                <label className="btn btn-outline" style={{ cursor: 'pointer' }}>
                  <Icon name="upload" size={16} /> Pulihkan Data (Restore .json)
                  <input
                    type="file"
                    accept=".json"
                    className="visually-hidden"
                    onChange={handleImportBackup}
                  />
                </label>
              </div>

              {/* Folder Otomatis di Komputer */}
              <div
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  padding: '14px 16px',
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                  Simpan Backup ke Folder Komputer (File System API)
                </div>
                <p className="muted" style={{ fontSize: '0.8125rem', marginBottom: '12px' }}>
                  Pilih folder di laptop/komputer Anda (mis. folder Dokumen atau Google Drive) untuk menyimpan
                  berkas backup langsung dengan 1 klik.
                </p>

                {folderName ? (
                  <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <span className="badge badge-primary">Folder Aktif: {folderName}</span>
                    <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveToFolder}>
                      <Icon name="download" size={14} /> Simpan Backup ke Folder Ini
                    </button>
                  </div>
                ) : (
                  <button type="button" className="btn btn-sm btn-outline" onClick={handleSelectFolder}>
                    <Icon name="settings" size={14} /> Hubungkan Folder Komputer
                  </button>
                )}
              </div>

              {/* Installer Windows 1-Klik */}
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 'var(--radius)',
                  padding: '14px 16px',
                }}
              >
                <div
                  style={{
                    fontWeight: 700,
                    marginBottom: '4px',
                    color: '#166534',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Icon name="box" size={16} />
                  <span>Aplikasi Desktop &amp; Installer Windows (1-Klik)</span>
                </div>
                <p style={{ fontSize: '0.8125rem', marginBottom: '12px', color: '#14532d' }}>
                  Pasang sistem kasir di PC Windows agar berjalan mandiri tanpa tab browser, data kebal pembersihan riwayat browser, dan cetak struk instan tanpa jendela print preview.
                </p>
                <div
                  className="row"
                  style={{
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <a
                    href="/Installer-Kasir-Windows.zip"
                    download="Installer-Kasir-Windows.zip"
                    className="btn btn-sm btn-primary"
                    id="btn-download-installer"
                  >
                    <Icon name="download" size={14} /> Unduh Installer Windows (.zip)
                  </a>
                  <span className="cell-sub" style={{ fontSize: '11px' }}>
                    Ukuran: ~43 KB · Untuk Windows 10 &amp; 11
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Card Data Contoh & Pembersihan */}
          <div className="card card-flush">
            <div className="card-head">
              <div className="card-title">
                <Icon name="settings" size={18} />
                <span>Data Contoh &amp; Reset Toko</span>
              </div>
            </div>

            <div className="card-pad">
              <div className="summary-list">
                <div className="summary-row" style={{ paddingTop: 0 }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>Muat Data Contoh Toko Kelontong</div>
                    <div className="cell-sub">
                      Isi database dengan sembako, beras, minyak, mie instan, dan supplier demo.
                    </div>
                  </div>
                  <button type="button" className="btn btn-sm btn-subtle" onClick={handleSeedDemo}>
                    Muat Data Demo
                  </button>
                </div>

                <div className="summary-row" style={{ paddingBottom: 0 }}>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--danger)' }}>
                      Kosongkan / Reset Seluruh Data
                    </div>
                    <div className="cell-sub">
                      Hapus semua produk, riwayat penjualan, hutang, dan buku kas.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    style={{ color: 'var(--danger)', borderColor: 'rgba(220, 38, 38, 0.35)' }}
                    onClick={() => {
                      setResetConfirmText('')
                      setResetModalOpen(true)
                    }}
                  >
                    <Icon name="trash" size={14} /> Reset Data
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Reset */}
      <Modal
        open={resetModalOpen}
        title="Konfirmasi Reset Seluruh Data Toko"
        onClose={() => setResetModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setResetModalOpen(false)}
              disabled={isResetting}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleResetData}
              disabled={resetConfirmText !== 'RESET' || isResetting}
              id="btn-konfirmasi-reset-db"
            >
              {isResetting ? 'Mengosongkan…' : 'Ya, Hapus Seluruh Data'}
            </button>
          </>
        }
      >
        <div className="stack">
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>
              <strong>TINDAKAN INI BERSIFAT PERMANEN!</strong>
              <div>Semua data transaksi penjualan, produk, bon pelanggan, dan kasir akan dihapus.</div>
            </div>
          </div>

          <p className="muted" style={{ lineHeight: 1.5 }}>
            Pastikan Anda sudah mengunduh berkas backup jika data saat ini masih dibutuhkan.
          </p>

          <div className="field">
            <label className="field-label" htmlFor="input-confirm-reset">
              Ketik kata <strong>RESET</strong> dengan huruf kapital untuk mengonfirmasi:
            </label>
            <input
              id="input-confirm-reset"
              className="input"
              placeholder="RESET"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              autoFocus
            />
          </div>
        </div>
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialDataset="all"
      />
    </div>
  )
}
