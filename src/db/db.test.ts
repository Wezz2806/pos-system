import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from './db'
import { nextDocNumber } from './counters'
import { seedDemoData } from './seed'
import { dayKey } from '../domain/date'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`test-db-${n++}`)
})

describe('nextDocNumber', () => {
  it('berurutan per hari dan prefiks', async () => {
    const d = new Date(2026, 9, 15, 10, 0, 0)
    expect(await nextDocNumber(db, 'INV', d)).toBe('INV-20261015-0001')
    expect(await nextDocNumber(db, 'INV', d)).toBe('INV-20261015-0002')
    expect(await nextDocNumber(db, 'PO', d)).toBe('PO-20261015-0001')
  })
  it('reset di hari berikutnya', async () => {
    await nextDocNumber(db, 'INV', new Date(2026, 9, 15))
    expect(await nextDocNumber(db, 'INV', new Date(2026, 9, 16))).toBe('INV-20261016-0001')
  })
  it('tetap unik saat dipanggil bersamaan', async () => {
    const d = new Date(2026, 9, 15)
    const all = await Promise.all(Array.from({ length: 10 }, () => nextDocNumber(db, 'INV', d)))
    expect(new Set(all).size).toBe(10)
  })
  it('dayKey memakai tanggal lokal', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('20260105')
  })
})

describe('skema database', () => {
  it('invoiceNo unik', async () => {
    const base = {
      date: '2026-10-15T00:00:00Z',
      priceTier: 'retail' as const,
      subtotal: 0, discount: 0, total: 0, paidAmount: 0, cashReceived: 0,
      changeGiven: 0, debtAmount: 0, debtRemaining: 0,
      paymentMethod: 'cash' as const, cogs: 0, profit: 0, status: 'completed' as const,
    }
    await db.sales.add({ ...base, invoiceNo: 'INV-1' })
    await expect(db.sales.add({ ...base, invoiceNo: 'INV-1' })).rejects.toBeTruthy()
  })
  it('barcode unik (primary key)', async () => {
    await db.barcodes.add({ code: '123', productUnitId: 1, productId: 1 })
    await expect(db.barcodes.add({ code: '123', productUnitId: 2, productId: 2 })).rejects.toBeTruthy()
  })
})

describe('seedDemoData', () => {
  it('mengisi produk, satuan, barcode, dan stok awal', async () => {
    expect(await seedDemoData(db)).toBe(true)
    const products = await db.products.toArray()
    expect(products.length).toBeGreaterThan(0)
    expect(await db.productUnits.count()).toBeGreaterThan(products.length)
    const indomie = await db.barcodes.get('089686010947')
    expect(indomie).toBeTruthy()
  })
  it('invarian: stok produk = jumlah stockMovements', async () => {
    await seedDemoData(db)
    for (const p of await db.products.toArray()) {
      const moves = await db.stockMovements.where('productId').equals(p.id!).toArray()
      expect(moves.reduce((a, m) => a + m.qtyBase, 0)).toBe(p.stock)
    }
  })
  it('tidak mengisi ulang jika sudah ada produk', async () => {
    await seedDemoData(db)
    const count = await db.products.count()
    expect(await seedDemoData(db)).toBe(false)
    expect(await db.products.count()).toBe(count)
  })
})
