import type { PosDB } from '../db/db'
import type {
  ISODate,
  StockWriteOff,
  StockWriteOffItem,
  WriteOffReason,
} from '../db/types'
import { nextDocNumber } from '../db/counters'
import { nowISO } from '../domain/date'
import { roundQty } from '../domain/costing'

export const WRITE_OFF_REASON_LABELS: Record<WriteOffReason, string> = {
  expired: 'Kadaluarsa',
  damaged: 'Rusak',
  lost: 'Hilang',
  other: 'Lainnya',
}

export class WriteOffError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WriteOffError'
  }
}

export interface WriteOffItemDraft {
  productId: number
  qtyBase: number
}

export interface CreateWriteOffPayload {
  reason: WriteOffReason
  note?: string
  items: WriteOffItemDraft[]
  date?: ISODate
}

/**
 * Keluarkan barang dari toko (retur manual: kadaluarsa/rusak/hilang).
 * Stok berkurang, kerugian = qty x HPP. TIDAK menulis cashLedger (tidak ada pendapatan).
 */
export async function createWriteOff(
  database: PosDB,
  payload: CreateWriteOffPayload,
): Promise<StockWriteOff> {
  if (!payload.items || payload.items.length === 0) {
    throw new WriteOffError('Pilih minimal satu barang yang akan dikeluarkan.')
  }

  // Gabungkan produk yang sama agar validasi stok akurat
  const merged = new Map<number, number>()
  for (const it of payload.items) {
    if (!(it.qtyBase > 0)) {
      throw new WriteOffError('Jumlah barang harus lebih dari 0.')
    }
    merged.set(it.productId, roundQty((merged.get(it.productId) ?? 0) + it.qtyBase))
  }

  const date = payload.date ?? nowISO()
  const docNo = await nextDocNumber(database, 'RTR')

  return database.transaction(
    'rw',
    [
      database.stockWriteOffs,
      database.stockWriteOffItems,
      database.products,
      database.stockMovements,
    ],
    async () => {
      const lines: Omit<StockWriteOffItem, 'writeOffId'>[] = []
      for (const [productId, qty] of merged) {
        const prod = await database.products.get(productId)
        if (!prod) throw new WriteOffError('Produk tidak ditemukan.')
        if (qty > prod.stock) {
          throw new WriteOffError(
            `Jumlah "${prod.name}" (${qty}) melebihi stok tersedia (${prod.stock} ${prod.baseUnit}).`,
          )
        }
        lines.push({
          productId,
          productName: prod.name,
          baseUnit: prod.baseUnit,
          qtyBase: qty,
          costPerBase: prod.costPrice,
          loss: Math.round(qty * prod.costPrice),
        })
      }

      const totalLoss = lines.reduce((sum, l) => sum + l.loss, 0)
      const record: StockWriteOff = {
        docNo,
        date,
        reason: payload.reason,
        note: payload.note?.trim() || undefined,
        totalLoss,
        status: 'completed',
      }
      const id = (await database.stockWriteOffs.add(record)) as number
      record.id = id

      for (const line of lines) {
        await database.stockWriteOffItems.add({ ...line, writeOffId: id })
        const prod = (await database.products.get(line.productId))!
        const stockAfter = roundQty(prod.stock - line.qtyBase)
        await database.products.update(line.productId, { stock: stockAfter, updatedAt: date })
        await database.stockMovements.add({
          productId: line.productId,
          date,
          type: 'write_off',
          qtyBase: -line.qtyBase,
          stockAfter,
          costPerBase: line.costPerBase,
          refType: 'write_off',
          refId: id,
          note: `Retur ${WRITE_OFF_REASON_LABELS[payload.reason]} (${docNo})`,
        })
      }

      return record
    },
  )
}

/** Batalkan dokumen retur (salah input): stok dikembalikan. */
export async function voidWriteOff(database: PosDB, writeOffId: number): Promise<void> {
  const now = nowISO()
  await database.transaction(
    'rw',
    [
      database.stockWriteOffs,
      database.stockWriteOffItems,
      database.products,
      database.stockMovements,
    ],
    async () => {
      const wo = await database.stockWriteOffs.get(writeOffId)
      if (!wo) throw new WriteOffError('Dokumen retur tidak ditemukan.')
      if (wo.status === 'void') throw new WriteOffError('Dokumen retur sudah dibatalkan.')

      const items = await database.stockWriteOffItems.where('writeOffId').equals(writeOffId).toArray()
      for (const it of items) {
        const prod = await database.products.get(it.productId)
        if (!prod) continue
        const stockAfter = roundQty(prod.stock + it.qtyBase)
        await database.products.update(it.productId, { stock: stockAfter, updatedAt: now })
        await database.stockMovements.add({
          productId: it.productId,
          date: now,
          type: 'write_off_void',
          qtyBase: it.qtyBase,
          stockAfter,
          costPerBase: it.costPerBase,
          refType: 'write_off',
          refId: writeOffId,
          note: `Batal retur ${wo.docNo}`,
        })
      }
      await database.stockWriteOffs.update(writeOffId, { status: 'void', voidAt: now })
    },
  )
}

export async function getWriteOffDetail(
  database: PosDB,
  writeOffId: number,
): Promise<{ writeOff: StockWriteOff; items: StockWriteOffItem[] } | undefined> {
  const writeOff = await database.stockWriteOffs.get(writeOffId)
  if (!writeOff) return undefined
  const items = await database.stockWriteOffItems.where('writeOffId').equals(writeOffId).toArray()
  return { writeOff, items }
}

