import type { PosDB } from '../db/db'
import type { Product, ProductUnit } from '../db/types'
import { buildInternalBarcode, normalizeBarcode } from '../domain/barcode'
import { nowISO } from '../domain/date'
import type { ImportRow } from '../domain/csv'
import { validateProductForm, type ProductForm, type UnitForm } from '../domain/productForm'
import { roundQty } from '../domain/costing'

/** Kesalahan yang aman ditampilkan langsung ke pengguna. */
export class ProductError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProductError'
  }
}

function cleanBarcodes(codes: string[]): string[] {
  return [...new Set(codes.map(normalizeBarcode).filter((c) => c !== ''))]
}

/** Simpan produk beserta satuan dan barcode secara atomik (tambah atau ubah). */
export async function saveProduct(database: PosDB, form: ProductForm): Promise<number> {
  const { errors } = validateProductForm(form)
  if (errors.length > 0) throw new ProductError(errors.join('\n'))

  const base = form.units.find((u) => u.isBase)!
  const stock = roundQty(form.stock)
  const now = nowISO()

  return database.transaction(
    'rw',
    [database.products, database.productUnits, database.barcodes, database.stockMovements],
    async () => {
      // Barcode tidak boleh dipakai produk lain
      for (const unit of form.units) {
        for (const code of cleanBarcodes(unit.barcodes)) {
          const existing = await database.barcodes.get(code)
          if (existing && existing.productId !== form.id) {
            const owner = await database.products.get(existing.productId)
            throw new ProductError(`Barcode ${code} sudah dipakai produk "${owner?.name ?? 'lain'}".`)
          }
        }
      }

      let productId: number
      const fields = {
        name: form.name.trim(),
        groupId: form.groupId,
        variantName: form.variantName?.trim() || undefined,
        categoryId: form.categoryId,
        baseUnit: base.name.trim(),
        allowDecimal: form.allowDecimal,
        costPrice: form.costPrice,
        minStock: form.minStock,
        note: form.note.trim() || undefined,
        active: form.active,
        updatedAt: now,
      }

      if (form.id === undefined) {
        productId = (await database.products.add({
          ...fields,
          stock,
          createdAt: now,
        } as Product)) as number
        if (stock !== 0) {
          await database.stockMovements.add({
            productId,
            date: now,
            type: 'initial',
            qtyBase: stock,
            stockAfter: stock,
            costPerBase: form.costPrice,
            note: 'Stok awal',
          })
        }
      } else {
        productId = form.id
        const existing = await database.products.get(productId)
        if (!existing) throw new ProductError('Produk tidak ditemukan.')
        const diff = roundQty(stock - existing.stock)
        await database.products.update(productId, { ...fields, stock })
        if (diff !== 0) {
          await database.stockMovements.add({
            productId,
            date: now,
            type: 'adjustment',
            qtyBase: diff,
            stockAfter: stock,
            costPerBase: form.costPrice,
            note: 'Koreksi stok dari form produk',
          })
        }
      }

      // Satuan: hapus yang dibuang, perbarui yang ada, tambah yang baru
      const keepIds = new Set(form.units.filter((u) => u.id !== undefined).map((u) => u.id!))
      const oldUnits = await database.productUnits.where('productId').equals(productId).toArray()
      for (const old of oldUnits) {
        if (!keepIds.has(old.id!)) {
          await database.productUnits.delete(old.id!)
          await database.barcodes.where('productUnitId').equals(old.id!).delete()
        }
      }

      for (const u of form.units) {
        const row: Omit<ProductUnit, 'id'> = {
          productId,
          name: u.name.trim(),
          conversion: u.conversion,
          isBase: u.isBase,
          priceRetail: u.priceRetail,
          priceSemi: u.priceSemi > 0 ? u.priceSemi : undefined,
          priceWholesale: u.priceWholesale > 0 ? u.priceWholesale : undefined,
        }
        let unitId: number
        if (u.id !== undefined) {
          unitId = u.id
          await database.productUnits.put({ ...row, id: unitId })
        } else {
          unitId = (await database.productUnits.add(row as ProductUnit)) as number
        }
        await database.barcodes.where('productUnitId').equals(unitId).delete()
        for (const code of cleanBarcodes(u.barcodes)) {
          await database.barcodes.put({ code, productUnitId: unitId, productId })
        }
      }

      return productId
    },
  )
}

/** Muat produk ke bentuk form untuk diedit. */
export async function loadProductForm(database: PosDB, id: number): Promise<ProductForm | undefined> {
  const product = await database.products.get(id)
  if (!product) return undefined
  const units = await database.productUnits.where('productId').equals(id).toArray()
  const barcodes = await database.barcodes.where('productId').equals(id).toArray()
  units.sort((a, b) => Number(b.isBase) - Number(a.isBase) || a.conversion - b.conversion)

  return {
    id: product.id,
    name: product.name,
    groupId: product.groupId,
    variantName: product.variantName,
    categoryId: product.categoryId,
    allowDecimal: product.allowDecimal,
    costPrice: product.costPrice,
    stock: product.stock,
    minStock: product.minStock,
    note: product.note ?? '',
    active: product.active,
    units: units.map<UnitForm>((u) => ({
      id: u.id,
      name: u.name,
      conversion: u.conversion,
      isBase: u.isBase,
      priceRetail: u.priceRetail,
      priceSemi: u.priceSemi ?? 0,
      priceWholesale: u.priceWholesale ?? 0,
      barcodes: barcodes.filter((b) => b.productUnitId === u.id).map((b) => b.code),
    })),
  }
}

export async function setProductActive(database: PosDB, id: number, active: boolean): Promise<void> {
  await database.products.update(id, { active, updatedAt: nowISO() })
}

export interface BarcodeMatch {
  product: Product
  unit: ProductUnit
}

/** Cari produk dan satuan dari kode barcode (hasil scan). */
export async function findByBarcode(database: PosDB, rawCode: string): Promise<BarcodeMatch | undefined> {
  const code = normalizeBarcode(rawCode)
  if (!code) return undefined
  const entry = await database.barcodes.get(code)
  if (!entry) return undefined
  const [product, unit] = await Promise.all([
    database.products.get(entry.productId),
    database.productUnits.get(entry.productUnitId),
  ])
  return product && unit ? { product, unit } : undefined
}

/** Buat barcode internal baru (EAN-13) yang belum dipakai. */
export async function generateInternalBarcode(database: PosDB): Promise<string> {
  return database.transaction('rw', [database.counters, database.barcodes], async () => {
    for (let guard = 0; guard < 1000; guard++) {
      const cur = await database.counters.get('internal-barcode')
      const seq = (cur?.value ?? 0) + 1
      await database.counters.put({ key: 'internal-barcode', value: seq })
      const code = buildInternalBarcode(seq)
      if (!(await database.barcodes.get(code))) return code
    }
    throw new ProductError('Gagal membuat barcode internal.')
  })
}

/** Tautkan barcode ke satuan yang sudah ada. Menolak barcode yang dipakai satuan lain. */
export async function addBarcodeToUnit(database: PosDB, productUnitId: number, rawCode: string): Promise<string> {
  const code = normalizeBarcode(rawCode)
  if (!code) throw new ProductError('Barcode tidak boleh kosong.')
  return database.transaction('rw', [database.barcodes, database.productUnits, database.products], async () => {
    const unit = await database.productUnits.get(productUnitId)
    if (!unit) throw new ProductError('Satuan tidak ditemukan.')
    const existing = await database.barcodes.get(code)
    if (existing && existing.productUnitId !== productUnitId) {
      const owner = await database.products.get(existing.productId)
      throw new ProductError(`Barcode ${code} sudah dipakai produk "${owner?.name ?? 'lain'}".`)
    }
    await database.barcodes.put({ code, productUnitId, productId: unit.productId })
    return code
  })
}

// ---------- Kategori ----------

export async function addCategory(database: PosDB, name: string): Promise<number> {
  const clean = name.trim()
  if (!clean) throw new ProductError('Nama kategori wajib diisi.')
  const all = await database.categories.toArray()
  const dup = all.find((c) => c.name.toLowerCase() === clean.toLowerCase())
  if (dup) return dup.id!
  return (await database.categories.add({ name: clean })) as number
}

export async function renameCategory(database: PosDB, id: number, name: string): Promise<void> {
  const clean = name.trim()
  if (!clean) throw new ProductError('Nama kategori wajib diisi.')
  const all = await database.categories.toArray()
  if (all.some((c) => c.id !== id && c.name.toLowerCase() === clean.toLowerCase())) {
    throw new ProductError('Nama kategori sudah ada.')
  }
  await database.categories.update(id, { name: clean })
}

export async function deleteCategory(database: PosDB, id: number): Promise<void> {
  const used = await database.products.where('categoryId').equals(id).count()
  if (used > 0) throw new ProductError(`Kategori masih dipakai ${used} produk.`)
  await database.categories.delete(id)
}

// ---------- Impor CSV ----------

export interface ImportResult {
  created: number
  skipped: { line: number; name: string; reason: string }[]
}

/** Tambahkan produk dari baris CSV. Nama atau barcode yang sudah ada dilewati. */
export async function importProducts(database: PosDB, rows: ImportRow[]): Promise<ImportResult> {
  const result: ImportResult = { created: 0, skipped: [] }
  const now = nowISO()

  await database.transaction(
    'rw',
    [database.categories, database.products, database.productUnits, database.barcodes, database.stockMovements],
    async () => {
      const names = new Set((await database.products.toArray()).map((p) => p.name.trim().toLowerCase()))
      const categoryIds = new Map<string, number>(
        (await database.categories.toArray()).map((c) => [c.name.toLowerCase(), c.id!]),
      )

      for (const r of rows) {
        const key = r.name.trim().toLowerCase()
        if (names.has(key)) {
          result.skipped.push({ line: r.line, name: r.name, reason: 'Nama produk sudah ada' })
          continue
        }
        const code = normalizeBarcode(r.barcode)
        if (code && (await database.barcodes.get(code))) {
          result.skipped.push({ line: r.line, name: r.name, reason: `Barcode ${code} sudah dipakai` })
          continue
        }

        let categoryId: number | undefined
        if (r.category.trim()) {
          const ck = r.category.trim().toLowerCase()
          categoryId = categoryIds.get(ck)
          if (categoryId === undefined) {
            categoryId = (await database.categories.add({ name: r.category.trim() })) as number
            categoryIds.set(ck, categoryId)
          }
        }

        const stock = roundQty(r.stock)
        const productId = (await database.products.add({
          name: r.name.trim(),
          categoryId,
          baseUnit: r.unit,
          allowDecimal: !Number.isInteger(stock) || /^(kg|gram|liter|l|meter|m)$/i.test(r.unit),
          costPrice: r.cost,
          stock,
          minStock: r.minStock,
          active: true,
          createdAt: now,
          updatedAt: now,
        })) as number

        const unitId = (await database.productUnits.add({
          productId,
          name: r.unit,
          conversion: 1,
          isBase: true,
          priceRetail: r.priceRetail,
          priceSemi: r.priceSemi > 0 ? r.priceSemi : undefined,
          priceWholesale: r.priceWholesale > 0 ? r.priceWholesale : undefined,
        })) as number

        if (code) await database.barcodes.add({ code, productUnitId: unitId, productId })
        if (stock !== 0) {
          await database.stockMovements.add({
            productId,
            date: now,
            type: 'initial',
            qtyBase: stock,
            stockAfter: stock,
            costPerBase: r.cost,
            note: 'Stok awal (impor CSV)',
          })
        }
        names.add(key)
        result.created++
      }
    },
  )
  return result
}

export interface ProductGroupFormData {
  id?: number
  name: string
  categoryId?: number
  note?: string
  active?: boolean
}

export async function saveProductGroup(
  database: PosDB,
  form: ProductGroupFormData,
): Promise<number> {
  const cleanName = form.name.trim()
  if (!cleanName) {
    throw new ProductError('Nama grup varian produk wajib diisi.')
  }
  const now = nowISO()

  const existing = await database.productGroups
    .where('name')
    .equalsIgnoreCase(cleanName)
    .first()
  if (existing && existing.id !== form.id) {
    throw new ProductError(`Grup produk "${cleanName}" sudah ada.`)
  }

  if (form.id === undefined) {
    return (await database.productGroups.add({
      name: cleanName,
      categoryId: form.categoryId,
      note: form.note?.trim() || undefined,
      active: form.active ?? true,
      createdAt: now,
      updatedAt: now,
    })) as number
  } else {
    const prev = await database.productGroups.get(form.id)
    if (!prev) throw new ProductError('Grup produk tidak ditemukan.')
    await database.productGroups.update(form.id, {
      name: cleanName,
      categoryId: form.categoryId,
      note: form.note?.trim() || undefined,
      active: form.active ?? prev.active,
      updatedAt: now,
    })
    return form.id
  }
}

export async function deleteProductGroup(
  database: PosDB,
  groupId: number,
  deleteMembers = false,
): Promise<void> {
  await database.transaction('rw', [database.productGroups, database.products], async () => {
    if (deleteMembers) {
      await database.products.where('groupId').equals(groupId).modify({ active: false })
    } else {
      await database.products.where('groupId').equals(groupId).modify({ groupId: undefined, variantName: undefined })
    }
    await database.productGroups.delete(groupId)
  })
}

export async function assignProductToGroup(
  database: PosDB,
  productId: number,
  groupId: number,
  variantName: string,
): Promise<void> {
  const cleanVariant = variantName.trim()
  if (!cleanVariant) {
    throw new ProductError('Nama varian rasa wajib diisi.')
  }
  const group = await database.productGroups.get(groupId)
  if (!group) throw new ProductError('Grup produk tujuan tidak ditemukan.')

  const product = await database.products.get(productId)
  if (!product) throw new ProductError('Produk tidak ditemukan.')

  await database.products.update(productId, {
    groupId,
    variantName: cleanVariant,
    updatedAt: nowISO(),
  })
}

export async function removeProductFromGroup(
  database: PosDB,
  productId: number,
): Promise<void> {
  await database.products.update(productId, {
    groupId: undefined,
    variantName: undefined,
    updatedAt: nowISO(),
  })
}

export interface VariantItemInput {
  id?: number
  variantName: string
  stock: number
  costPrice: number
  minStock?: number
  barcodes: string[]
  prices: {
    unitName: string
    priceRetail: number
    priceSemi?: number
    priceWholesale?: number
  }[]
}

export interface ProductGroupBatchInput {
  groupId?: number
  groupName: string
  categoryId?: number
  note?: string
  baseUnit: string
  allowDecimal?: boolean
  unitsDefinition: {
    name: string
    conversion: number
    isBase: boolean
  }[]
  variants: VariantItemInput[]
}

export async function saveProductGroupWithVariants(
  database: PosDB,
  payload: ProductGroupBatchInput,
): Promise<{ groupId: number; productIds: number[] }> {
  const cleanGroupName = payload.groupName.trim()
  if (!cleanGroupName) {
    throw new ProductError('Nama grup produk wajib diisi (mis. NutriSari).')
  }
  if (!payload.variants || payload.variants.length === 0) {
    throw new ProductError('Minimal harus ada 1 varian rasa.')
  }

  const groupId = await saveProductGroup(database, {
    id: payload.groupId,
    name: cleanGroupName,
    categoryId: payload.categoryId,
    note: payload.note,
  })

  const productIds: number[] = []
  for (const v of payload.variants) {
    const cleanVariant = v.variantName.trim()
    if (!cleanVariant) {
      throw new ProductError('Semua baris varian harus memiliki nama rasa/varian.')
    }

    const units: UnitForm[] = payload.unitsDefinition.map((uDef) => {
      const priceConf = v.prices.find((p) => p.unitName === uDef.name)
      return {
        name: uDef.name,
        conversion: uDef.conversion,
        isBase: uDef.isBase,
        priceRetail: priceConf?.priceRetail ?? 0,
        priceSemi: priceConf?.priceSemi ?? priceConf?.priceRetail ?? 0,
        priceWholesale: priceConf?.priceWholesale ?? priceConf?.priceRetail ?? 0,
        barcodes: uDef.isBase ? v.barcodes : [],
      }
    })

    const prodId = await saveProduct(database, {
      id: v.id,
      name: `${cleanGroupName} - ${cleanVariant}`,
      groupId,
      variantName: cleanVariant,
      categoryId: payload.categoryId,
      allowDecimal: payload.allowDecimal ?? false,
      costPrice: v.costPrice,
      stock: v.stock,
      minStock: v.minStock ?? 0,
      note: payload.note ?? '',
      active: true,
      units,
    })
    productIds.push(prodId)
  }

  return { groupId, productIds }
}

