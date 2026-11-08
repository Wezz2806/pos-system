import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Customer } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { InputRupiah } from '../../components/InputRupiah'
import { formatRupiah } from '../../domain/money'
import { useToast } from '../../components/toastContext'
import { saveCustomer, CustomerError } from '../../services/customers'

interface Props {
  open: boolean
  selectedCustomerId?: number
  onSelect: (customer?: Customer) => void
  onClose: () => void
}

export function CustomerSelectModal({ open, selectedCustomerId, onSelect, onClose }: Props) {
  if (!open) return null
  return <CustomerSelectInner selectedCustomerId={selectedCustomerId} onSelect={onSelect} onClose={onClose} />
}

function CustomerSelectInner({
  selectedCustomerId,
  onSelect,
  onClose,
}: {
  selectedCustomerId?: number
  onSelect: (customer?: Customer) => void
  onClose: () => void
}) {
  const toast = useToast()
  const customers = useLiveQuery(() =>
    db.customers.toArray().then((list) => list.filter((c) => c.active)),
  )

  const [query, setQuery] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [highlightedIdx, setHighlightedIdx] = useState(0)

  // Form tambah pelanggan baru
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newAddress, setNewAddress] = useState('')
  const [newDebtLimit, setNewDebtLimit] = useState(0)
  const [newNote, setNewNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const cleanQuery = query.trim().toLowerCase()
  const filtered = useMemo(() => {
    const list = customers ?? []
    if (!cleanQuery) return list
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(cleanQuery) ||
        (c.phone && c.phone.includes(cleanQuery)) ||
        (c.address && c.address.toLowerCase().includes(cleanQuery)),
    )
  }, [customers, cleanQuery])

  const safeHighlightedIdx =
    highlightedIdx >= 0 && highlightedIdx < filtered.length ? highlightedIdx : 0

  const handleStartAdd = useCallback((prefillName?: string) => {
    setNewName(prefillName ?? query.trim())
    setNewPhone('')
    setNewAddress('')
    setNewDebtLimit(0)
    setNewNote('')
    setFormError('')
    setIsAdding(true)
  }, [query])

  const handleCancelAdd = useCallback(() => {
    setIsAdding(false)
    setFormError('')
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (isAdding) {
          handleCancelAdd()
        } else {
          onClose()
        }
        return
      }

      if (!isAdding) {
        if (e.key === 'ArrowDown' && filtered.length > 0) {
          e.preventDefault()
          e.stopImmediatePropagation()
          setHighlightedIdx((prev) => (prev + 1) % filtered.length)
          return
        }
        if (e.key === 'ArrowUp' && filtered.length > 0) {
          e.preventDefault()
          e.stopImmediatePropagation()
          setHighlightedIdx((prev) => (prev <= 0 ? filtered.length - 1 : prev - 1))
          return
        }
        if (e.key === 'Enter') {
          e.preventDefault()
          e.stopImmediatePropagation()
          if (filtered.length > 0 && filtered[safeHighlightedIdx]) {
            onSelect(filtered[safeHighlightedIdx])
            onClose()
          } else if (cleanQuery) {
            handleStartAdd(query.trim())
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    isAdding,
    filtered,
    safeHighlightedIdx,
    cleanQuery,
    query,
    onSelect,
    onClose,
    handleStartAdd,
    handleCancelAdd,
  ])

  const handleCreate = async () => {
    setFormError('')
    const clean = newName.trim()
    if (!clean) {
      setFormError('Nama pelanggan wajib diisi.')
      return
    }

    setIsSubmitting(true)
    try {
      const newId = await saveCustomer(db, {
        name: clean,
        phone: newPhone.trim() || undefined,
        address: newAddress.trim() || undefined,
        debtLimit: newDebtLimit > 0 ? newDebtLimit : undefined,
        note: newNote.trim() || undefined,
      })

      const created = await db.customers.get(newId)
      toast.show(`Pelanggan "${clean}" berhasil ditambahkan & dipilih`, 'success')
      if (created) onSelect(created)
      onClose()
    } catch (e) {
      setFormError(e instanceof CustomerError ? e.message : 'Gagal menambahkan pelanggan.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      large={isAdding}
      title={isAdding ? 'Tambah Pelanggan Baru' : 'Pilih Pelanggan'}
      onClose={onClose}
      footer={
        <div className="row spacer" style={{ width: '100%' }}>
          {isAdding ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={handleCancelAdd} disabled={isSubmitting}>
                ← Kembali ke Daftar
              </button>
              <span className="spacer" />
              <button type="button" className="btn" onClick={onClose} disabled={isSubmitting}>
                Batal
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreate}
                disabled={isSubmitting}
                id="btn-simpan-pilih-pelanggan"
              >
                {isSubmitting ? 'Menyimpan...' : 'Simpan & Pilih Pelanggan'}
              </button>
            </>
          ) : (
            <>
              {selectedCustomerId && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    onSelect(undefined)
                    onClose()
                  }}
                >
                  Hapus Pelanggan (Gunakan Pelanggan Umum)
                </button>
              )}
              <span className="spacer" />
              <button type="button" className="btn" onClick={onClose}>
                Tutup
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="stack">
        {!isAdding ? (
          <>
            {/* Pencarian dan tombol tambah baru */}
            <div className="row" style={{ gap: 8 }}>
              <div className="search flex-1">
                <Icon name="search" size={18} />
                <input
                  className="input"
                  placeholder="Cari nama, nomor telepon, atau alamat..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                  id="input-cari-pelanggan"
                />
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleStartAdd()}
                id="btn-tambah-pelanggan-baru"
                title="Tambah pelanggan baru langsung dari kasir"
              >
                <Icon name="plus" size={16} /> Pelanggan Baru
              </button>
            </div>

            {/* Daftar Pelanggan */}
            <div
              style={{
                maxHeight: '360px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                paddingRight: 2,
              }}
            >
              {filtered.length === 0 ? (
                <div
                  className="card card-pad stack"
                  style={{
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '28px 16px',
                    textAlign: 'center',
                    background: 'var(--surface-2)',
                  }}
                >
                  <Icon name="users" size={32} />
                  <div>
                    {cleanQuery ? (
                      <>
                        <strong>Pelanggan &ldquo;{query.trim()}&rdquo; tidak ditemukan.</strong>
                        <div className="cell-sub" style={{ marginTop: 4 }}>
                          Belum terdaftar di database toko Anda.
                        </div>
                      </>
                    ) : (
                      <>
                        <strong>Belum ada data pelanggan</strong>
                        <div className="cell-sub" style={{ marginTop: 4 }}>
                          Daftarkan pelanggan langganan untuk mencatat bon dan riwayat transaksi.
                        </div>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ marginTop: 8 }}
                    onClick={() => handleStartAdd(query.trim())}
                    id="btn-daftar-pelanggan-cepat"
                  >
                    <Icon name="plus" size={16} />
                    {cleanQuery
                      ? `Daftarkan "${query.trim()}" Sekarang`
                      : 'Tambah Pelanggan Baru'}
                  </button>
                </div>
              ) : (
                filtered.map((c, idx) => {
                  const isSelected = c.id === selectedCustomerId
                  const isHighlighted = idx === safeHighlightedIdx
                  return (
                    <div
                      key={c.id}
                      className="card card-pad row"
                      style={{
                        cursor: 'pointer',
                        padding: '12px 14px',
                        borderColor: isSelected || isHighlighted ? 'var(--primary)' : undefined,
                        background: isSelected ? 'var(--primary-soft)' : isHighlighted ? 'var(--surface)' : undefined,
                        boxShadow: isHighlighted ? '0 0 0 2px var(--primary)' : isSelected ? '0 0 0 1px var(--primary)' : undefined,
                        transition: 'all 0.15s ease',
                      }}
                      onClick={() => {
                        onSelect(c)
                        onClose()
                      }}
                    >
                      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            background: isSelected ? 'var(--primary)' : 'var(--surface-2)',
                            color: isSelected ? '#fff' : 'var(--text-muted)',
                            display: 'grid',
                            placeItems: 'center',
                            fontWeight: 700,
                            fontSize: 14,
                          }}
                        >
                          {c.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="cell-main" style={{ fontWeight: 600 }}>
                            {c.name}
                            {isSelected && (
                              <span className="badge badge-primary" style={{ marginLeft: 8, fontSize: 11 }}>
                                Sedang Dipilih
                              </span>
                            )}
                          </div>
                          <div className="cell-sub">
                            {c.phone || 'Tanpa telepon'}
                            {c.address ? ` · ${c.address}` : ''}
                          </div>
                        </div>
                      </div>

                      <span className="spacer" />

                      <div className="text-right">
                        {c.balance > 0 ? (
                          <span className="badge badge-warning num">
                            Bon: {formatRupiah(c.balance)}
                          </span>
                        ) : (
                          <span className="badge badge-success">Tidak ada bon</span>
                        )}
                        {c.debtLimit ? (
                          <div className="cell-sub num" style={{ marginTop: 2 }}>
                            Limit: {formatRupiah(c.debtLimit)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </>
        ) : (
          /* Form Tambah Pelanggan Baru */
          <div className="stack" style={{ gap: 14 }}>
            {formError && (
              <div className="notice notice-error">
                <Icon name="alert" size={18} />
                <div>{formError}</div>
              </div>
            )}

            <div className="field">
              <label className="field-label">
                Nama Lengkap Pelanggan <span style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <input
                className="input"
                placeholder="mis. Pak Joko, Bu Sri, Warung Bu Ratna"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
                id="input-tambah-nama-pelanggan"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreate()
                }}
              />
            </div>

            <div className="row" style={{ gap: 12 }}>
              <div className="field flex-1">
                <label className="field-label">Nomor WhatsApp / HP</label>
                <input
                  className="input"
                  placeholder="mis. 081234567890"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  id="input-tambah-telepon-pelanggan"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreate()
                  }}
                />
                <span className="field-hint">Untuk kirim nota &amp; pengingat bon via WhatsApp.</span>
              </div>

              <div className="field flex-1">
                <label className="field-label">Batas Limit Bon (Opsional)</label>
                <InputRupiah value={newDebtLimit} onChange={setNewDebtLimit} id="input-tambah-limit-pelanggan" />
                <span className="field-hint">Kosongkan/0 jika tanpa batas limit bon.</span>
              </div>
            </div>

            <div className="field">
              <label className="field-label">Alamat / RT / Lokasi Rumah (Opsional)</label>
              <input
                className="input"
                placeholder="mis. RT 03 / RW 02 samping musholla"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                id="input-tambah-alamat-pelanggan"
              />
            </div>

            <div className="field">
              <label className="field-label">Catatan Tambahan (Opsional)</label>
              <input
                className="input"
                placeholder="mis. Langganan warung makan, bayar tiap awal bulan"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                id="input-tambah-catatan-pelanggan"
              />
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
