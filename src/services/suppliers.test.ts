import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import {
  saveSupplier,
  getSupplierDetail,
  recordSupplierPayment,
  SupplierError,
} from './suppliers'
import { savePurchase } from './purchases'
import { saveProduct } from './products'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`suppliers-test-${n++}`)
})

describe('saveSupplier', () => {
  it('berhasil menambah supplier baru', async () => {
    const id = await saveSupplier(db, {
      name: 'CV Sumber Makmur',
      phone: '081234567890',
      address: 'Jl. Pasar Baru No. 12',
    })
    expect(id).toBeDefined()

    const s = await db.suppliers.get(id)
    expect(s?.name).toBe('CV Sumber Makmur')
    expect(s?.balance).toBe(0)
    expect(s?.active).toBe(true)
  })

  it('menolak nama supplier duplikat', async () => {
    await saveSupplier(db, { name: 'PT Indofood' })
    await expect(saveSupplier(db, { name: 'pt indofood' })).rejects.toBeInstanceOf(SupplierError)
  })
})

describe('recordSupplierPayment', () => {
  it('berhasil melunasi hutang supplier secara FIFO dan mencatat cash ledger', async () => {
    const supId = await saveSupplier(db, { name: 'Supplier Sembako' })

    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Minyak Goreng 1L',
      units: [{ ...emptyUnit(true), name: 'btl', conversion: 1, isBase: true, priceRetail: 20000 }],
    })
    const units = await db.productUnits.where('productId').equals(prodId).toArray()

    // Faktur 1: Total 100.000, bayar 20.000, hutang 80.000
    const p1 = await savePurchase(db, {
      refNo: 'NOTA-001',
      date: '2026-10-01T08:00:00Z',
      supplierId: supId,
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Minyak Goreng 1L',
          unitName: 'btl',
          conversion: 1,
          qty: 10,
          unitCost: 10000,
        },
      ],
      paidAmount: 20000,
    })

    // Faktur 2: Total 150.000, bayar 50.000, hutang 100.000
    const p2 = await savePurchase(db, {
      refNo: 'NOTA-002',
      date: '2026-10-02T08:00:00Z',
      supplierId: supId,
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Minyak Goreng 1L',
          unitName: 'btl',
          conversion: 1,
          qty: 15,
          unitCost: 10000,
        },
      ],
      paidAmount: 50000,
    })

    // Total hutang supplier = 80.000 + 100.000 = 180.000
    const supBefore = await db.suppliers.get(supId)
    expect(supBefore?.balance).toBe(180000)

    // Bayar hutang 120.000 secara FIFO (melunasi NOTA-001 80.000 + cicil NOTA-002 40.000)
    const payResult = await recordSupplierPayment(db, {
      supplierId: supId,
      amount: 120000,
      method: 'cash',
      note: 'Cicilan mingguan',
    })

    expect(payResult.allocatedTotal).toBe(120000)

    // Cek status faktur setelah bayar
    const p1After = await db.purchases.get(p1.id!)
    expect(p1After?.debtRemaining).toBe(0)

    const p2After = await db.purchases.get(p2.id!)
    expect(p2After?.debtRemaining).toBe(60000) // 100.000 - 40.000

    // Sisa hutang supplier = 60.000
    const supAfter = await db.suppliers.get(supId)
    expect(supAfter?.balance).toBe(60000)

    // Cek cash ledger: arus kas keluar bertanda negatif (-120.000)
    const ledger = await db.cashLedger.where('type').equals('supplier_payment').toArray()
    expect(ledger.length).toBe(1)
    expect(ledger[0].amount).toBe(-120000)

    // Cek detail supplier
    const detail = await getSupplierDetail(db, supId)
    expect(detail?.openPurchases.length).toBe(1)
    expect(detail?.openPurchases[0].id).toBe(p2.id)
    expect(detail?.payments.length).toBe(2) // 2 alokasi di faktur 1 dan faktur 2
  })
})
