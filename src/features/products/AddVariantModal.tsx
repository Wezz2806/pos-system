import { useCallback, useState } from 'react'
import { db } from '../../db/db'
import type { ProductGroup } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { normalizeBarcode } from '../../domain/barcode'
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner'
import { generateInternalBarcode, ProductError, saveProduct } from '../../services/products'
import type { ProductRow } from './useProductData'

interface Props {
  open: boolean
  group?: ProductGroup
  existingVariants: ProductRow[]
  onClose: () => void
}

interface UnitPriceState {
  name: string
  conversion: number
  isBase: boolean
  priceRetail: number
  priceSemi: number
  priceWholesale: number
}

export function AddVariantModal({ open, group, existingVariants, onClose }: Props) {
  if (!open || !group) return null
  return (
    <AddVariantForm
      key={group.id}
      group={group}
      existingVariants={existingVariants}
      onClose={onClose}
    />
  )
}

function AddVariantForm({
  group,
  existingVariants,
  onClose,
}: {
  group: ProductGroup
  existingVariants: ProductRow[]
  onClose: () => void
}) {
  const toast = useToast()
  const sample = existingVariants[0]

  const [variantName, setVariantName] = useState('')
  const [allowDecimal, setAllowDecimal] = useState(() => sample?.product.allowDecimal ?? false)
  const [stock, setStock] = useState(0)
  const [costPrice, setCostPrice] = useState(() => sample?.product.costPrice ?? 0)
  const [minStock, setMinStock] = useState(() => sample?.product.minStock || 10)
  const [barcode, setBarcode] = useState('')
  const [units, setUnits] = useState<UnitPriceState[]>(() =>
    sample
      ? sample.units.map((u) => ({
          name: u.name,
          conversion: u.conversion,
          isBase: u.isBase,
          priceRetail: u.priceRetail,
          priceSemi: u.priceSemi ?? 0,
          priceWholesale: u.priceWholesale ?? 0,
        }))
      : [
          {
            name: 'pcs',
            conversion: 1,
            isBase: true,
            priceRetail: 0,
            priceSemi: 0,
            priceWholesale: 0,
          },
        ],
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleGenerateBarcode = async () => {
    try {
      const code = await generateInternalBarcode(db)
      setBarcode(code)
    } catch {
      toast.show('Gagal membuat barcode otomatis', 'error')
    }
  }

  // Tangkap scan barcode USB meskipun kursor sedang berada di kolom Nama Varian
  const handleGlobalBarcodeScan = useCallback(
    (code: string) => {
      setVariantName((prev) =>
        prev.toUpperCase().endsWith(code) ? prev.slice(0, prev.length - code.length) : prev,
      )
      setBarcode(code)
      toast.show(`Barcode "${code}" terisi otomatis`)
    },
    [toast],
  )

  useBarcodeScanner({
    onScan: handleGlobalBarcodeScan,
    disabled: isSubmitting,
  })

  const handleSubmit = async () => {
    setError('')
    const cleanVariant = variantName.trim()
    if (!cleanVariant) {
      setError('Nama rasa atau varian wajib diisi (mis. "Jeruk Manis", "Coklat").')
      return
    }

    if (units.length === 0 || units.some((u) => u.priceRetail <= 0)) {
      setError('Harga jual satuan dasar wajib lebih dari 0.')
      return
    }

    setIsSubmitting(true)
    try {
      const productName = `${group.name} - ${cleanVariant}`

      await saveProduct(db, {
        name: productName,
        groupId: group.id,
        variantName: cleanVariant,
        categoryId: group.categoryId,
        allowDecimal,
        costPrice,
        stock,
        minStock,
        note: group.note ?? '',
        active: true,
        units: units.map((u) => ({
          name: u.name,
          conversion: u.conversion,
          isBase: u.isBase,
          priceRetail: u.priceRetail,
          priceSemi: u.priceSemi,
          priceWholesale: u.priceWholesale,
          barcodes: u.isBase && barcode.trim() ? [barcode.trim()] : [],
        })),
      })

      toast.show(`Varian "${cleanVariant}" berhasil ditambahkan ke grup ${group.name}!`, 'success')
      onClose()
    } catch (e) {
      setError(e instanceof ProductError ? e.message : 'Gagal menambahkan varian baru.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const baseUnit = units.find((u) => u.isBase)?.name || 'pcs'

  return (
    <Modal
      open
      title={`Tambah Varian Baru ke "${group.name}"`}
      onClose={onClose}
      footer={
        <div className="row spacer" style={{ width: '100%' }}>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={isSubmitting}
            id="btn-simpan-varian-baru"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan Varian'}
          </button>
        </div>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {error && (
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>{error}</div>
          </div>
        )}

        <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
          <div className="cell-sub">Grup Produk:</div>
          <div className="cell-main" style={{ fontSize: '15px', color: 'var(--primary-ink)' }}>
            {group.name}
          </div>
          <div className="cell-sub">
            Total {existingVariants.length} varian rasa sudah ada dalam grup ini.
          </div>
        </div>

        {/* Input Varian */}
        <div className="field">
          <label className="field-label" htmlFor="input-varian-nama">
            Nama Varian / Rasa Baru <span style={{ color: 'var(--danger)' }}>*</span>
          </label>
          <input
            id="input-varian-nama"
            className="input"
            placeholder="mis. Jeruk Nipis, Sirsak, Anggur"
            value={variantName}
            onChange={(e) => setVariantName(e.target.value)}
            autoFocus
          />
          {variantName.trim() && (
            <span className="field-hint">
              Akan tersimpan dengan nama: <strong>{group.name} - {variantName.trim()}</strong>
            </span>
          )}
        </div>

        {/* Stok, HPP, Min Stock */}
        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div className="field flex-1">
            <label className="field-label" htmlFor="input-varian-stok">
              Stok Awal ({baseUnit})
            </label>
            <input
              id="input-varian-stok"
              className="input num"
              type="number"
              min={0}
              step={allowDecimal ? 0.001 : 1}
              value={stock}
              onChange={(e) => setStock(Number(e.target.value) || 0)}
            />
          </div>

          <div className="field flex-1">
            <label className="field-label">Modal (HPP per {baseUnit})</label>
            <InputRupiah value={costPrice} onChange={setCostPrice} />
          </div>

          <div className="field flex-1">
            <label className="field-label" htmlFor="input-varian-min-stok">
              Stok Minimum
            </label>
            <input
              id="input-varian-min-stok"
              className="input num"
              type="number"
              min={0}
              step={allowDecimal ? 0.001 : 1}
              value={minStock}
              onChange={(e) => setMinStock(Number(e.target.value) || 0)}
            />
          </div>

          <div className="field" style={{ minWidth: '180px' }}>
            <span className="field-label">Jenis barang</span>
            <label className="check" style={{ height: 40, marginTop: 4 }}>
              <input
                type="checkbox"
                checked={allowDecimal}
                onChange={(e) => setAllowDecimal(e.target.checked)}
              />
              Curah (mis. ½ kg)
            </label>
          </div>
        </div>

        {/* Barcode */}
        <div className="field">
          <label className="field-label" htmlFor="input-varian-barcode">
            Barcode Satuan Dasar ({baseUnit})
          </label>
          <div className="row" style={{ gap: 6 }}>
            <input
              id="input-varian-barcode"
              data-barcode-input="true"
              className="input num flex-1"
              placeholder="Scan barcode fisik atau buat otomatis..."
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  const clean = normalizeBarcode(barcode)
                  if (clean) setBarcode(clean)
                }
              }}
            />
            <button
              type="button"
              className="btn btn-outline"
              onClick={handleGenerateBarcode}
              title="Buat barcode internal otomatis"
            >
              <Icon name="barcode" size={16} /> Buat Otomatis
            </button>
          </div>
        </div>

        {/* Harga Jual Tiap Satuan */}
        <div className="card card-pad stack" style={{ background: 'var(--surface-2)', gap: 10 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong style={{ fontSize: '13px' }}>Harga Jual per Satuan</strong>
            <span className="cell-sub">Meniru satuan yang digunakan grup</span>
          </div>

          {units.map((u, idx) => (
            <div key={idx} className="row" style={{ gap: 10, alignItems: 'center' }}>
              <div style={{ width: '130px' }}>
                <span className={`badge ${u.isBase ? 'badge-primary' : ''}`}>
                  {u.name} {u.conversion > 1 && `(×${u.conversion})`}
                </span>
              </div>
              <div className="flex-1">
                <label className="field-label" style={{ fontSize: '11px', marginBottom: 2 }}>
                  Harga Eceran
                </label>
                <InputRupiah
                  value={u.priceRetail}
                  onChange={(val) => {
                    const next = [...units]
                    next[idx].priceRetail = val
                    if (next[idx].priceSemi === 0) next[idx].priceSemi = val
                    if (next[idx].priceWholesale === 0) next[idx].priceWholesale = val
                    setUnits(next)
                  }}
                />
              </div>
              <div className="flex-1">
                <label className="field-label" style={{ fontSize: '11px', marginBottom: 2 }}>
                  Semi Grosir
                </label>
                <InputRupiah
                  value={u.priceSemi}
                  onChange={(val) => {
                    const next = [...units]
                    next[idx].priceSemi = val
                    setUnits(next)
                  }}
                />
              </div>
              <div className="flex-1">
                <label className="field-label" style={{ fontSize: '11px', marginBottom: 2 }}>
                  Grosir
                </label>
                <InputRupiah
                  value={u.priceWholesale}
                  onChange={(val) => {
                    const next = [...units]
                    next[idx].priceWholesale = val
                    setUnits(next)
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
