import type { PosDB } from '../db/db'
import type { ISODate, Rupiah } from '../db/types'
import {
  computeAssets,
  computeNetProfit,
  computeStockValue,
  type AssetSummary,
  type StockValue,
} from '../domain/reports'
import { startOfDayISO, endOfDayISO } from '../domain/date'

export interface AssetReport {
  stock: StockValue
  cashInDrawer: Rupiah
  receivables: Rupiah
  payables: Rupiah
  assets: AssetSummary
  activeProductCount: number
  totalStockQuantity: number
}

export async function getAssetReport(database: PosDB): Promise<AssetReport> {
  const products = await database.products.filter((p) => p.active).toArray()
  const allUnits = await database.productUnits.toArray()
  const baseUnits = allUnits.filter((u) => u.isBase)

  const unitMap = new Map<number, number>()
  for (const u of baseUnits) {
    unitMap.set(u.productId, u.priceRetail)
  }

  let totalStockQuantity = 0
  const stockItems = products.map((p) => {
    if (p.stock > 0) totalStockQuantity += p.stock
    const retailPrice = unitMap.get(p.id!) ?? 0
    return {
      stock: p.stock,
      costPrice: p.costPrice,
      retailPrice,
    }
  })

  const stock = computeStockValue(stockItems)

  // Saldo kas fisik dari cash ledger
  const ledgerEntries = await database.cashLedger.toArray()
  const rawCash = ledgerEntries.reduce((sum, entry) => sum + entry.amount, 0)
  const cashInDrawer = Math.max(0, rawCash)

  // Total piutang bon dari pelanggan
  const customers = await database.customers.filter((c) => c.active).toArray()
  const receivables = customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0)

  // Total hutang ke supplier
  const suppliers = await database.suppliers.filter((s) => s.active).toArray()
  const payables = suppliers.reduce((sum, s) => sum + Math.max(0, s.balance), 0)

  const assets = computeAssets({
    stockValueCost: stock.cost,
    cash: cashInDrawer,
    receivables,
    payables,
  })

  return {
    stock,
    cashInDrawer,
    receivables,
    payables,
    assets,
    activeProductCount: products.length,
    totalStockQuantity: Math.round(totalStockQuantity * 100) / 100,
  }
}

export interface ProfitLossReport {
  revenueGross: Rupiah
  discounts: Rupiah
  revenueNet: Rupiah
  cogs: Rupiah
  grossProfit: Rupiah
  expenses: Rupiah
  /** Kerugian barang kadaluarsa/rusak/hilang (HPP), tanpa pendapatan */
  writeOffLoss: Rupiah
  netProfit: Rupiah
  grossMarginPercent: number
  netMarginPercent: number
  transactionCount: number
}

export async function getProfitLossReport(
  database: PosDB,
  range?: { startDate?: ISODate; endDate?: ISODate },
): Promise<ProfitLossReport> {
  const salesQuery = database.sales.where('status').equals('completed')

  let sales = await salesQuery.toArray()

  if (range?.startDate) {
    sales = sales.filter((s) => s.date >= range.startDate!)
  }
  if (range?.endDate) {
    sales = sales.filter((s) => s.date <= range.endDate!)
  }

  let revenueGross = 0
  let discounts = 0
  let revenueNet = 0
  let cogs = 0
  let grossProfit = 0

  for (const s of sales) {
    revenueGross += s.subtotal
    discounts += s.discount
    revenueNet += s.total
    cogs += s.cogs
    grossProfit += s.profit
  }

  // Pengeluaran operasional
  let expensesList = await database.expenses.toArray()
  if (range?.startDate) {
    expensesList = expensesList.filter((e) => e.date >= range.startDate!)
  }
  if (range?.endDate) {
    expensesList = expensesList.filter((e) => e.date <= range.endDate!)
  }

  const expenses = expensesList.reduce((sum, e) => sum + e.amount, 0)

  // Kerugian barang (retur manual kadaluarsa/rusak/hilang) yang tidak dibatalkan
  let writeOffs = await database.stockWriteOffs.where('status').equals('completed').toArray()
  if (range?.startDate) {
    writeOffs = writeOffs.filter((w) => w.date >= range.startDate!)
  }
  if (range?.endDate) {
    writeOffs = writeOffs.filter((w) => w.date <= range.endDate!)
  }
  const writeOffLoss = writeOffs.reduce((sum, w) => sum + w.totalLoss, 0)

  const netProfit = computeNetProfit(grossProfit, expenses, writeOffLoss)

  const grossMarginPercent = revenueNet > 0 ? Math.round((grossProfit / revenueNet) * 1000) / 10 : 0
  const netMarginPercent = revenueNet > 0 ? Math.round((netProfit / revenueNet) * 1000) / 10 : 0

  return {
    revenueGross,
    discounts,
    revenueNet,
    cogs,
    grossProfit,
    expenses,
    writeOffLoss,
    netProfit,
    grossMarginPercent,
    netMarginPercent,
    transactionCount: sales.length,
  }
}

export interface TopProductItem {
  productId: number
  productName: string
  qtySold: number
  revenue: Rupiah
  grossProfit: Rupiah
}

export async function getTopSellingProducts(
  database: PosDB,
  limit = 10,
): Promise<TopProductItem[]> {
  const saleItems = await database.saleItems.toArray()

  const productMap = new Map<number, { name: string; qty: number; revenue: Rupiah; profit: Rupiah }>()

  for (const item of saleItems) {
    const existing = productMap.get(item.productId)
    if (existing) {
      existing.qty += item.qtyBase
      existing.revenue += item.subtotal
      existing.profit += item.profit
    } else {
      productMap.set(item.productId, {
        name: item.productName,
        qty: item.qtyBase,
        revenue: item.subtotal,
        profit: item.profit,
      })
    }
  }

  const list: TopProductItem[] = []
  for (const [productId, val] of productMap.entries()) {
    list.push({
      productId,
      productName: val.name,
      qtySold: Math.round(val.qty * 100) / 100,
      revenue: val.revenue,
      grossProfit: val.profit,
    })
  }

  list.sort((a, b) => b.qtySold - a.qtySold)
  return list.slice(0, limit)
}

export interface DashboardMetrics {
  todayRevenue: Rupiah
  todayGrossProfit: Rupiah
  todayExpenses: Rupiah
  todayWriteOffLoss: Rupiah
  todayNetProfit: Rupiah
  todaySalesCount: number
  activeReceivables: Rupiah
  activePayables: Rupiah
  totalStockAsset: Rupiah
  cashInDrawer: Rupiah
  lowStockCount: number
}

export async function getDashboardMetrics(database: PosDB): Promise<DashboardMetrics> {
  const todayStart = startOfDayISO()
  const todayEnd = endOfDayISO()

  const todayReport = await getProfitLossReport(database, {
    startDate: todayStart,
    endDate: todayEnd,
  })

  const assetReport = await getAssetReport(database)
  const lowStockProducts = await database.products
    .filter((p) => Boolean(p.active) && (p.stock <= 0 || (p.minStock > 0 && p.stock <= p.minStock)))
    .count()

  return {
    todayRevenue: todayReport.revenueNet,
    todayGrossProfit: todayReport.grossProfit,
    todayExpenses: todayReport.expenses,
    todayWriteOffLoss: todayReport.writeOffLoss,
    todayNetProfit: todayReport.netProfit,
    todaySalesCount: todayReport.transactionCount,
    activeReceivables: assetReport.receivables,
    activePayables: assetReport.payables,
    totalStockAsset: assetReport.stock.cost,
    cashInDrawer: assetReport.cashInDrawer,
    lowStockCount: lowStockProducts,
  }
}

// ============ Data grafik ============

export type TrendGranularity = 'day' | 'week' | 'month'

export interface TrendPoint {
  /** Kunci pengurutan: YYYY-MM-DD (hari/awal minggu) atau YYYY-MM */
  key: string
  label: string
  value: Rupiah
  secondary: Rupiah
  count: number
}

export interface DateRange {
  startDate?: ISODate
  endDate?: ISODate
}

function inRange(date: ISODate, range?: DateRange): boolean {
  if (range?.startDate && date < range.startDate) return false
  if (range?.endDate && date > range.endDate) return false
  return true
}

function startOfWeekMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = d.getDay() // 0 = Minggu, 1 = Senin
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

function localKey(iso: ISODate, granularity: TrendGranularity): string {
  const raw = new Date(iso)
  const d = granularity === 'week' ? startOfWeekMonday(raw) : raw
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  if (granularity === 'month') return `${y}-${m}`
  return `${y}-${m}-${String(d.getDate()).padStart(2, '0')}`
}

function keyLabel(key: string): string {
  const parts = key.split('-').map(Number)
  if (parts.length === 2) {
    return new Date(parts[0], parts[1] - 1, 1).toLocaleDateString('id-ID', {
      month: 'short',
      year: '2-digit',
    })
  }
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  })
}

/** Isi bucket kosong antara titik pertama dan terakhir agar grafik kontinu. */
function fillGaps(map: Map<string, TrendPoint>, granularity: TrendGranularity): TrendPoint[] {
  const keys = [...map.keys()].sort()
  if (keys.length === 0) return []
  const parse = (k: string) => {
    const p = k.split('-').map(Number)
    return new Date(p[0], p[1] - 1, p[2] ?? 1)
  }
  const out: TrendPoint[] = []
  const cursor = parse(keys[0])
  const last = parse(keys[keys.length - 1])
  while (cursor <= last) {
    const k = localKey(cursor.toISOString(), granularity)
    out.push(map.get(k) ?? { key: k, label: keyLabel(k), value: 0, secondary: 0, count: 0 })
    if (granularity === 'month') cursor.setMonth(cursor.getMonth() + 1)
    else if (granularity === 'week') cursor.setDate(cursor.getDate() + 7)
    else cursor.setDate(cursor.getDate() + 1)
  }
  return out
}

/** Tren penjualan: value = omzet bersih, secondary = laba kotor. */
export async function getSalesTrend(
  database: PosDB,
  range?: DateRange,
  granularity: TrendGranularity = 'day',
): Promise<TrendPoint[]> {
  const sales = await database.sales.where('status').equals('completed').toArray()
  const map = new Map<string, TrendPoint>()
  for (const s of sales) {
    if (!inRange(s.date, range)) continue
    const key = localKey(s.date, granularity)
    const pt = map.get(key) ?? { key, label: keyLabel(key), value: 0, secondary: 0, count: 0 }
    pt.value += s.total
    pt.secondary += s.profit
    pt.count += 1
    map.set(key, pt)
  }
  return fillGaps(map, granularity)
}

export interface SupplierPurchaseSummary {
  supplierId?: number
  supplierName: string
  total: Rupiah
  paid: Rupiah
  debtRemaining: Rupiah
  count: number
}

export interface SupplierPurchaseReport {
  totalPurchases: Rupiah
  count: number
  bySupplier: SupplierPurchaseSummary[]
  /** Tren pembelian: value = total belanja */
  trend: TrendPoint[]
}

/** Total pembelian barang dari supplier (faktur 'completed'; void diabaikan). */
export async function getPurchasesBySupplier(
  database: PosDB,
  range?: DateRange,
  granularity: TrendGranularity = 'day',
): Promise<SupplierPurchaseReport> {
  const purchases = await database.purchases.where('status').equals('completed').toArray()
  const suppliers = await database.suppliers.toArray()
  const names = new Map(suppliers.map((s) => [s.id!, s.name]))

  const bySupplier = new Map<number | 'cash', SupplierPurchaseSummary>()
  const trendMap = new Map<string, TrendPoint>()
  let totalPurchases = 0
  let count = 0

  for (const p of purchases) {
    if (!inRange(p.date, range)) continue
    totalPurchases += p.total
    count += 1

    const k = p.supplierId ?? 'cash'
    const row = bySupplier.get(k) ?? {
      supplierId: p.supplierId,
      supplierName: p.supplierId ? (names.get(p.supplierId) ?? `Supplier #${p.supplierId}`) : 'Tanpa Supplier (Tunai)',
      total: 0,
      paid: 0,
      debtRemaining: 0,
      count: 0,
    }
    row.total += p.total
    row.paid += p.paidAmount
    row.debtRemaining += p.debtRemaining
    row.count += 1
    bySupplier.set(k, row)

    const key = localKey(p.date, granularity)
    const pt = trendMap.get(key) ?? { key, label: keyLabel(key), value: 0, secondary: 0, count: 0 }
    pt.value += p.total
    pt.count += 1
    trendMap.set(key, pt)
  }

  return {
    totalPurchases,
    count,
    bySupplier: [...bySupplier.values()].sort((a, b) => b.total - a.total),
    trend: fillGaps(trendMap, granularity),
  }
}

export interface CustomerPurchaseSummary {
  customerId: number
  customerName: string
  total: Rupiah
  count: number
  averageBasket: Rupiah
  lastPurchaseAt: ISODate
}

export interface CustomerPurchaseReport {
  totalMemberSales: Rupiah
  count: number
  byCustomer: CustomerPurchaseSummary[]
}

/** Total nominal pembelian per pelanggan terdaftar (penjualan tanpa pelanggan diabaikan). */
export async function getPurchasesByCustomer(
  database: PosDB,
  range?: DateRange,
): Promise<CustomerPurchaseReport> {
  const sales = await database.sales.where('status').equals('completed').toArray()
  const customers = await database.customers.toArray()
  const names = new Map(customers.map((c) => [c.id!, c.name]))

  const map = new Map<number, CustomerPurchaseSummary>()
  let totalMemberSales = 0
  let count = 0

  for (const s of sales) {
    if (s.customerId === undefined || s.customerId === null) continue
    if (!inRange(s.date, range)) continue
    totalMemberSales += s.total
    count += 1
    const row = map.get(s.customerId) ?? {
      customerId: s.customerId,
      customerName: names.get(s.customerId) ?? `Pelanggan #${s.customerId}`,
      total: 0,
      count: 0,
      averageBasket: 0,
      lastPurchaseAt: s.date,
    }
    row.total += s.total
    row.count += 1
    if (s.date > row.lastPurchaseAt) row.lastPurchaseAt = s.date
    map.set(s.customerId, row)
  }

  const byCustomer = [...map.values()]
    .map((r) => ({ ...r, averageBasket: Math.round(r.total / r.count) }))
    .sort((a, b) => b.total - a.total)

  return { totalMemberSales, count, byCustomer }
}
