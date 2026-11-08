import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import { saveProduct } from './products'
import { saveSale } from './sales'
import { saveExpense } from './finances'
import { saveSupplier } from './suppliers'
import { saveCustomer } from './customers'
import { savePurchase } from './purchases'
import {
  getAssetReport,
  getProfitLossReport,
  getPurchasesByCustomer,
  getPurchasesBySupplier,
  getSalesTrend,
  getTopSellingProducts,
} from './reports'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`reports-test-${n++}`)
})

describe('getAssetReport', () => {
  it('menghitung total nominal nilai modal stok, piutang, hutang, dan kekayaan bersih', async () => {
    // 1. Tambah produk: 20 bks @ HPP 2.000, harga jual eceran 3.000
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Kopi Kapal Api',
      costPrice: 2000,
      stock: 20,
      units: [{ ...emptyUnit(true), name: 'bks', conversion: 1, isBase: true, priceRetail: 3000 }],
    })
    expect(prodId).toBeDefined()

    // 2. Piutang bon pelanggan 50.000
    const custId = await saveCustomer(db, { name: 'Pelanggan Bon' })
    await db.customers.update(custId, { balance: 50000 })

    // 3. Hutang ke supplier 30.000
    const supId = await saveSupplier(db, { name: 'Supplier Kopi' })
    await db.suppliers.update(supId, { balance: 30000 })

    // 4. Kas di laci kasir +100.000
    await db.cashLedger.add({
      date: '2026-10-15T08:00:00Z',
      type: 'opening',
      amount: 100000,
      note: 'Modal kasir',
    })

    const report = await getAssetReport(db)

    // Nilai modal stok = 20 * 2.000 = 40.000
    expect(report.stock.cost).toBe(40000)
    // Nilai jual eceran stok = 20 * 3.000 = 60.000
    expect(report.stock.retail).toBe(60000)
    // Potensi laba di stok = 20.000
    expect(report.stock.potentialProfit).toBe(20000)

    // Kas = 100.000
    expect(report.cashInDrawer).toBe(100000)
    // Piutang = 50.000
    expect(report.receivables).toBe(50000)
    // Hutang = 30.000
    expect(report.payables).toBe(30000)

    // Total Aset = Stok (40.000) + Kas (100.000) + Piutang (50.000) = 190.000
    expect(report.assets.totalAssets).toBe(190000)
    // Kekayaan Bersih (Net Worth) = 190.000 - 30.000 = 160.000
    expect(report.assets.netWorth).toBe(160000)
  })
})

describe('getProfitLossReport & getTopSellingProducts', () => {
  it('menghitung laba kotor, beban operasional, dan laba bersih secara akurat', async () => {
    // 1. Buat produk: Indomie HPP 2.000, harga jual 3.500 (laba per bungkus 1.500)
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Indomie Goreng',
      costPrice: 2000,
      stock: 50,
      units: [{ ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 3500 }],
    })
    const units = await db.productUnits.where('productId').equals(prodId).toArray()

    // 2. Transaksi jual 10 bungkus = 35.000 (HPP 20.000, laba kotor 15.000)
    await saveSale(db, {
      priceTier: 'retail',
      discount: 0,
      cashReceived: 50000,
      paymentMethod: 'cash',
      items: [
        {
          productId: prodId,
          productUnitId: units[0].id!,
          productName: 'Indomie Goreng',
          unitName: 'pcs',
          conversion: 1,
          qty: 10,
          listPrice: 3500,
          price: 3500,
          isCustomPrice: false,
          costPerBase: 2000,
        },
      ],
    })

    // 3. Catat biaya operasional: kantong kresek 5.000
    await saveExpense(db, {
      category: 'Plastik & Kemasan',
      amount: 5000,
      note: 'Kresek belanja',
    })

    const pl = await getProfitLossReport(db)
    expect(pl.revenueNet).toBe(35000)
    expect(pl.cogs).toBe(20000)
    expect(pl.grossProfit).toBe(15000)
    expect(pl.expenses).toBe(5000)
    // Laba bersih = 15.000 - 5.000 = 10.000
    expect(pl.netProfit).toBe(10000)

    // Cek produk terlaris
    const top = await getTopSellingProducts(db)
    expect(top.length).toBe(1)
    expect(top[0].productName).toBe('Indomie Goreng')
    expect(top[0].qtySold).toBe(10)
    expect(top[0].grossProfit).toBe(15000)
  })
})

describe('data grafik', () => {
  async function seed() {
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Gula 1kg',
      costPrice: 12000,
      stock: 100,
      units: [{ ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 15000 }],
    })
    const unit = (await db.productUnits.where('productId').equals(prodId).toArray())[0]
    const sell = (qty: number, customerId?: number) =>
      saveSale(db, {
        priceTier: 'retail',
        discount: 0,
        cashReceived: 15000 * qty,
        paymentMethod: 'cash',
        customerId,
        items: [
          {
            productId: prodId,
            productUnitId: unit.id!,
            productName: 'Gula 1kg',
            unitName: 'pcs',
            conversion: 1,
            qty,
            listPrice: 15000,
            price: 15000,
            isCustomPrice: false,
            costPerBase: 12000,
          },
        ],
      })
    return { prodId, unit, sell }
  }

  it('getPurchasesByCustomer hanya menghitung pelanggan terdaftar dan mengurutkan terbesar', async () => {
    const { sell } = await seed()
    const a = await saveCustomer(db, { name: 'Bu Ani' })
    const b = await saveCustomer(db, { name: 'Pak Budi' })
    await sell(1, a)
    await sell(3, b)
    await sell(2, b)
    await sell(5) // tanpa pelanggan: diabaikan

    const r = await getPurchasesByCustomer(db)
    expect(r.count).toBe(3)
    expect(r.totalMemberSales).toBe(15000 + 75000)
    expect(r.byCustomer.map((c) => c.customerName)).toEqual(['Pak Budi', 'Bu Ani'])
    expect(r.byCustomer[0].total).toBe(75000)
    expect(r.byCustomer[0].count).toBe(2)
    expect(r.byCustomer[0].averageBasket).toBe(37500)
  })

  it('getSalesTrend mengelompokkan per hari, minggu, dan bulan (omzet & laba)', async () => {
    const { sell } = await seed()
    await sell(1)
    await sell(2)
    const trend = await getSalesTrend(db)
    expect(trend).toHaveLength(1)
    expect(trend[0].value).toBe(45000)
    expect(trend[0].secondary).toBe(9000)
    expect(trend[0].count).toBe(2)

    const weekly = await getSalesTrend(db, undefined, 'week')
    expect(weekly).toHaveLength(1)
    expect(weekly[0].value).toBe(45000)

    const monthly = await getSalesTrend(db, undefined, 'month')
    expect(monthly).toHaveLength(1)
    expect(monthly[0].value).toBe(45000)
  })

  it('getPurchasesBySupplier menjumlah faktur completed per supplier', async () => {
    const { prodId, unit } = await seed()
    const s1 = await saveSupplier(db, { name: 'PT Gula' })
    const s2 = await saveSupplier(db, { name: 'CV Beras' })
    const buy = (supplierId: number, qty: number) =>
      savePurchase(db, {
        supplierId,
        paidAmount: 0,
        items: [
          {
            productId: prodId,
            productUnitId: unit.id!,
            productName: 'Gula 1kg',
            unitName: 'pcs',
            conversion: 1,
            qty,
            unitCost: 12000,
          },
        ],
      })
    await buy(s1, 10)
    await buy(s2, 2)
    await buy(s1, 5)

    const r = await getPurchasesBySupplier(db)
    expect(r.count).toBe(3)
    expect(r.totalPurchases).toBe(17 * 12000)
    expect(r.bySupplier[0].supplierName).toBe('PT Gula')
    expect(r.bySupplier[0].total).toBe(15 * 12000)
    expect(r.bySupplier[0].count).toBe(2)
    expect(r.trend.reduce((a, p) => a + p.value, 0)).toBe(17 * 12000)
  })
})
