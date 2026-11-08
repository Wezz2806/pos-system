import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Product } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { saveStockOpname, StockError } from '../../services/stockOpname'

interface Props {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
}

interface OpnameRow {
  product: Product
  actualQty: number
}

export function StockOpnameModal(props: Props) {
  if (!props.open) return null
  return <StockOpnameInner {...props} />
}

function StockOpnameInner({ onClose, onSuccess }: Props) {
  const toast = useToast()
  const allProducts = useLiveQuery(() => db.products.filter((p) => Boolean(p.active)).toArray()) ?? []

  const [search, setSearch] = useState('')
  const [rows, setRows] = useState<OpnameRow[]>([])
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleAddProduct = (prod: Product) => {
    if (rows.some((r) => r.product.id === prod.id)) return
    setRows((prev) => [...prev, { product: prod, actualQty: prod.stock }])
    setSearch('')
  }

  const handleAddAllProducts = () => {
    setRows(allProducts.map((p) => ({ product: p, actualQty: p.stock })))
  }

  const handleUpdateQty = (index: number, qty: number) => {
    setRows((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], actualQty: qty }
      return next
    })
  }

  const handleRemoveRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index))
  }

  const searchResults = search.trim()
    ? allProducts
        .filter(
          (p) =>
            p.name.toLowerCase().includes(search.toLowerCase()) &&
            !rows.some((r) => r.product.id === p.id),
        )
        .slice(0, 6)
    : []

  const changedCount = rows.filter((r) => r.actualQty !== r.product.stock).length

  const handleSubmit = async () => {
    setError('')
    if (rows.length === 0) {
      setError('Pilih minimal 1 produk untuk dihitung stok fisiknya.')
      return
    }

    setIsSubmitting(true)
    try {
      await saveStockOpname(db, {
        note: note.trim() || undefined,
        items: rows.map((r) => ({
          productId: r.product.id!,
          actualQty: r.actualQty,
        })),
      })

      toast.show(`Stok opname berhasil disimpan (${rows.length} produk dihitung, ${changedCount} selisih disesuaikan)`)
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof StockError ? e.message : 'Gagal menyimpan stok opname.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title="Sesi Stok Opname (Pencocokan Stok Fisik)"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={isSubmitting || rows.length === 0}
            id="btn-simpan-opname"
          >
            {isSubmitting ? 'Menyimpan...' : `Simpan Penyesuaian (${rows.length} Produk)`}
          </button>
        </>
      }
    >
      <div className="stack">
        {error && (
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>{error}</div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            Hitung stok fisik di rak/gudang dan masukkan angka riil di bawah.
          </div>
          {rows.length === 0 && allProducts.length > 0 && (
            <button type="button" className="btn btn-sm btn-outline" onClick={handleAddAllProducts}>
              <Icon name="plus" size={14} /> Muat Semua Produk ({allProducts.length})
            </button>
          )}
        </div>

        {/* Input Pencarian */}
        <div className="field" style={{ position: 'relative' }}>
          <label className="field-label">Cari Produk untuk Dihitung</label>
          <div className="search">
            <Icon name="search" size={18} />
            <input
              className="input"
              placeholder="Ketik nama produk untuk dimasukkan ke daftar opname..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus={rows.length === 0}
            />
          </div>

          {searchResults.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 20,
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                boxShadow: 'var(--shadow)',
                marginTop: '4px',
                maxHeight: '180px',
                overflowY: 'auto',
              }}
            >
              {searchResults.map((prod) => (
                <div
                  key={prod.id}
                  style={{
                    padding: '8px 12px',
                    borderBottom: '1px solid var(--border)',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                  onClick={() => handleAddProduct(prod)}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '13px' }}>{prod.name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Stok sistem saat ini: {prod.stock} {prod.baseUnit}
                    </div>
                  </div>
                  <button type="button" className="btn btn-sm btn-subtle">
                    <Icon name="plus" size={14} /> Tambah
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabel Opname */}
        <div>
          <label className="field-label">
            Daftar Produk yang Dihitung ({rows.length} produk, {changedCount} selisih)
          </label>
          {rows.length === 0 ? (
            <div
              style={{
                padding: '24px',
                border: '1px dashed var(--border)',
                borderRadius: 'var(--radius)',
                textAlign: 'center',
                color: 'var(--text-muted)',
              }}
            >
              Belum ada produk yang dipilih. Cari produk di atas atau klik "Muat Semua Produk".
            </div>
          ) : (
            <div className="table-wrap" style={{ maxHeight: '280px', overflowY: 'auto' }}>
              <table className="table" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Nama Produk</th>
                    <th style={{ width: '100px', textAlign: 'right' }}>Stok Sistem</th>
                    <th style={{ width: '120px', textAlign: 'right' }}>Stok Fisik Aktual</th>
                    <th style={{ width: '100px', textAlign: 'right' }}>Selisih</th>
                    <th style={{ width: '40px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, index) => {
                    const diff = Math.round((r.actualQty - r.product.stock) * 1000) / 1000
                    const sign = diff > 0 ? '+' : ''
                    return (
                      <tr key={r.product.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.product.name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            Satuan: {r.product.baseUnit}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }} className="num">
                          {r.product.stock} {r.product.baseUnit}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            min="0"
                            step={r.product.allowDecimal ? '0.1' : '1'}
                            className="input"
                            style={{
                              padding: '4px 8px',
                              textAlign: 'right',
                              fontSize: '13px',
                              fontWeight: 700,
                            }}
                            value={r.actualQty}
                            onChange={(e) => handleUpdateQty(index, Math.max(0, Number(e.target.value)))}
                          />
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            color:
                              diff === 0
                                ? 'var(--text-muted)'
                                : diff < 0
                                  ? 'var(--danger)'
                                  : 'var(--success)',
                          }}
                          className="num"
                        >
                          {sign}
                          {diff} {r.product.baseUnit}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-subtle"
                            style={{ color: 'var(--danger)', padding: '2px 4px' }}
                            onClick={() => handleRemoveRow(index)}
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="field">
          <label className="field-label">Catatan Opname</label>
          <input
            className="input"
            placeholder="mis. Opname bulanan rak sembako, Pemeriksaan akhir shift"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
