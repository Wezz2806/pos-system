import type { Rupiah } from '../db/types'
import { normalizeBarcode } from './barcode'

export interface UnitForm {
  /** Ada bila satuan sudah tersimpan */
  id?: number
  name: string
  conversion: number
  isBase: boolean
  priceRetail: Rupiah
  priceSemi: Rupiah
  priceWholesale: Rupiah
  barcodes: string[]
}

export interface ProductForm {
  id?: number
  name: string
  groupId?: number
  variantName?: string
  categoryId?: number
  allowDecimal: boolean
  /** HPP per satuan dasar */
  costPrice: number
  /** Stok dalam satuan dasar */
  stock: number
  minStock: number
  note: string
  active: boolean
  units: UnitForm[]
}

export function emptyUnit(isBase: boolean): UnitForm {
  return {
    name: isBase ? 'pcs' : '',
    conversion: 1,
    isBase,
    priceRetail: 0,
    priceSemi: 0,
    priceWholesale: 0,
    barcodes: [],
  }
}

export function emptyProductForm(): ProductForm {
  return {
    name: '',
    allowDecimal: false,
    costPrice: 0,
    stock: 0,
    minStock: 0,
    note: '',
    active: true,
    units: [emptyUnit(true)],
  }
}

export interface ValidationResult {
  errors: string[]
  warnings: string[]
}

/** Validasi form produk tanpa menyentuh database. */
export function validateProductForm(form: ProductForm): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!form.name.trim()) errors.push('Nama produk wajib diisi.')

  if (form.units.length === 0) {
    errors.push('Minimal harus ada satu satuan.')
    return { errors, warnings }
  }

  let bases = form.units.filter((u) => u.isBase)
  if (bases.length === 0) {
    const oneIdx = form.units.findIndex((u) => u.conversion === 1)
    if (oneIdx >= 0) {
      bases = [form.units[oneIdx]]
    }
  }

  if (bases.length !== 1) errors.push('Harus ada tepat satu satuan dasar.')
  else if (bases[0].conversion !== 1) errors.push(`Konversi satuan dasar "${bases[0].name || 'satuan'}" harus 1.`)

  const names = new Set<string>()
  const codes = new Map<string, string>()

  for (const u of form.units) {
    const label = u.name.trim() || '(tanpa nama)'
    if (!u.name.trim()) errors.push('Setiap satuan wajib punya nama.')
    const key = u.name.trim().toLowerCase()
    if (key && names.has(key)) errors.push(`Nama satuan "${u.name.trim()}" dipakai dua kali (ada 2 baris satuan bernama sama).`)
    names.add(key)

    if (!(u.conversion > 0)) errors.push(`Konversi satuan "${label}" harus lebih dari 0.`)
    if (!form.allowDecimal && u.conversion > 0 && !Number.isInteger(u.conversion)) {
      errors.push(`Konversi satuan "${label}" harus bilangan bulat.`)
    }
    if (!(u.priceRetail > 0)) errors.push(`Harga jual eceran untuk satuan "${label}" wajib diisi.`)

    if (u.priceSemi > 0 && u.priceSemi > u.priceRetail) {
      warnings.push(`Harga semi grosir "${label}" lebih mahal dari harga satuan.`)
    }
    if (u.priceWholesale > 0) {
      const ref = u.priceSemi > 0 ? u.priceSemi : u.priceRetail
      if (u.priceWholesale > ref) {
        warnings.push(`Harga grosir "${label}" lebih mahal dari tingkat di atasnya.`)
      }
    }
    if (form.costPrice > 0 && u.priceRetail > 0 && u.conversion > 0) {
      if (u.priceRetail < form.costPrice * u.conversion) {
        warnings.push(`Harga satuan "${label}" di bawah harga modal.`)
      }
    }

    for (const raw of u.barcodes) {
      const code = normalizeBarcode(raw)
      if (!code) continue
      const owner = codes.get(code)
      if (owner !== undefined) errors.push(`Barcode ${code} dipakai dua kali (satuan "${owner}" dan "${label}").`)
      else codes.set(code, label)
    }
  }

  if (form.costPrice < 0) errors.push('Harga modal tidak boleh negatif.')
  if (form.minStock < 0) errors.push('Stok minimum tidak boleh negatif.')

  return { errors, warnings }
}
