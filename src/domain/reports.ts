import type { Rupiah } from '../db/types'

export interface StockValueItem {
  stock: number
  costPrice: number
  /** Harga satuan (retail) untuk satuan dasar */
  retailPrice: Rupiah
}

export interface StockValue {
  /** Nilai stok pada harga modal (dipakai di total aset) */
  cost: Rupiah
  /** Nilai stok pada harga jual satuan (batas atas) */
  retail: Rupiah
  /** retail - cost */
  potentialProfit: Rupiah
}

/** Stok negatif dihitung 0 agar aset tidak tertekan. */
export function computeStockValue(items: StockValueItem[]): StockValue {
  let cost = 0
  let retail = 0
  for (const it of items) {
    const stock = Math.max(it.stock, 0)
    cost += stock * it.costPrice
    retail += stock * it.retailPrice
  }
  cost = Math.round(cost)
  retail = Math.round(retail)
  return { cost, retail, potentialProfit: retail - cost }
}

export interface AssetInput {
  stockValueCost: Rupiah
  cash: Rupiah
  /** Piutang bon pelanggan */
  receivables: Rupiah
  /** Hutang ke supplier */
  payables: Rupiah
}

export interface AssetSummary {
  /** Nilai stok + kas + piutang */
  totalAssets: Rupiah
  payables: Rupiah
  /** Total aset - hutang */
  netWorth: Rupiah
}

export function computeAssets(input: AssetInput): AssetSummary {
  const totalAssets = input.stockValueCost + input.cash + input.receivables
  return {
    totalAssets,
    payables: input.payables,
    netWorth: totalAssets - input.payables,
  }
}

/** Laba bersih = laba kotor - biaya operasional - kerugian barang (kadaluarsa/rusak). */
export function computeNetProfit(
  grossProfit: Rupiah,
  expenses: Rupiah,
  writeOffLoss: Rupiah = 0,
): Rupiah {
  return grossProfit - expenses - writeOffLoss
}

/** Hitung ulang kas yang diharapkan saat tutup kas. */
export function expectedCash(openingCash: Rupiah, sessionLedgerAmounts: Rupiah[]): Rupiah {
  return openingCash + sessionLedgerAmounts.reduce((a, b) => a + b, 0)
}
