import { useState } from 'react'
import { db } from '../../db/db'
import type { Category } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { normalizeBarcode } from '../../domain/barcode'
import { generateInternalBarcode, ProductError, saveProductGroupWithVariants } from '../../services/products'

interface Props {
  open: boolean
  categories: Category[]
  onClose: () => void
}

interface UnitDef {
  name: string
  conversion: number
  isBase: boolean
}

interface VariantRowState {
  variantName: string
  stock: number
  costPrice: number
  barcode: string
  prices: Record<string, number> // unitName -> retailPrice
}

export function ProductGroupFormModal({ open, categories, onClose }: Props) {
  const toast = useToast()
  const [groupName, setGroupName] = useState('')
  const [categoryId, setCategoryId] = useState<number | undefined>()
  const [allowDecimal, setAllowDecimal] = useState(false)
  const [baseUnit, setBaseUnit] = useState('pcs')
  const [extraUnits, setExtraUnits] = useState<{ name: string; conversion: number }[]>([])

  // State varian rasa
  const [variants, setVariants] = useState<VariantRowState[]>([
    { variantName: '', stock: 0, costPrice: 0, barcode: '', prices: { [baseUnit]: 0 } },
  ])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const allUnits: UnitDef[] = [
    { name: baseUnit || 'pcs', conversion: 1, isBase: true },
    ...extraUnits.map((u) => ({ name: u.name, conversion: u.conversion, isBase: false })),
  ]

  const handleAddUnit = () => {
    const nextName = extraUnits.length === 0 ? (allowDecimal ? 'karung' : 'renteng (10)') : 'dus'
    const nextConv = extraUnits.length === 0 ? (allowDecimal ? 25 : 10) : (allowDecimal ? 50 : 40)
    setExtraUnits([...extraUnits, { name: nextName, conversion: nextConv }])
  }

  const handleRemoveUnit = (index: number) => {
    const removedUnit = extraUnits[index]
    setExtraUnits(extraUnits.filter((_, i) => i !== index))
    // Hapus juga harga satuan yang dihapus dari varian
    setVariants((prev) =>
      prev.map((v) => {
        const nextPrices = { ...v.prices }
        delete nextPrices[removedUnit.name]
        return { ...v, prices: nextPrices }
      }),
    )
  }

  const handleAddVariantRow = () => {
    // Otomatis meniru/copy HPP dan harga dari baris terakhir agar cepat
    const last = variants[variants.length - 1]
    const copiedCost = last ? last.costPrice : 0
    const copiedPrices = last ? { ...last.prices } : { [baseUnit]: 0 }

    setVariants([
      ...variants,
      {
        variantName: '',
        stock: 0,
        costPrice: copiedCost,
        barcode: '',
        prices: copiedPrices,
      },
    ])
  }

  const handleRemoveVariantRow = (index: number) => {
    if (variants.length <= 1) {
      toast.show('Minimal harus ada 1 varian rasa', 'warning')
      return
    }
    setVariants(variants.filter((_, i) => i !== index))
  }

  const handleGenerateBarcode = async (index: number) => {
    try {
      const code = await generateInternalBarcode(db)
      setVariants((prev) =>
        prev.map((v, i) => (i === index ? { ...v, barcode: code } : v)),
      )
    } catch {
      toast.show('Gagal membuat barcode otomatis', 'error')
    }
  }

  const handleSubmit = async () => {
    setError('')
    const cleanGroup = groupName.trim()
    if (!cleanGroup) {
      setError('Nama grup produk wajib diisi (mis. NutriSari, Pop Ice).')
      return
    }

    if (variants.length === 0) {
      setError('Minimal harus ada 1 varian rasa.')
      return
    }

    for (let i = 0; i < variants.length; i++) {
      if (!variants[i].variantName.trim()) {
        setError(`Nama varian pada baris #${i + 1} masih kosong.`)
        return
      }
    }

    setIsSubmitting(true)
    try {
      const payload = {
        groupName: cleanGroup,
        categoryId,
        baseUnit: baseUnit.trim() || (allowDecimal ? 'kg' : 'pcs'),
        allowDecimal,
        unitsDefinition: allUnits,
        variants: variants.map((v) => ({
          variantName: v.variantName.trim(),
          stock: v.stock,
          costPrice: v.costPrice,
          barcodes: v.barcode.trim() ? [v.barcode.trim()] : [],
          prices: allUnits.map((u) => ({
            unitName: u.name,
            priceRetail: v.prices[u.name] ?? 0,
          })),
        })),
      }

      const res = await saveProductGroupWithVariants(db, payload)
      toast.show(`Grup "${cleanGroup}" berhasil dibuat dengan ${res.productIds.length} varian!`, 'success')
      onClose()
    } catch (e) {
      setError(e instanceof ProductError ? e.message : 'Gagal menyimpan grup varian.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      large
      title="Tambah Grup Varian Produk (mis. NutriSari, Pop Ice)"
      onClose={onClose}
      footer={
        <div className="row spacer" style={{ width: '100%' }}>
          <span className="cell-sub">
            Total {variants.length} rasa/varian akan dibuat sekaligus.
          </span>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={isSubmitting}
            id="btn-simpan-grup-varian"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan Semua Varian'}
          </button>
        </div>
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        {error && (
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>{error}</div>
          </div>
        )}

        {/* Info Dasar Grup */}
        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div className="field flex-1">
            <label className="field-label">
              Nama Produk / Grup Utama <span style={{ color: 'var(--danger)' }}>*</span>
            </label>
            <input
              className="input"
              placeholder="mis. NutriSari, Pop Ice, Beras, Gula Curah"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              autoFocus
              id="input-nama-grup"
            />
            <span className="field-hint">Nama merek/induk yang menaungi varian rasa/tipe.</span>
          </div>

          <div className="field" style={{ width: '200px' }}>
            <label className="field-label">Kategori</label>
            <select
              className="select"
              value={categoryId ?? ''}
              onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)}
              id="select-kategori-grup"
            >
              <option value="">(Tanpa Kategori)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ minWidth: '220px' }}>
            <span className="field-label">Jenis barang</span>
            <label className="check" style={{ height: 40, marginTop: 4 }}>
              <input
                type="checkbox"
                checked={allowDecimal}
                onChange={(e) => {
                  const checked = e.target.checked
                  setAllowDecimal(checked)
                  if (checked && baseUnit.toLowerCase() === 'pcs') {
                    setBaseUnit('kg')
                  }
                }}
                id="check-curah-grup"
              />
              Curah (boleh pecahan, mis. ½ kg)
            </label>
          </div>
        </div>

        {/* Pengaturan Satuan Jual */}
        <div className="card card-pad stack" style={{ background: 'var(--surface-2)', gap: 10 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>Pengaturan Satuan Jual</strong>
              <div className="cell-sub">
                Berlaku untuk seluruh varian di dalam grup ini (mis. sachet dan renteng).
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={handleAddUnit} id="btn-tambah-satuan-grup">
              <Icon name="plus" size={14} /> Tambah Satuan Bertingkat
            </button>
          </div>

          <div className="row" style={{ gap: 12, alignItems: 'flex-end' }}>
            <div className="field" style={{ width: '180px' }}>
              <label className="field-label">Satuan Terkecil / Dasar</label>
              <input
                className="input"
                placeholder="mis. sachet, pcs"
                value={baseUnit}
                onChange={(e) => setBaseUnit(e.target.value)}
              />
            </div>
            <span className="cell-sub" style={{ paddingBottom: 10 }}>
              (Konversi = 1, tempat stok utama dihitung)
            </span>
          </div>

          {extraUnits.map((u, idx) => (
            <div key={idx} className="row" style={{ gap: 10, alignItems: 'center' }}>
              <div className="field" style={{ width: '180px' }}>
                <label className="field-label">Satuan #{idx + 2}</label>
                <input
                  className="input"
                  placeholder="mis. renteng, dus"
                  value={u.name}
                  onChange={(e) => {
                    const next = [...extraUnits]
                    next[idx].name = e.target.value
                    setExtraUnits(next)
                  }}
                />
              </div>
              <div className="field" style={{ width: '140px' }}>
                <label className="field-label">Isi per Satuan ini</label>
                <input
                  className="input num"
                  type="number"
                  min={allowDecimal ? 0.001 : 1}
                  step={allowDecimal ? 0.001 : 1}
                  value={u.conversion}
                  onChange={(e) => {
                    const next = [...extraUnits]
                    next[idx].conversion = Number(e.target.value) || 1
                    setExtraUnits(next)
                  }}
                />
              </div>
              <span className="cell-sub" style={{ marginTop: 18 }}>
                {baseUnit || 'pcs'}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: 'var(--danger)', marginTop: 18 }}
                onClick={() => handleRemoveUnit(idx)}
                title="Hapus satuan ini"
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
        </div>

        {/* Tabel Input Varian Rasa */}
        <div className="stack" style={{ gap: 8 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>Daftar Varian Rasa ({variants.length})</strong>
              <div className="cell-sub">
                Isi rasa, stok awal, HPP, dan harga jual. Baris baru otomatis meniru harga baris sebelumnya.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleAddVariantRow}
              id="btn-tambah-baris-varian"
            >
              <Icon name="plus" size={14} /> Tambah Rasa Lain
            </button>
          </div>

          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
            <table className="table" style={{ margin: 0, minWidth: '780px' }}>
              <thead>
                <tr>
                  <th style={{ width: '40px' }}>#</th>
                  <th style={{ minWidth: '160px' }}>Nama Varian / Rasa *</th>
                  <th style={{ width: '100px' }}>Stok Awal</th>
                  <th style={{ width: '130px' }}>HPP ({baseUnit})</th>
                  {allUnits.map((u) => (
                    <th key={u.name} style={{ width: '130px' }}>
                      Harga Jual ({u.name})
                    </th>
                  ))}
                  <th style={{ minWidth: '160px' }}>Barcode (Opsional)</th>
                  <th style={{ width: '50px' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v, idx) => (
                  <tr key={idx}>
                    <td className="muted cell-sub text-center">{idx + 1}</td>
                    <td>
                      <input
                        className="input"
                        placeholder="mis. Jeruk Manis, Sirsak, Mangga"
                        value={v.variantName}
                        onChange={(e) => {
                          const next = [...variants]
                          next[idx].variantName = e.target.value
                          setVariants(next)
                        }}
                      />
                    </td>
                    <td>
                      <input
                        className="input num"
                        type="number"
                        min={0}
                        step={allowDecimal ? 0.001 : 1}
                        value={v.stock}
                        onChange={(e) => {
                          const next = [...variants]
                          next[idx].stock = Number(e.target.value) || 0
                          setVariants(next)
                        }}
                      />
                    </td>
                    <td>
                      <InputRupiah
                        value={v.costPrice}
                        onChange={(val) => {
                          const next = [...variants]
                          next[idx].costPrice = val
                          setVariants(next)
                        }}
                      />
                    </td>
                    {allUnits.map((u) => (
                      <td key={u.name}>
                        <InputRupiah
                          value={v.prices[u.name] ?? 0}
                          onChange={(val) => {
                            const next = [...variants]
                            next[idx].prices = {
                              ...next[idx].prices,
                              [u.name]: val,
                            }
                            setVariants(next)
                          }}
                        />
                      </td>
                    ))}
                    <td>
                      <div className="row" style={{ gap: 4 }}>
                        <input
                          data-barcode-input="true"
                          className="input num flex-1"
                          placeholder="Scan / ketik..."
                          value={v.barcode}
                          onChange={(e) => {
                            const next = [...variants]
                            next[idx].barcode = e.target.value
                            setVariants(next)
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              const clean = normalizeBarcode(v.barcode)
                              if (clean) {
                                const next = [...variants]
                                next[idx].barcode = clean
                                setVariants(next)
                              }
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => handleGenerateBarcode(idx)}
                          title="Generate barcode internal otomatis"
                        >
                          <Icon name="barcode" size={16} />
                        </button>
                      </div>
                    </td>
                    <td className="text-center">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => handleRemoveVariantRow(idx)}
                        disabled={variants.length <= 1}
                        title="Hapus baris rasa ini"
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={handleAddVariantRow}
              style={{ width: '100%', border: '1px dashed var(--border)' }}
            >
              <Icon name="plus" size={14} /> + Tambah Rasa / Varian Lainnya
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
