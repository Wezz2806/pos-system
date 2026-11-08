import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import { saveProduct } from './products'
import { saveSupplier, recordSupplierPayment } from './suppliers'
import { savePurchase, voidPurchase, getPurchaseDetail, PurchaseError } from './purchases'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`purchases-test-${n++}`)
})

describe('savePurchase & Moving Average HPP', () => {
  it('menambah stok dan menghitung HPP moving average secara tepat', async () => {
    // Produk awal: stok 10 pcs, HPP 1.000
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Indomie Goreng',
      units: [{ ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 3500 }],
    })
    const units = await db.productUnits.where('productId').equals(prodId).toArray()

    // Beli pertama: 10 pcs @ 1.000
    await savePurchase(db, {
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Indomie Goreng',
          unitName: 'pcs',
          conversion: 1,
          qty: 10,
          unitCost: 1000,
        },
      ],
      paidAmount: 10000,
    })

    const prodAfter1 = await db.products.get(prodId)
    expect(prodAfter1?.stock).toBe(10)
    expect(prodAfter1?.costPrice).toBe(1000)

    // Beli kedua: 10 pcs @ 1.200 -> HPP baru = (10*1000 + 10*1200) / 20 = 1.100
    await savePurchase(db, {
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Indomie Goreng',
          unitName: 'pcs',
          conversion: 1,
          qty: 10,
          unitCost: 1200,
        },
      ],
      paidAmount: 12000,
    })

    const prodAfter2 = await db.products.get(prodId)
    expect(prodAfter2?.stock).toBe(20)
    expect(prodAfter2?.costPrice).toBe(1100)
  })

  it('mendukung pembelian multi-satuan dengan konversi', async () => {
    // 1 dus = 40 pcs
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Mie Instan Dus',
      units: [
        { ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 3500 },
        { ...emptyUnit(false), name: 'dus', conversion: 40, isBase: false, priceRetail: 130000 },
      ],
    })
    const dusUnit = await db.productUnits.where({ productId: prodId, name: 'dus' }).first()

    // Beli 2 dus @ 100.000 per dus -> total 80 pcs, costPerBase = 100.000 / 40 = 2.500
    await savePurchase(db, {
      items: [
        {
          productId: prodId,
          productUnitId: dusUnit!.id!,
          productName: 'Mie Instan Dus',
          unitName: 'dus',
          conversion: 40,
          qty: 2,
          unitCost: 100000,
        },
      ],
      paidAmount: 200000,
    })

    const prod = await db.products.get(prodId)
    expect(prod?.stock).toBe(80)
    expect(prod?.costPrice).toBe(2500)
  })

  it('mencatat hutang ke supplier dan arus kas keluar', async () => {
    const supId = await saveSupplier(db, { name: 'Agen Grosir Jaya' })

    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Gula Pasir 1kg',
      units: [{ ...emptyUnit(true), name: 'kg', conversion: 1, isBase: true, priceRetail: 18000 }],
    })
    const units = await db.productUnits.where('productId').equals(prodId).toArray()

    // Beli 50 kg @ 15.000 = 750.000. Bayar 250.000, hutang 500.000
    const purchase = await savePurchase(db, {
      supplierId: supId,
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Gula Pasir 1kg',
          unitName: 'kg',
          conversion: 1,
          qty: 50,
          unitCost: 15000,
        },
      ],
      paidAmount: 250000,
      paymentMethod: 'cash',
    })

    expect(purchase.total).toBe(750000)
    expect(purchase.paidAmount).toBe(250000)
    expect(purchase.debtRemaining).toBe(500000)

    // Saldo hutang supplier
    const sup = await db.suppliers.get(supId)
    expect(sup?.balance).toBe(500000)

    // Kas keluar
    const ledger = await db.cashLedger.where('type').equals('purchase').first()
    expect(ledger?.amount).toBe(-250000)
  })

  it('menolak hutang jika supplier tidak dipilih', async () => {
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Kopi',
      units: [{ ...emptyUnit(true), name: 'sachet', conversion: 1, isBase: true, priceRetail: 2000 }],
    })
    const units = await db.productUnits.where('productId').equals(prodId).toArray()

    await expect(
      savePurchase(db, {
        items: [
          {
            productId: prodId,
            productUnitId: units[0].id!,
            productName: 'Kopi',
            unitName: 'sachet',
            conversion: 1,
            qty: 10,
            unitCost: 1500,
          },
        ],
        paidAmount: 5000, // sisa 10.000 tempo tapi tanpa supplier
      }),
    ).rejects.toBeInstanceOf(PurchaseError)
  })
})

describe('voidPurchase', () => {
  it('berhasil membatalkan pembelian dan membalikkan stok serta saldo hutang', async () => {
    const supId = await saveSupplier(db, { name: 'Supplier Telur' })
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Telur Ayam 1kg',
      units: [{ ...emptyUnit(true), name: 'kg', conversion: 1, isBase: true, priceRetail: 28000 }],
    })
    const units = await db.productUnits.where('productId').equals(prodId).toArray()

    const p = await savePurchase(db, {
      supplierId: supId,
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Telur Ayam 1kg',
          unitName: 'kg',
          conversion: 1,
          qty: 20,
          unitCost: 25000,
        },
      ],
      paidAmount: 200000,
    })

    // Stok awal 20
    expect((await db.products.get(prodId))?.stock).toBe(20)

    // Batal pembelian
    await voidPurchase(db, p.id!, 'Barang rusak semua saat pengiriman')

    // Stok kembali ke 0
    expect((await db.products.get(prodId))?.stock).toBe(0)

    // Saldo supplier kembali 0
    const sup = await db.suppliers.get(supId)
    expect(sup?.balance).toBe(0)

    // Kas masuk pembalikan
    const voidCash = await db.cashLedger.where('type').equals('purchase_void').first()
    expect(voidCash?.amount).toBe(200000)

    // Cek detail
    const detail = await getPurchaseDetail(db, p.id!)
    expect(detail?.purchase.status).toBe('void')
  })

  it('menolak void jika sudah ada pembayaran hutang tercatat', async () => {
    const supId = await saveSupplier(db, { name: 'Supplier Susu' })
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Susu UHT',
      units: [{ ...emptyUnit(true), name: 'ktk', conversion: 1, isBase: true, priceRetail: 6000 }],
    })
    const units = await db.productUnits.where('productId').equals(prodId).toArray()

    const p = await savePurchase(db, {
      supplierId: supId,
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Susu UHT',
          unitName: 'ktk',
          conversion: 1,
          qty: 10,
          unitCost: 4500,
        },
      ],
      paidAmount: 0,
    })

    // Bayar hutang sebagian
    await recordSupplierPayment(db, {
      supplierId: supId,
      purchaseId: p.id!,
      amount: 20000,
      method: 'cash',
    })

    // Coba void
    await expect(voidPurchase(db, p.id!, 'Batal')).rejects.toBeInstanceOf(PurchaseError)
  })
})
