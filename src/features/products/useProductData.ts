import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Category, Product, ProductGroup, ProductUnit } from '../../db/types'

export interface ProductRow {
  product: Product
  category?: Category
  group?: ProductGroup
  units: ProductUnit[]
  base: ProductUnit
  /** Semua kode barcode produk */
  barcodes: string[]
}

export interface ProductData {
  rows: ProductRow[]
  categories: Category[]
  groups: ProductGroup[]
}

/** Gabungkan produk, satuan, barcode, grup, dan kategori. Otomatis diperbarui saat data berubah. */
export function useProductData(): ProductData | undefined {
  return useLiveQuery(async () => {
    const [products, units, barcodes, categories, groups] = await Promise.all([
      db.products.toArray(),
      db.productUnits.toArray(),
      db.barcodes.toArray(),
      db.categories.toArray(),
      db.productGroups.toArray(),
    ])
    const catMap = new Map(categories.map((c) => [c.id!, c]))
    const groupMap = new Map(groups.map((g) => [g.id!, g]))

    const unitMap = new Map<number, ProductUnit[]>()
    for (const u of units) {
      const list = unitMap.get(u.productId)
      if (list) list.push(u)
      else unitMap.set(u.productId, [u])
    }
    const codeMap = new Map<number, string[]>()
    for (const b of barcodes) {
      const list = codeMap.get(b.productId)
      if (list) list.push(b.code)
      else codeMap.set(b.productId, [b.code])
    }

    const rows: ProductRow[] = []
    for (const product of products) {
      const pu = (unitMap.get(product.id!) ?? []).sort((a, b) => a.conversion - b.conversion)
      const base = pu.find((u) => u.isBase) ?? pu[0]
      if (!base) continue
      rows.push({
        product,
        category: product.categoryId !== undefined ? catMap.get(product.categoryId) : undefined,
        group: product.groupId !== undefined ? groupMap.get(product.groupId) : undefined,
        units: pu,
        base,
        barcodes: codeMap.get(product.id!) ?? [],
      })
    }
    rows.sort((a, b) => a.product.name.localeCompare(b.product.name, 'id'))
    categories.sort((a, b) => a.name.localeCompare(b.name, 'id'))
    groups.sort((a, b) => a.name.localeCompare(b.name, 'id'))
    return { rows, categories, groups }
  })
}

export function isLowStock(p: Product): boolean {
  return Boolean(p.active) && (p.stock <= 0 || (p.minStock > 0 && p.stock <= p.minStock))
}
