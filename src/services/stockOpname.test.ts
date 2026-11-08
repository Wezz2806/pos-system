import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import { saveProduct } from './products'
import {
  saveStockOpname,
  adjustStock,
  getStockMovements,
  getLowStockProducts,
  getStockOpnameDetail,
} from './stockOpname'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`stock-test-${n++}`)
})

describe('saveStockOpname', () => {
  it('menyesuaikan stok sistem dengan stok fisik aktual dan mencatat selisih', async () => {
    const prodId1 = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Kopi Kapal Api',
      units: [{ ...emptyUnit(true), name: 'bks', conversion: 1, isBase: true, priceRetail: 2000 }],
    })
    const prodId2 = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Sabun Mandi',
      units: [{ ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 4000 }],
    })

    // Set stok awal
    await db.products.update(prodId1, { stock: 10, costPrice: 1500 })
    await db.products.update(prodId2, { stock: 5, costPrice: 3000 })

    // Opname: Kopi aktual 8 (selisih -2), Sabun aktual 6 (selisih +1)
    const op = await saveStockOpname(db, {
      note: 'Opname Bulanan Toko',
      items: [
        { productId: prodId1, actualQty: 8 },
        { productId: prodId2, actualQty: 6 },
      ],
    })

    expect(op.id).toBeDefined()

    // Cek stok baru
    expect((await db.products.get(prodId1))?.stock).toBe(8)
    expect((await db.products.get(prodId2))?.stock).toBe(6)

    // Cek detail opname
    const detail = await getStockOpnameDetail(db, op.id!)
    expect(detail?.items.length).toBe(2)

    const item1 = detail?.items.find((i) => i.productId === prodId1)
    expect(item1?.systemQty).toBe(10)
    expect(item1?.actualQty).toBe(8)
    expect(item1?.diff).toBe(-2)

    const item2 = detail?.items.find((i) => i.productId === prodId2)
    expect(item2?.systemQty).toBe(5)
    expect(item2?.actualQty).toBe(6)
    expect(item2?.diff).toBe(1)

    // Cek mutasi kartu stok
    const movements = await db.stockMovements.where('type').equals('opname').toArray()
    expect(movements.length).toBe(2)
  })
})

describe('adjustStock', () => {
  it('melakukan penyesuaian cepat kuantitas stok produk dengan alasan', async () => {
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Biskuit Roma',
      units: [{ ...emptyUnit(true), name: 'bks', conversion: 1, isBase: true, priceRetail: 8000 }],
    })
    await db.products.update(prodId, { stock: 20 })

    // Barang rusak / kadaluarsa: kurangi 3
    const mov = await adjustStock(db, {
      productId: prodId,
      deltaQty: -3,
      reason: 'Bungkus bocor / dimakan tikus',
    })

    expect(mov.stockAfter).toBe(17)
    expect((await db.products.get(prodId))?.stock).toBe(17)

    const list = await getStockMovements(db, { productId: prodId })
    expect(list.length).toBeGreaterThanOrEqual(1)
    expect(list[0].note).toBe('Bungkus bocor / dimakan tikus')
    expect(list[0].productName).toBe('Biskuit Roma')
  })
})

describe('getLowStockProducts', () => {
  it('mendeteksi produk yang stoknya di bawah atau sama dengan batas minimum', async () => {
    const p1 = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Beras Ramos 5kg',
      minStock: 5,
      units: [{ ...emptyUnit(true), name: 'sak', conversion: 1, isBase: true, priceRetail: 70000 }],
    })
    const p2 = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Gula 1kg',
      minStock: 10,
      units: [{ ...emptyUnit(true), name: 'kg', conversion: 1, isBase: true, priceRetail: 17000 }],
    })

    await db.products.update(p1, { stock: 3 }) // 3 <= 5 -> low stock
    await db.products.update(p2, { stock: 25 }) // 25 > 10 -> ok

    const low = await getLowStockProducts(db)
    expect(low.length).toBe(1)
    expect(low[0].id).toBe(p1)
  })
})
