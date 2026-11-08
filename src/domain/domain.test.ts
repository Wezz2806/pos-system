import { describe, expect, it } from 'vitest'
import { formatNumber, formatQty, formatRupiah, parseRupiah } from './money'
import { effectiveTier, isBelowCost, resolveListPrice, suggestPrice } from './pricing'
import { costPerBaseFromPurchase, movingAverageCost, roundQty } from './costing'
import { checkDebtLimit, computeLine, computeSaleTotals } from './sales'
import { allocateFifo, allocateToSale } from './debt'
import { computeAssets, computeNetProfit, computeStockValue, expectedCash } from './reports'

describe('money', () => {
  it('memformat rupiah', () => {
    expect(formatRupiah(12500)).toBe('Rp 12.500')
    expect(formatRupiah(0)).toBe('Rp 0')
    expect(formatRupiah(1234567)).toBe('Rp 1.234.567')
  })
  it('memformat negatif', () => {
    expect(formatRupiah(-5000)).toBe('-Rp 5.000')
  })
  it('format angka dan qty', () => {
    expect(formatNumber(12500)).toBe('12.500')
    expect(formatQty(0.5)).toBe('0,5')
  })
  it('parse input', () => {
    expect(parseRupiah('Rp 12.500')).toBe(12500)
    expect(parseRupiah('12500')).toBe(12500)
    expect(parseRupiah('')).toBe(0)
    expect(parseRupiah('abc')).toBe(0)
  })
})

describe('pricing: tier + fallback', () => {
  const full = { priceRetail: 3500, priceSemi: 3300, priceWholesale: 3150 }
  const noWholesale = { priceRetail: 3500, priceSemi: 3300 }
  const retailOnly = { priceRetail: 3500 }

  it('memakai tier yang dipilih bila harganya ada', () => {
    expect(resolveListPrice(full, 'retail')).toBe(3500)
    expect(resolveListPrice(full, 'semi')).toBe(3300)
    expect(resolveListPrice(full, 'wholesale')).toBe(3150)
  })
  it('grosir kosong -> turun ke semi grosir', () => {
    expect(resolveListPrice(noWholesale, 'wholesale')).toBe(3300)
    expect(effectiveTier(noWholesale, 'wholesale')).toBe('semi')
  })
  it('semi dan grosir kosong -> turun ke satuan', () => {
    expect(resolveListPrice(retailOnly, 'wholesale')).toBe(3500)
    expect(resolveListPrice(retailOnly, 'semi')).toBe(3500)
    expect(effectiveTier(retailOnly, 'wholesale')).toBe('retail')
  })
  it('harga 0 dianggap belum diisi', () => {
    expect(resolveListPrice({ priceRetail: 3500, priceSemi: 0, priceWholesale: 0 }, 'wholesale')).toBe(3500)
  })
  it('peringatan rugi memakai konversi satuan', () => {
    // HPP 2900/pcs, dus = 40 pcs -> modal 116.000
    expect(isBelowCost(110000, 2900, 40)).toBe(true)
    expect(isBelowCost(124000, 2900, 40)).toBe(false)
    expect(isBelowCost(116000, 2900, 40)).toBe(false)
  })
  it('saran harga dari margin, dibulatkan ke atas', () => {
    expect(suggestPrice(2900, 20)).toBe(3500) // 3480 -> 3500
    expect(suggestPrice(2900, 20, 1)).toBe(3480)
  })
})

describe('costing: moving average', () => {
  it('menghitung rata-rata tertimbang', () => {
    // 10 pcs @1000 + 10 pcs @2000 -> 1500
    expect(movingAverageCost(10, 1000, 10, 2000)).toBe(1500)
  })
  it('stok nol -> HPP = harga masuk', () => {
    expect(movingAverageCost(0, 1000, 10, 2000)).toBe(2000)
  })
  it('stok negatif tidak ikut dihitung', () => {
    expect(movingAverageCost(-5, 1000, 10, 2000)).toBe(2000)
  })
  it('qty masuk 0 -> HPP tidak berubah', () => {
    expect(movingAverageCost(10, 1000, 0, 2000)).toBe(1000)
  })
  it('HPP per satuan dasar dari harga beli dus', () => {
    expect(costPerBaseFromPurchase(116000, 40)).toBe(2900)
  })
  it('membulatkan qty ke 3 desimal', () => {
    expect(roundQty(0.1 + 0.2)).toBe(0.3)
  })
})

describe('sales: total, bayar, bon', () => {
  const lines = [
    { qty: 2, conversion: 1, price: 3500, costPerBase: 2900 }, // 7000, hpp 5800
    { qty: 1, conversion: 40, price: 135000, costPerBase: 2900 }, // 135000, hpp 116000
  ]

  it('menghitung baris dengan konversi satuan', () => {
    const r = computeLine(lines[1])
    expect(r.qtyBase).toBe(40)
    expect(r.subtotal).toBe(135000)
    expect(r.cogs).toBe(116000)
    expect(r.profit).toBe(19000)
  })

  it('bayar tunai pas', () => {
    const t = computeSaleTotals({ lines, cashReceived: 142000 })
    expect(t.subtotal).toBe(142000)
    expect(t.total).toBe(142000)
    expect(t.paidAmount).toBe(142000)
    expect(t.changeGiven).toBe(0)
    expect(t.debtAmount).toBe(0)
    expect(t.cogs).toBe(121800)
    expect(t.profit).toBe(20200)
  })
  it('bayar lebih -> ada kembalian', () => {
    const t = computeSaleTotals({ lines, cashReceived: 150000 })
    expect(t.paidAmount).toBe(142000)
    expect(t.changeGiven).toBe(8000)
    expect(t.debtAmount).toBe(0)
  })
  it('bayar sebagian -> sisa jadi bon', () => {
    const t = computeSaleTotals({ lines, cashReceived: 100000 })
    expect(t.paidAmount).toBe(100000)
    expect(t.debtAmount).toBe(42000)
    expect(t.changeGiven).toBe(0)
  })
  it('bon penuh', () => {
    const t = computeSaleTotals({ lines, cashReceived: 0 })
    expect(t.paidAmount).toBe(0)
    expect(t.debtAmount).toBe(142000)
  })
  it('diskon mengurangi total dan laba', () => {
    const t = computeSaleTotals({ lines, discount: 2000, cashReceived: 140000 })
    expect(t.total).toBe(140000)
    expect(t.profit).toBe(18200)
    expect(t.debtAmount).toBe(0)
  })
  it('diskon tidak melebihi subtotal', () => {
    const t = computeSaleTotals({ lines, discount: 999999, cashReceived: 0 })
    expect(t.total).toBe(0)
  })
  it('harga khusus dengan qty pecahan', () => {
    const r = computeLine({ qty: 0.5, conversion: 1, price: 18000, costPerBase: 15500 })
    expect(r.subtotal).toBe(9000)
    expect(r.cogs).toBe(7750)
    expect(r.profit).toBe(1250)
  })

  it('limit bon', () => {
    expect(checkDebtLimit(300000, 500000, 150000)).toEqual({ ok: true, exceededBy: 0 })
    expect(checkDebtLimit(300000, 500000, 250000)).toEqual({ ok: false, exceededBy: 50000 })
    expect(checkDebtLimit(300000, undefined, 9999999)).toEqual({ ok: true, exceededBy: 0 })
    expect(checkDebtLimit(900000, 500000, 0)).toEqual({ ok: true, exceededBy: 0 })
  })
})

describe('debt: alokasi pembayaran bon', () => {
  const debts = [
    { saleId: 3, date: '2026-10-12T08:00:00Z', debtRemaining: 30000 },
    { saleId: 1, date: '2026-10-10T08:00:00Z', debtRemaining: 50000 },
    { saleId: 2, date: '2026-10-11T08:00:00Z', debtRemaining: 0 },
  ]
  it('FIFO: nota tertua dulu, lewati yang lunas', () => {
    const r = allocateFifo(60000, debts)
    expect(r.allocations).toEqual([
      { saleId: 1, amount: 50000 },
      { saleId: 3, amount: 10000 },
    ])
    expect(r.unallocated).toBe(0)
  })
  it('nominal melebihi total bon -> sisa tidak teralokasi', () => {
    const r = allocateFifo(100000, debts)
    expect(r.allocations.reduce((a, b) => a + b.amount, 0)).toBe(80000)
    expect(r.unallocated).toBe(20000)
  })
  it('alokasi ke nota tertentu dibatasi sisa bon', () => {
    const r = allocateToSale(70000, debts[1])
    expect(r.allocations).toEqual([{ saleId: 1, amount: 50000 }])
    expect(r.unallocated).toBe(20000)
  })
})

describe('reports: nilai stok, aset, laba', () => {
  it('nilai stok modal dan harga jual, stok negatif dihitung 0', () => {
    const v = computeStockValue([
      { stock: 100, costPrice: 2900, retailPrice: 3500 }, // 290.000 / 350.000
      { stock: 10, costPrice: 15500, retailPrice: 18000 }, // 155.000 / 180.000
      { stock: -5, costPrice: 1000, retailPrice: 1500 }, // diabaikan
    ])
    expect(v.cost).toBe(445000)
    expect(v.retail).toBe(530000)
    expect(v.potentialProfit).toBe(85000)
  })
  it('total aset dan kekayaan bersih', () => {
    const a = computeAssets({ stockValueCost: 445000, cash: 300000, receivables: 100000, payables: 150000 })
    expect(a.totalAssets).toBe(845000)
    expect(a.netWorth).toBe(695000)
  })
  it('laba bersih', () => {
    expect(computeNetProfit(200000, 50000)).toBe(150000)
  })
  it('kas yang diharapkan', () => {
    expect(expectedCash(100000, [50000, -20000, 30000])).toBe(160000)
  })
})
