import type { PosDB } from '../db/db'
import type { Product, StockMovement, StockOpname, StockOpnameItem } from '../db/types'
import { nowISO } from '../domain/date'
import { roundQty } from '../domain/costing'

export class StockError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StockError'
  }
}

export interface StockOpnameItemDraft {
  productId: number
  actualQty: number
}

export interface SaveStockOpnamePayload {
  note?: string
  items: StockOpnameItemDraft[]
}

export async function saveStockOpname(
  database: PosDB,
  payload: SaveStockOpnamePayload,
): Promise<StockOpname> {
  if (!payload.items || payload.items.length === 0) {
    throw new StockError('Daftar barang opname tidak boleh kosong.')
  }

  const now = nowISO()

  return database.transaction(
    'rw',
    [
      database.stockOpnames,
      database.stockOpnameItems,
      database.products,
      database.stockMovements,
    ],
    async () => {
      const opnameRecord: StockOpname = {
        date: now,
        note: payload.note?.trim() || undefined,
      }

      const opnameId = (await database.stockOpnames.add(opnameRecord)) as number
      opnameRecord.id = opnameId

      for (const item of payload.items) {
        if (item.actualQty < 0) {
          throw new StockError('Stok fisik tidak boleh bernilai negatif.')
        }

        const prod = await database.products.get(item.productId)
        if (!prod) continue

        const systemQty = prod.stock
        const actualQty = roundQty(item.actualQty)
        const diff = roundQty(actualQty - systemQty)

        const opItem: StockOpnameItem = {
          opnameId,
          productId: item.productId,
          systemQty,
          actualQty,
          diff,
          costPerBase: prod.costPrice,
        }
        await database.stockOpnameItems.add(opItem)

        // Update stok produk
        await database.products.update(item.productId, {
          stock: actualQty,
          updatedAt: now,
        })

        // Jika terdapat selisih, catat riwayat kartu stok
        if (diff !== 0) {
          const sign = diff > 0 ? '+' : ''
          await database.stockMovements.add({
            productId: item.productId,
            date: now,
            type: 'opname',
            qtyBase: diff,
            stockAfter: actualQty,
            costPerBase: prod.costPrice,
            refType: 'opname',
            refId: opnameId,
            note: `Stok Opname: selisih ${sign}${diff} ${prod.baseUnit}`,
          })
        }
      }

      return opnameRecord
    },
  )
}

export interface AdjustStockPayload {
  productId: number
  deltaQty: number
  reason: string
}

export async function adjustStock(
  database: PosDB,
  payload: AdjustStockPayload,
): Promise<StockMovement> {
  const cleanReason = payload.reason.trim()
  if (!cleanReason) {
    throw new StockError('Alasan penyesuaian stok wajib diisi.')
  }
  if (payload.deltaQty === 0) {
    throw new StockError('Perubahan kuantitas tidak boleh 0.')
  }

  const now = nowISO()

  return database.transaction('rw', [database.products, database.stockMovements], async () => {
    const prod = await database.products.get(payload.productId)
    if (!prod) {
      throw new StockError('Produk tidak ditemukan.')
    }

    const delta = roundQty(payload.deltaQty)
    const newStock = roundQty(prod.stock + delta)

    await database.products.update(payload.productId, {
      stock: newStock,
      updatedAt: now,
    })

    const movement: StockMovement = {
      productId: payload.productId,
      date: now,
      type: 'adjustment',
      qtyBase: delta,
      stockAfter: newStock,
      costPerBase: prod.costPrice,
      note: cleanReason,
    }

    const movId = (await database.stockMovements.add(movement)) as number
    movement.id = movId

    return movement
  })
}

export interface StockMovementWithProduct extends StockMovement {
  productName: string
  baseUnit: string
}

export async function getStockMovements(
  database: PosDB,
  options?: { productId?: number; limit?: number },
): Promise<StockMovementWithProduct[]> {
  const limit = options?.limit ?? 100

  let movements: StockMovement[]
  if (options?.productId) {
    movements = await database.stockMovements
      .where('productId')
      .equals(options.productId)
      .reverse()
      .limit(limit)
      .toArray()
  } else {
    movements = await database.stockMovements
      .orderBy('id')
      .reverse()
      .limit(limit)
      .toArray()
  }

  // Lengkapi dengan nama produk
  const productCache = new Map<number, Product>()
  const result: StockMovementWithProduct[] = []

  for (const m of movements) {
    let prod = productCache.get(m.productId)
    if (!prod) {
      const fetched = await database.products.get(m.productId)
      if (fetched) {
        prod = fetched
        productCache.set(m.productId, fetched)
      }
    }

    result.push({
      ...m,
      productName: prod ? prod.name : `Produk #${m.productId}`,
      baseUnit: prod ? prod.baseUnit : 'pcs',
    })
  }

  return result
}

export async function getLowStockProducts(database: PosDB): Promise<Product[]> {
  const allProducts = await database.products
    .filter((p) => p.active && p.stock <= p.minStock)
    .toArray()

  allProducts.sort((a, b) => a.stock - a.minStock - (b.stock - b.minStock))
  return allProducts
}

export interface StockOpnameDetail {
  opname: StockOpname
  items: Array<StockOpnameItem & { productName: string; baseUnit: string }>
}

export async function getStockOpnameDetail(
  database: PosDB,
  opnameId: number,
): Promise<StockOpnameDetail | undefined> {
  const opname = await database.stockOpnames.get(opnameId)
  if (!opname) return undefined

  const items = await database.stockOpnameItems
    .where('opnameId')
    .equals(opnameId)
    .toArray()

  const itemsWithProduct = await Promise.all(
    items.map(async (item) => {
      const prod = await database.products.get(item.productId)
      return {
        ...item,
        productName: prod?.name || `Produk #${item.productId}`,
        baseUnit: prod?.baseUnit || 'pcs',
      }
    }),
  )

  return {
    opname,
    items: itemsWithProduct,
  }
}

export async function getRecentStockOpnames(
  database: PosDB,
  limit = 20,
): Promise<Array<StockOpname & { itemCount: number; totalDiff: number }>> {
  const opnames = await database.stockOpnames
    .orderBy('id')
    .reverse()
    .limit(limit)
    .toArray()

  const result: Array<StockOpname & { itemCount: number; totalDiff: number }> = []

  for (const op of opnames) {
    const items = await database.stockOpnameItems
      .where('opnameId')
      .equals(op.id!)
      .toArray()

    const totalDiff = items.reduce((sum, i) => sum + Math.abs(i.diff), 0)

    result.push({
      ...op,
      itemCount: items.length,
      totalDiff,
    })
  }

  return result
}
