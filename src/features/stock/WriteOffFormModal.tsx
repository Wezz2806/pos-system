import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Product, WriteOffReason } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { formatRupiah } from '../../domain/money'
import { createWriteOff, WriteOffError, WRITE_OFF_REASON_LABELS } from '../../services/writeOffs'

interface Props {
  open: boolean
  initialProduct?: Product
  onClose: () => void
}

interface Line {
  productId: number
  qty: number
}

function todayDateInput(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function WriteOffFormModal({ open, initialProduct, onClose }: Props) {
  if (!open) return null
  return (
    <WriteOffFormInner
      key={initialProduct?.id ?? 'new'}
      initialProduct={initialProduct}
      onClose={onClose}
    />
  )
}

function WriteOffFormInner({
  initialProduct,
  onClose,
}: {
  initialProduct?: Product
  onClose: () => void
}) {
  const toast = useToast()
  const rawProducts = useLiveQuery(() => db.products.filter((p) => Boolean(p.active)).toArray())
  const rawBarcodes = useLiveQuery(() => db.barcodes.toArray())
  const products = useMemo(() => rawProducts ?? [], [rawProducts])
  const barcodes = useMemo(() => rawBarcodes ?? [], [rawBarcodes])

  const [reason, setReason] = useState<WriteOffReason>('expired')
  const [dateInput, setDateInput] = useState<string>(() => todayDateInput())
  const [note, setNote] = useState('')
  const [query, setQuery] = useState('')
  const [lines, setLines] = useState<Line[]>(() =>
    initialProduct?.id && initialProduct.stock > 0
      ? [{ productId: initialProduct.id, qty: 1 }]
      : [],
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const byId = useMemo(() => new Map(products.map((p) => [p.id!, p])), [products])
  const barcodesByProduct = useMemo(() => {
    const map = new Map<number, string[]>()
    for (const b of barcodes) {
      const list = map.get(b.productId) ?? []
      list.push(b.code.toLowerCase())
      map.set(b.productId, list)
    }
    return map
  }, [barcodes])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const chosen = new Set(lines.map((l) => l.productId))
    return products
      .filter((p) => {
        if (p.stock <= 0 || chosen.has(p.id!)) return false
        if (p.name.toLowerCase().includes(q)) return true
        const codes = barcodesByProduct.get(p.id!)
        return Boolean(codes?.some((c) => c.includes(q)))
      })
      .slice(0, 6)
  }, [products, barcodesByProduct, query, lines])

  const totalLoss = lines.reduce((sum, l) => {
    const p = byId.get(l.productId)
    return sum + (p ? Math.round(l.qty * p.costPrice) : 0)
  }, 0)

  const addProduct = (productId: number) => {
    setLines((prev) => [...prev, { productId, qty: 1 }])
    setQuery('')
  }

  const setQty = (productId: number, qty: number) =>
    setLines((prev) => prev.map((l) => (l.productId === productId ? { ...l, qty } : l)))

  const removeLine = (productId: number) =>
    setLines((prev) => prev.filter((l) => l.productId !== productId))

  const handleSubmit = async () => {
    setError('')
    setIsSubmitting(true)
    try {
      let isoDate: string | undefined
      if (dateInput && dateInput !== todayDateInput()) {
        const [y, m, d] = dateInput.split('-').map(Number)
        const now = new Date()
        isoDate = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds()).toISOString()
      }
      const wo = await createWriteOff(db, {
        reason,
        date: isoDate,
        note,
        items: lines.map((l) => ({ productId: l.productId, qtyBase: l.qty })),
      })
      toast.show(`Retur ${wo.docNo} dicatat. Kerugian ${formatRupiah(wo.totalLoss)}`, 'success')
      onClose()
    } catch (e) {
      setError(e instanceof WriteOffError ? e.message : 'Gagal mencatat retur barang.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      large
      title="Keluarkan Barang (Retur Manual)"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleSubmit}
            disabled={isSubmitting || lines.length === 0}
            id="btn-simpan-retur"
          >
            {isSubmitting ? 'Menyimpan…' : 'Keluarkan Barang'}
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

        <div className="notice notice-warning">
          <Icon name="alert" size={18} />
          <div>
            Barang dikeluarkan dari toko: stok berkurang, <strong>tidak ada uang masuk</strong>. Nilai
            modal (HPP) dicatat sebagai kerugian dan mengurangi Laba Bersih.
          </div>
        </div>

        <div className="grid grid-2">
          <div className="field">
            <span className="field-label">Alasan</span>
            <div className="segmented" style={{ flexWrap: 'wrap' }}>
              {(Object.keys(WRITE_OFF_REASON_LABELS) as WriteOffReason[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={reason === r ? 'active' : ''}
                  onClick={() => setReason(r)}
                >
                  {WRITE_OFF_REASON_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="retur-tanggal">
              Tanggal Retur
            </label>
            <input
              id="retur-tanggal"
              type="date"
              className="input"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="retur-cari-produk">
            Tambah Barang
          </label>
          <div className="search" style={{ minWidth: 0 }}>
            <Icon name="search" size={18} />
            <input
              id="retur-cari-produk"
              className="input"
              placeholder="Cari nama produk atau barcode…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
              autoComplete="off"
            />
          </div>
          {matches.length > 0 && (
            <ul className="retur-suggest">
              {matches.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => addProduct(p.id!)}>
                    <span className="cell-main">{p.name}</span>
                    <span className="cell-sub">
                      Stok {p.stock} {p.baseUnit}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {query.trim() && matches.length === 0 && (
            <span className="field-hint">Tidak ada produk berstok yang cocok.</span>
          )}
        </div>

        {lines.length === 0 ? (
          <div className="empty" style={{ padding: '20px' }}>
            <p>Belum ada barang dipilih.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Barang</th>
                  <th scope="col" className="right">
                    Stok
                  </th>
                  <th scope="col" style={{ width: '120px' }}>
                    Jumlah
                  </th>
                  <th scope="col" className="right">
                    Kerugian
                  </th>
                  <th scope="col">
                    <span className="visually-hidden">Hapus</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const p = byId.get(l.productId)
                  if (!p) return null
                  const over = l.qty > p.stock
                  return (
                    <tr key={l.productId}>
                      <td className="cell-main">{p.name}</td>
                      <td className="right num">
                        {p.stock} {p.baseUnit}
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          max={p.stock}
                          step={p.allowDecimal ? '0.1' : '1'}
                          className="input num"
                          style={over ? { borderColor: 'var(--danger)' } : undefined}
                          aria-label={`Jumlah ${p.name}`}
                          value={l.qty}
                          onChange={(e) => setQty(l.productId, Number(e.target.value))}
                        />
                      </td>
                      <td className="right num" style={{ color: 'var(--danger)', fontWeight: 700 }}>
                        {formatRupiah(Math.round(l.qty * p.costPrice))}
                      </td>
                      <td className="right">
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost btn-icon"
                          aria-label={`Hapus ${p.name}`}
                          onClick={() => removeLine(l.productId)}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="retur-catatan">
            Catatan (opsional)
          </label>
          <input
            id="retur-catatan"
            className="input"
            placeholder="mis. Exp. Nov 2026, rak depan"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="summary-total" style={{ background: 'var(--danger-soft)', color: '#991b1b' }}>
          <span>Estimasi Kerugian (HPP)</span>
          <span className="num">{formatRupiah(totalLoss)}</span>
        </div>
      </div>
    </Modal>
  )
}
