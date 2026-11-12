import { useCallback, useEffect, useMemo, useState } from 'react'
import { db } from '../../db/db'
import type { Category } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { formatRupiah } from '../../domain/money'
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner'
import {
  emptyProductForm,
  emptyUnit,
  validateProductForm,
  type ProductForm,
  type UnitForm,
} from '../../domain/productForm'
import {
  addCategory,
  generateInternalBarcode,
  loadProductForm,
  ProductError,
  saveProduct,
} from '../../services/products'
import { BarcodeChips } from './BarcodeChips'

interface Props {
  open: boolean
  /** undefined = produk baru */
  productId?: number
  categories: Category[]
  onClose: () => void
}

function NumberInput({
  value,
  onChange,
  step = 1,
  disabled,
  id,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  disabled?: boolean
  id?: string
}) {
  return (
    <input
      id={id}
      className="input num"
      type="number"
      min={0}
      step={step}
      disabled={disabled}
      value={Number.isNaN(value) ? '' : value}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      onFocus={(e) => e.target.select()}
    />
  )
}

export function ProductFormModal(props: Props) {
  if (!props.open) return null
  // key memaksa state form dibuat ulang setiap membuka produk berbeda
  return <ProductFormInner key={props.productId ?? 'new'} {...props} />
}

function ProductFormInner({ productId, categories, onClose }: Props) {
  const toast = useToast()
  const [form, setForm] = useState<ProductForm>(emptyProductForm)
  const [loading, setLoading] = useState(productId !== undefined)
  const [saving, setSaving] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState('')
  const [newCategory, setNewCategory] = useState('')

  useEffect(() => {
    if (productId === undefined) return
    let cancelled = false
    loadProductForm(db, productId)
      .then((f) => {
        if (!cancelled && f) setForm(f)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  const { errors, warnings } = useMemo(() => validateProductForm(form), [form])
  const baseName =
    form.units.find((u) => u.isBase && u.conversion === 1)?.name ||
    form.units.find((u) => u.conversion === 1)?.name ||
    form.units.find((u) => u.isBase)?.name ||
    form.units[0]?.name ||
    'satuan dasar'
  const isEdit = productId !== undefined

  const patch = (p: Partial<ProductForm>) => setForm((f) => ({ ...f, ...p }))

  const patchUnit = (index: number, p: Partial<UnitForm>) =>
    setForm((f) => {
      let nextUnits = f.units.map((u, i) => (i === index ? { ...u, ...p } : u))
      if ('conversion' in p) {
        const val = p.conversion ?? 1
        // Jika unit ini tadinya isBase dan diubah jadi != 1:
        if (nextUnits[index].isBase && val !== 1) {
          // Cari apakah ada unit lain yang conversion-nya 1 untuk otomatis dijadikan isBase
          const otherBaseIdx = nextUnits.findIndex((u, i) => i !== index && u.conversion === 1)
          if (otherBaseIdx >= 0) {
            nextUnits = nextUnits.map((u, i) => ({
              ...u,
              isBase: i === otherBaseIdx,
            }))
          } else {
            nextUnits[index].isBase = false
          }
        } else if (val === 1 && !nextUnits.some((u, i) => i !== index && u.isBase)) {
          // Jika nilai conversion jadi 1 dan belum ada isBase lain:
          nextUnits = nextUnits.map((u, i) => ({
            ...u,
            isBase: i === index,
          }))
        }
      }
      return { ...f, units: nextUnits }
    })

  const setAsBase = (index: number) => {
    setForm((f) => ({
      ...f,
      units: f.units.map((u, i) => ({
        ...u,
        isBase: i === index,
        conversion: i === index ? 1 : u.conversion === 1 ? 2 : u.conversion,
      })),
    }))
  }

  const addUnit = () =>
    setForm((f) => {
      const hasBase = f.units.some((u) => u.isBase && u.conversion === 1)
      const isNewBase = !hasBase
      return {
        ...f,
        units: [
          ...f.units.map((u) => (isNewBase ? { ...u, isBase: false } : u)),
          { ...emptyUnit(isNewBase), name: isNewBase ? 'pcs' : '', conversion: isNewBase ? 1 : 10 },
        ],
      }
    })

  const removeUnit = (index: number) =>
    setForm((f) => {
      const next = f.units.filter((_, i) => i !== index)
      if (next.length === 0) return f
      if (f.units[index]?.isBase) {
        const oneIdx = next.findIndex((u) => u.conversion === 1)
        const targetIdx = oneIdx >= 0 ? oneIdx : 0
        next[targetIdx] = { ...next[targetIdx], isBase: true, conversion: 1 }
      }
      return { ...f, units: next }
    })

  const addNewCategory = async () => {
    try {
      const id = await addCategory(db, newCategory)
      patch({ categoryId: id })
      setNewCategory('')
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Gagal menambah kategori', 'error')
    }
  }

  const generateBarcode = async (index: number) => {
    const code = await generateInternalBarcode(db)
    patchUnit(index, { barcodes: [...form.units[index].barcodes, code] })
  }

  // Tangkap scan barcode USB meskipun kursor sedang berada di kolom Nama Produk / luar kolom barcode
  const handleGlobalBarcodeScan = useCallback(
    (code: string) => {
      setForm((prev) => {
        const stripSuffix = (val?: string) =>
          val && val.toUpperCase().endsWith(code) ? val.slice(0, val.length - code.length) : val

        const baseIdx = Math.max(
          0,
          prev.units.findIndex((u) => u.isBase),
        )
        const nextUnits = prev.units.map((u, idx) => {
          if (idx !== baseIdx) return u
          if (u.barcodes.includes(code)) return u
          return { ...u, barcodes: [...u.barcodes, code] }
        })

        return {
          ...prev,
          name: stripSuffix(prev.name) ?? '',
          variantName: stripSuffix(prev.variantName),
          note: stripSuffix(prev.note) ?? '',
          units: nextUnits,
        }
      })
      toast.show(`Barcode "${code}" ditambahkan ke satuan dasar`)
    },
    [toast],
  )

  useBarcodeScanner({
    onScan: handleGlobalBarcodeScan,
    disabled: loading || saving,
  })

  const submit = async () => {
    setSubmitted(true)
    setServerError('')

    let preparedForm = { ...form }
    const hasValidBase = preparedForm.units.some((u) => u.isBase && u.conversion === 1)
    if (!hasValidBase) {
      const oneIdx = preparedForm.units.findIndex((u) => u.conversion === 1)
      if (oneIdx >= 0) {
        preparedForm = {
          ...preparedForm,
          units: preparedForm.units.map((u, i) => ({
            ...u,
            isBase: i === oneIdx,
          })),
        }
      }
    }

    const val = validateProductForm(preparedForm)
    if (val.errors.length > 0) return
    setSaving(true)
    try {
      await saveProduct(db, preparedForm)
      toast.show(isEdit ? 'Produk diperbarui' : 'Produk ditambahkan')
      onClose()
    } catch (e) {
      setServerError(e instanceof ProductError ? e.message : 'Gagal menyimpan produk.')
    } finally {
      setSaving(false)
    }
  }

  const stepQty = form.allowDecimal ? 0.001 : 1

  return (
    <Modal
      open
      large
      onClose={onClose}
      title={isEdit ? 'Ubah Produk' : 'Tambah Produk'}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={saving || loading} id="btn-simpan-produk">
            {saving ? 'Menyimpan…' : 'Simpan Produk'}
          </button>
        </>
      }
    >
      {loading ? (
        <p className="muted">Memuat…</p>
      ) : (
        <div className="stack">
          {submitted && (errors.length > 0 || serverError) && (
            <div className="notice notice-error" role="alert">
              <Icon name="alert" size={18} />
              <ul>
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
                {serverError && <li>{serverError}</li>}
              </ul>
            </div>
          )}

          {form.groupId ? (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                fontSize: '0.85rem',
                color: '#1e40af',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Icon name="tag" size={16} />
              <span>
                Produk ini merupakan <strong>varian produk</strong> dari suatu grup varian rasa/tipe.
              </span>
            </div>
          ) : (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                fontSize: '0.85rem',
                color: '#166534',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Icon name="box" size={16} />
              <span>
                <strong>Tipe Produk Biasa:</strong> Untuk produk yang memiliki banyak rasa/varian (mis. NutriSari, Pop Ice), gunakan menu <strong>+ Grup Varian</strong>.
              </span>
            </div>
          )}

          <div className="form-grid">
            <div className={form.groupId ? 'field col-5' : 'field col-8'}>
              <label className="field-label" htmlFor="p-name">
                Nama produk
              </label>
              <input
                id="p-name"
                className="input"
                value={form.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="mis. Indomie Goreng"
                autoFocus
              />
            </div>

            {form.groupId && (
              <div className="field col-3">
                <label className="field-label" htmlFor="p-variant">
                  Nama Varian / Rasa
                </label>
                <input
                  id="p-variant"
                  className="input"
                  value={form.variantName ?? ''}
                  onChange={(e) => patch({ variantName: e.target.value })}
                  placeholder="mis. Jeruk Manis"
                />
              </div>
            )}

            <div className="field col-4">
              <label className="field-label" htmlFor="p-cat">
                Kategori
              </label>
              <select
                id="p-cat"
                className="select"
                value={form.categoryId ?? ''}
                onChange={(e) => patch({ categoryId: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">Tanpa kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field col-8">
              <label className="field-label" htmlFor="p-newcat">
                Kategori baru
              </label>
              <div className="row">
                <input
                  id="p-newcat"
                  className="input"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void addNewCategory()
                    }
                  }}
                  placeholder="Ketik nama lalu tekan Tambah"
                />
                <button type="button" className="btn" onClick={addNewCategory} disabled={!newCategory.trim()}>
                  Tambah
                </button>
              </div>
            </div>

            <div className="field col-4">
              <span className="field-label">Jenis barang</span>
              <label className="check" style={{ height: 40 }}>
                <input
                  type="checkbox"
                  checked={form.allowDecimal}
                  onChange={(e) => patch({ allowDecimal: e.target.checked })}
                />
                Curah (boleh pecahan, mis. ½ kg)
              </label>
            </div>

            <div className="field col-4">
              <label className="field-label" htmlFor="p-cost">
                Harga modal beli (HPP) per {baseName}
              </label>
              <InputRupiah id="p-cost" value={Math.round(form.costPrice)} onChange={(v) => patch({ costPrice: v })} />
              <span className="field-hint">Modal kulakan dari supplier (bukan harga jual).</span>
            </div>

            <div className="field col-4">
              <label className="field-label" htmlFor="p-stock">
                {isEdit ? `Stok saat ini (${baseName})` : `Stok awal (${baseName})`}
              </label>
              <NumberInput id="p-stock" value={form.stock} step={stepQty} onChange={(v) => patch({ stock: v })} />
              {isEdit && <span className="field-hint">Perubahan dicatat sebagai koreksi stok.</span>}
            </div>

            <div className="field col-4">
              <label className="field-label" htmlFor="p-min">
                Stok minimum ({baseName})
              </label>
              <NumberInput id="p-min" value={form.minStock} step={stepQty} onChange={(v) => patch({ minStock: v })} />
              <span className="field-hint">Peringatan muncul bila stok ≤ angka ini.</span>
            </div>
          </div>

          <div className="section-title">
            <span>Satuan &amp; Harga Jual Bertingkat</span>
            <button type="button" className="btn btn-sm" onClick={addUnit}>
              <Icon name="plus" size={14} /> Tambah satuan
            </button>
          </div>

          {!form.units.some((u) => u.conversion === 1) && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                background: '#fffbeb',
                border: '1px solid #fde68a',
                fontSize: '0.85rem',
                color: '#92400e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Icon name="alert" size={18} />
                <span>
                  Satuan terkecil/eceran (Isi = 1) belum ada. Tambahkan satuan eceran (mis. pcs) atau tentukan satuan dasar.
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setForm((f) => {
                    const firstConv = f.units[0]?.conversion || 1
                    const firstPrice = f.units[0]?.priceRetail || 0
                    const estPrice = firstConv > 1 && firstPrice > 0 ? Math.round(firstPrice / firstConv) : 0
                    return {
                      ...f,
                      units: [
                        ...f.units.map((u) => ({ ...u, isBase: false })),
                        {
                          ...emptyUnit(true),
                          name: 'pcs',
                          conversion: 1,
                          priceRetail: estPrice,
                        },
                      ],
                    }
                  })
                }}
              >
                + Tambah Satuan Eceran (pcs, isi 1)
              </button>
            </div>
          )}

          {form.units.map((u, i) => {
            const modal = form.costPrice * u.conversion
            const profit = u.priceRetail - modal
            return (
              <div key={u.id ?? `new-${i}`} className={`unit-card${u.isBase ? ' base' : ''}`}>
                <div className="unit-head">
                  <div className="field">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <label className="field-label" htmlFor={`u-name-${i}`} style={{ marginBottom: 0 }}>
                        Nama satuan
                      </label>
                      {u.isBase ? (
                        <span className="badge badge-primary" title="Satuan acuan dasar (isi 1)">
                          Satuan Dasar
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{
                            padding: '2px 8px',
                            fontSize: '0.75rem',
                            height: 'auto',
                            minHeight: 'unset',
                            color: 'var(--primary, #0d9488)',
                          }}
                          onClick={() => setAsBase(i)}
                          title="Jadikan satuan ini sebagai acuan dasar (isi 1)"
                        >
                          Jadikan Satuan Dasar
                        </button>
                      )}
                    </div>
                    <input
                      id={`u-name-${i}`}
                      className="input"
                      value={u.name}
                      onChange={(e) => patchUnit(i, { name: e.target.value })}
                      placeholder="pcs / renteng / dus"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`u-conv-${i}`}>
                      Isi (dalam {baseName})
                    </label>
                    <NumberInput
                      id={`u-conv-${i}`}
                      value={u.conversion}
                      step={form.allowDecimal ? 0.001 : 1}
                      onChange={(v) => patchUnit(i, { conversion: v })}
                    />
                  </div>
                  {form.units.length > 1 ? (
                    <button type="button" className="btn btn-ghost" aria-label="Hapus satuan" onClick={() => removeUnit(i)}>
                      <Icon name="trash" size={18} />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>

                <div className="unit-prices">
                  <div className="field">
                    <label className="field-label">Harga jual eceran (wajib)</label>
                    <InputRupiah value={u.priceRetail} onChange={(v) => patchUnit(i, { priceRetail: v })} />
                    <span className="field-hint">Harga ke pembeli di kasir</span>
                  </div>
                  <div className="field">
                    <label className="field-label">Semi grosir (opsional)</label>
                    <InputRupiah value={u.priceSemi} onChange={(v) => patchUnit(i, { priceSemi: v })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Grosir (opsional)</label>
                    <InputRupiah value={u.priceWholesale} onChange={(v) => patchUnit(i, { priceWholesale: v })} />
                  </div>
                </div>

                {form.costPrice > 0 && u.priceRetail > 0 && (
                  <div className="unit-meta">
                    Modal <strong>{formatRupiah(modal)}</strong> · untung harga eceran{' '}
                    <strong style={{ color: profit < 0 ? 'var(--danger)' : 'var(--success)' }}>
                      {formatRupiah(profit)}
                    </strong>{' '}
                    ({modal > 0 ? Math.round((profit / modal) * 100) : 0}%) · harga kosong otomatis memakai tingkat di atasnya
                  </div>
                )}

                <div className="field">
                  <label className="field-label">Barcode</label>
                  <BarcodeChips codes={u.barcodes} onChange={(codes) => patchUnit(i, { barcodes: codes })} />
                  <div>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => generateBarcode(i)}>
                      <Icon name="barcode" size={14} /> Buat barcode internal
                    </button>
                  </div>
                </div>
              </div>
            )
          })}

          <div className="form-grid">
            <div className="field col-12">
              <label className="field-label" htmlFor="p-note">
                Catatan (opsional)
              </label>
              <input id="p-note" className="input" value={form.note} onChange={(e) => patch({ note: e.target.value })} />
            </div>

            {isEdit && (
              <div className="field col-12">
                <label className="check">
                  <input type="checkbox" checked={form.active} onChange={(e) => patch({ active: e.target.checked })} />
                  Produk aktif (tampil di kasir)
                </label>
              </div>
            )}
          </div>

          {warnings.length > 0 && (
            <div className="notice notice-warning">
              <Icon name="alert" size={18} />
              <ul>
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
