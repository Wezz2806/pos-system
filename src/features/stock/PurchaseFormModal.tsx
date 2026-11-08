import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Product, ProductUnit } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { useToast } from '../../components/toastContext'
import { savePurchase, type PurchaseItemDraft, PurchaseError } from '../../services/purchases'

interface Props {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
}

interface FormLine {
  key: string
  product: Product
  units: ProductUnit[]
  selectedUnit: ProductUnit
  qty: number
  unitCost: number
}

export function PurchaseFormModal(props: Props) {
  if (!props.open) return null
  return <PurchaseFormInner {...props} />
}

let lineKeyCounter = 1

function PurchaseFormInner({ onClose, onSuccess }: Props) {
  const toast = useToast()
  const suppliers = useLiveQuery(() => db.suppliers.filter((s) => Boolean(s.active)).toArray()) ?? []
  const allProducts = useLiveQuery(() => db.products.filter((p) => Boolean(p.active)).toArray()) ?? []
  const allUnits = useLiveQuery(() => db.productUnits.toArray()) ?? []

  const [refNo, setRefNo] = useState('')
  const [supplierId, setSupplierId] = useState<number | undefined>(undefined)
  const [productSearch, setProductSearch] = useState('')
  const [lines, setLines] = useState<FormLine[]>([])
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('cash')
  const [paidAmount, setPaidAmount] = useState<number | undefined>(undefined)
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Hitung total belanja
  const total = lines.reduce((sum, l) => sum + Math.round(l.qty * l.unitCost), 0)
  const actualPaid = paidAmount !== undefined ? paidAmount : total
  const debt = Math.max(0, total - actualPaid)

  // Autocomplete produk
  const searchResults = productSearch.trim()
    ? allProducts
        .filter((p) => p.name.toLowerCase().includes(productSearch.toLowerCase()))
        .slice(0, 6)
    : []

  const handleAddProduct = (prod: Product) => {
    const prodUnits = allUnits.filter((u) => u.productId === prod.id)
    const baseUnit = prodUnits.find((u) => u.isBase) || prodUnits[0]

    // Default harga beli perkiraan dari HPP saat ini
    const defaultCost = baseUnit ? Math.round(prod.costPrice * baseUnit.conversion) : Math.round(prod.costPrice)

    const newLine: FormLine = {
      key: `${prod.id}-${lineKeyCounter++}`,
      product: prod,
      units: prodUnits,
      selectedUnit: baseUnit,
      qty: 1,
      unitCost: defaultCost,
    }

    setLines((prev) => [...prev, newLine])
    setProductSearch('')
  }

  const handleUpdateLine = (index: number, patch: Partial<FormLine>) => {
    setLines((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], ...patch }
      return next
    })
  }

  const handleRemoveLine = (index: number) => {
    setLines((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSubmit = async () => {
    setError('')
    if (lines.length === 0) {
      setError('Tambahkan minimal 1 barang untuk dicatat sebagai barang masuk.')
      return
    }

    if (debt > 0 && !supplierId) {
      setError('Supplier wajib dipilih jika pembelian memiliki sisa tempo / hutang.')
      return
    }

    const items: PurchaseItemDraft[] = lines.map((l) => ({
      productId: l.product.id!,
      productUnitId: l.selectedUnit.id!,
      productName: l.product.name,
      unitName: l.selectedUnit.name,
      conversion: l.selectedUnit.conversion,
      qty: l.qty,
      unitCost: l.unitCost,
    }))

    setIsSubmitting(true)
    try {
      const purchase = await savePurchase(db, {
        refNo: refNo.trim() || undefined,
        supplierId,
        items,
        paidAmount: actualPaid,
        paymentMethod,
        note: note.trim() || undefined,
      })

      toast.show(`Penerimaan barang ${purchase.refNo} berhasil disimpan`)
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof PurchaseError ? e.message : 'Gagal menyimpan penerimaan barang.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title="Catat Barang Masuk / Pembelian"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={isSubmitting || lines.length === 0}
            id="btn-simpan-pembelian"
          >
            {isSubmitting ? 'Menyimpan...' : `Simpan Barang Masuk (${formatRupiah(total)})`}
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

        {/* Info Faktur & Supplier */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="field">
            <label className="field-label">Supplier / Distributor</label>
            <select
              className="input"
              value={supplierId ?? ''}
              onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : undefined)}
            >
              <option value="">-- Pembelian Tunai Bebas (Tanpa Supplier) --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.balance > 0 ? `(Hutang: ${formatRupiah(s.balance)})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label">No. Nota / Faktur Supplier (Opsional)</label>
            <input
              className="input"
              placeholder="Otomatis digenerate jika kosong"
              value={refNo}
              onChange={(e) => setRefNo(e.target.value)}
            />
          </div>
        </div>

        {/* Cari & Tambah Barang */}
        <div className="field" style={{ position: 'relative' }}>
          <label className="field-label">Cari &amp; Tambah Produk</label>
          <div className="search">
            <Icon name="search" size={18} />
            <input
              className="input"
              placeholder="Ketik nama produk untuk dimasukkan ke daftar pembelian..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              autoFocus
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
                maxHeight: '220px',
                overflowY: 'auto',
              }}
            >
              {searchResults.map((prod) => (
                <div
                  key={prod.id}
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--border)',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                  onClick={() => handleAddProduct(prod)}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '14px' }}>{prod.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Stok saat ini: {prod.stock} {prod.baseUnit} | HPP: {formatRupiah(Math.round(prod.costPrice))}
                    </div>
                  </div>
                  <button type="button" className="btn btn-sm btn-subtle">
                    <Icon name="plus" size={14} /> Pilih
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabel Daftar Barang Masuk */}
        <div>
          <label className="field-label">Daftar Barang Masuk ({lines.length} item)</label>
          {lines.length === 0 ? (
            <div
              style={{
                padding: '24px',
                border: '1px dashed var(--border)',
                borderRadius: 'var(--radius)',
                textAlign: 'center',
                color: 'var(--text-muted)',
              }}
            >
              Cari produk di atas untuk menambahkan barang masuk
            </div>
          ) : (
            <div className="table-wrap" style={{ maxHeight: '240px', overflowY: 'auto' }}>
              <table className="table" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th style={{ width: '120px' }}>Satuan</th>
                    <th style={{ width: '90px' }}>Qty</th>
                    <th style={{ width: '130px', textAlign: 'right' }}>Harga Beli</th>
                    <th style={{ width: '120px', textAlign: 'right' }}>Subtotal</th>
                    <th style={{ width: '40px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, index) => {
                    const subtotal = Math.round(l.qty * l.unitCost)
                    return (
                      <tr key={l.key}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{l.product.name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {l.selectedUnit.conversion > 1
                              ? `Konversi: 1 ${l.selectedUnit.name} = ${l.selectedUnit.conversion} ${l.product.baseUnit}`
                              : `Satuan dasar (${l.product.baseUnit})`}
                          </div>
                        </td>
                        <td>
                          <select
                            className="input"
                            style={{ padding: '4px 6px', fontSize: '12px' }}
                            value={l.selectedUnit.id}
                            onChange={(e) => {
                              const u = l.units.find((unit) => unit.id === Number(e.target.value))
                              if (u) {
                                const newCost = Math.round(l.product.costPrice * u.conversion)
                                handleUpdateLine(index, { selectedUnit: u, unitCost: newCost })
                              }
                            }}
                          >
                            {l.units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0.1"
                            step={l.product.allowDecimal ? '0.1' : '1'}
                            className="input"
                            style={{ padding: '4px 6px', fontSize: '12px' }}
                            value={l.qty}
                            onChange={(e) =>
                              handleUpdateLine(index, { qty: Math.max(0, Number(e.target.value)) })
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <InputRupiah
                            value={l.unitCost}
                            onChange={(val) => handleUpdateLine(index, { unitCost: val })}
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }} className="num">
                          {formatRupiah(subtotal)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-subtle"
                            style={{ color: 'var(--danger)', padding: '2px 4px' }}
                            onClick={() => handleRemoveLine(index)}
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

        {/* Ringkasan & Pembayaran */}
        <div className="card" style={{ background: 'var(--bg-card-subtle)', padding: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div>
              <div className="field">
                <label className="field-label">Metode Pembayaran</label>
                <div className="btn-group" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${paymentMethod === 'cash' ? 'btn-primary' : 'btn-outline'}`}
                    style={{ flex: 1 }}
                    onClick={() => setPaymentMethod('cash')}
                  >
                    <Icon name="cash" size={14} /> Tunai (Kas Keluar)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${paymentMethod === 'transfer' ? 'btn-primary' : 'btn-outline'}`}
                    style={{ flex: 1 }}
                    onClick={() => setPaymentMethod('transfer')}
                  >
                    <Icon name="card" size={14} /> Transfer Bank
                  </button>
                </div>
              </div>

              <div className="field" style={{ marginTop: '8px' }}>
                <label className="field-label">Catatan Pembelian</label>
                <input
                  className="input"
                  placeholder="mis. Ekspedisi Indah Cargo, Jatuh tempo 30 hari"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Total Belanja:</span>
                <span style={{ fontSize: '18px', fontWeight: 700 }} className="num">
                  {formatRupiah(total)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Bayar Sekarang:</span>
                <div style={{ width: '150px' }}>
                  <InputRupiah
                    value={actualPaid}
                    onChange={(val) => setPaidAmount(Math.min(val, total))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Sisa Tempo / Hutang:</span>
                <span
                  style={{
                    fontSize: '15px',
                    fontWeight: 700,
                    color: debt > 0 ? 'var(--danger)' : 'var(--success)',
                  }}
                  className="num"
                >
                  {debt > 0 ? formatRupiah(debt) : 'LUNAS'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
