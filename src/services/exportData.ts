import * as XLSX from 'xlsx'
import type { PosDB } from '../db/db'
import type { ISODate } from '../db/types'
import { formatDateShort } from '../domain/date'
import { WRITE_OFF_REASON_LABELS } from './writeOffs'

export type ExportFormat = 'csv' | 'xlsx'

export type ExportDataset =
  | 'products'
  | 'sales'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'movements'
  | 'write_offs'
  | 'all'

export interface ExportOptions {
  dataset: ExportDataset
  format: ExportFormat
  startDate?: ISODate
  endDate?: ISODate
}

export interface SheetData {
  name: string
  headers: string[]
  rows: (string | number)[][]
}

export const DATASET_LABELS: Record<ExportDataset, string> = {
  products: 'Katalog Produk & Stok',
  sales: 'Laporan Penjualan (Kasir)',
  purchases: 'Laporan Pembelian (Supplier)',
  customers: 'Data Pelanggan & Bon',
  suppliers: 'Data Supplier & Hutang',
  movements: 'Kartu Mutasi Stok',
  write_offs: 'Retur Barang Kadaluarsa / Rusak',
  all: 'Semua Data (Buku Lengkap)',
}

/** Escapes string for CSV, enclosed in quotes if necessary */
export function escapeCsvField(val: unknown): string {
  if (val === null || val === undefined) return ''
  const str = String(val)
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function generateCsvString(headers: string[], rows: (string | number)[][]): string {
  const headerLine = headers.map(escapeCsvField).join(',')
  const rowLines = rows.map((r) => r.map(escapeCsvField).join(','))
  // Gunakan UTF-8 BOM agar Microsoft Excel / WPS langsung mengenali encoding dengan tepat
  return '\uFEFF' + [headerLine, ...rowLines].join('\r\n')
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const csvContent = generateCsvString(headers, rows)
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
  downloadBlob(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function downloadXlsx(filename: string, sheets: SheetData[]): void {
  const wb = XLSX.utils.book_new()
  for (const s of sheets) {
    const aoa = [s.headers, ...s.rows]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31))
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

function inRange(date: ISODate, start?: ISODate, end?: ISODate): boolean {
  if (start && date < start) return false
  if (end && date > end) return false
  return true
}

export async function fetchProductsSheet(database: PosDB): Promise<SheetData> {
  const [products, units, barcodes, categories, groups] = await Promise.all([
    database.products.toArray(),
    database.productUnits.toArray(),
    database.barcodes.toArray(),
    database.categories.toArray(),
    database.productGroups.toArray(),
  ])

  const catMap = new Map(categories.map((c) => [c.id!, c.name]))
  const grpMap = new Map(groups.map((g) => [g.id!, g.name]))
  const barcodeMap = new Map<number, string[]>()
  for (const b of barcodes) {
    const list = barcodeMap.get(b.productId) ?? []
    list.push(b.code)
    barcodeMap.set(b.productId, list)
  }

  const unitMap = new Map<number, typeof units>()
  for (const u of units) {
    const list = unitMap.get(u.productId) ?? []
    list.push(u)
    unitMap.set(u.productId, list)
  }

  const headers = [
    'ID',
    'Nama Produk',
    'Kategori',
    'Grup Varian',
    'Varian Rasa/Tipe',
    'Satuan Dasar',
    'HPP Modal',
    'Stok Saat Ini',
    'Batas Stok Minimum',
    'Barcode',
    'Harga Eceran (Retail)',
    'Harga Semi Grosir',
    'Harga Grosir',
    'Status Aktif',
  ]

  const rows: (string | number)[][] = products.map((p) => {
    const pu = unitMap.get(p.id!) ?? []
    const base = pu.find((u) => u.isBase) ?? pu[0]
    return [
      p.id ?? '',
      p.name,
      p.categoryId ? (catMap.get(p.categoryId) ?? '') : '',
      p.groupId ? (grpMap.get(p.groupId) ?? '') : '',
      p.variantName ?? '',
      p.baseUnit,
      p.costPrice,
      p.stock,
      p.minStock,
      (barcodeMap.get(p.id!) ?? []).join('; '),
      base?.priceRetail ?? 0,
      base?.priceSemi ?? '',
      base?.priceWholesale ?? '',
      p.active ? 'Aktif' : 'Nonaktif',
    ]
  })

  return { name: 'Katalog Produk', headers, rows }
}

export async function fetchSalesSheet(
  database: PosDB,
  range?: { startDate?: ISODate; endDate?: ISODate },
): Promise<SheetData> {
  const [sales, customers] = await Promise.all([
    database.sales.orderBy('date').reverse().toArray(),
    database.customers.toArray(),
  ])
  const custMap = new Map(customers.map((c) => [c.id!, c.name]))

  const filtered = sales.filter((s) => inRange(s.date, range?.startDate, range?.endDate))

  const headers = [
    'No. Faktur',
    'Tanggal Transaksi',
    'Nama Pelanggan',
    'Tingkat Harga',
    'Subtotal',
    'Diskon',
    'Total Penjualan',
    'Terbayar',
    'Sisa Bon',
    'Metode Bayar',
    'HPP Modal',
    'Laba Kotor',
    'Status Transaksi',
    'Catatan',
  ]

  const rows: (string | number)[][] = filtered.map((s) => [
    s.invoiceNo,
    formatDateShort(s.date),
    s.customerId ? (custMap.get(s.customerId) ?? `Pelanggan #${s.customerId}`) : 'Umum (Tanpa Member)',
    s.priceTier === 'wholesale' ? 'Grosir' : s.priceTier === 'semi' ? 'Semi Grosir' : 'Satuan',
    s.subtotal,
    s.discount,
    s.total,
    s.paidAmount,
    s.debtRemaining,
    s.paymentMethod.toUpperCase(),
    s.cogs,
    s.profit,
    s.status === 'completed' ? 'Selesai' : 'Batal (Void)',
    s.note ?? '',
  ])

  return { name: 'Laporan Penjualan', headers, rows }
}

export async function fetchPurchasesSheet(
  database: PosDB,
  range?: { startDate?: ISODate; endDate?: ISODate },
): Promise<SheetData> {
  const [purchases, suppliers] = await Promise.all([
    database.purchases.orderBy('date').reverse().toArray(),
    database.suppliers.toArray(),
  ])
  const supMap = new Map(suppliers.map((s) => [s.id!, s.name]))

  const filtered = purchases.filter((p) => inRange(p.date, range?.startDate, range?.endDate))

  const headers = [
    'No. Faktur / PO',
    'Tanggal Pembelian',
    'Supplier / Distributor',
    'Total Belanja',
    'Sudah Dibayar',
    'Sisa Hutang Tempo',
    'Status',
    'Catatan',
  ]

  const rows: (string | number)[][] = filtered.map((p) => [
    p.refNo,
    formatDateShort(p.date),
    p.supplierId ? (supMap.get(p.supplierId) ?? `Supplier #${p.supplierId}`) : 'Tunai / Langsung',
    p.total,
    p.paidAmount,
    p.debtRemaining,
    p.status === 'void' ? 'Batal (Void)' : p.debtRemaining === 0 ? 'Lunas' : 'Tempo',
    p.note ?? '',
  ])

  return { name: 'Laporan Pembelian', headers, rows }
}

export async function fetchCustomersSheet(database: PosDB): Promise<SheetData> {
  const [customers, sales] = await Promise.all([
    database.customers.toArray(),
    database.sales.where('status').equals('completed').toArray(),
  ])

  const salesMap = new Map<number, { total: number; count: number }>()
  for (const s of sales) {
    if (s.customerId === undefined || s.customerId === null) continue
    const cur = salesMap.get(s.customerId) ?? { total: 0, count: 0 }
    cur.total += s.total
    cur.count += 1
    salesMap.set(s.customerId, cur)
  }

  const headers = [
    'ID',
    'Nama Pelanggan',
    'No. Telepon / WhatsApp',
    'Alamat',
    'Total Pembelian',
    'Jumlah Transaksi',
    'Batas Limit Bon',
    'Saldo Bon Tertunggak',
    'Status Limit',
    'Status Aktif',
  ]

  const rows: (string | number)[][] = customers.map((c) => {
    const sm = c.id !== undefined ? salesMap.get(c.id) : undefined
    const isExceeded = c.debtLimit && c.balance > c.debtLimit
    return [
      c.id ?? '',
      c.name,
      c.phone ?? '',
      c.address ?? '',
      sm?.total ?? 0,
      sm?.count ?? 0,
      c.debtLimit ?? 'Tanpa Limit',
      c.balance,
      isExceeded ? 'Melebihi Limit' : c.balance > 0 ? 'Ada Bon' : 'Lunas',
      c.active ? 'Aktif' : 'Nonaktif',
    ]
  })

  return { name: 'Data Pelanggan', headers, rows }
}

export async function fetchSuppliersSheet(database: PosDB): Promise<SheetData> {
  const [suppliers, purchases] = await Promise.all([
    database.suppliers.toArray(),
    database.purchases.where('status').equals('completed').toArray(),
  ])

  const purchaseMap = new Map<number, { total: number; count: number }>()
  for (const p of purchases) {
    if (p.supplierId === undefined || p.supplierId === null) continue
    const cur = purchaseMap.get(p.supplierId) ?? { total: 0, count: 0 }
    cur.total += p.total
    cur.count += 1
    purchaseMap.set(p.supplierId, cur)
  }

  const headers = [
    'ID',
    'Nama Supplier',
    'No. Telepon / Kontak Sales',
    'Alamat Gudang',
    'Total Pembelian Barang',
    'Jumlah Faktur',
    'Saldo Hutang Toko',
    'Status Hutang',
    'Status Aktif',
  ]

  const rows: (string | number)[][] = suppliers.map((s) => {
    const pm = s.id !== undefined ? purchaseMap.get(s.id) : undefined
    return [
      s.id ?? '',
      s.name,
      s.phone ?? '',
      s.address ?? '',
      pm?.total ?? 0,
      pm?.count ?? 0,
      s.balance,
      s.balance > 0 ? 'Ada Hutang' : 'Lunas',
      s.active ? 'Aktif' : 'Nonaktif',
    ]
  })

  return { name: 'Data Supplier', headers, rows }
}

export async function fetchMovementsSheet(
  database: PosDB,
  range?: { startDate?: ISODate; endDate?: ISODate },
): Promise<SheetData> {
  const [movements, products] = await Promise.all([
    database.stockMovements.orderBy('date').reverse().toArray(),
    database.products.toArray(),
  ])
  const prodMap = new Map(products.map((p) => [p.id!, p]))

  const filtered = movements.filter((m) => inRange(m.date, range?.startDate, range?.endDate))

  const headers = [
    'Tanggal & Waktu',
    'Nama Produk',
    'Jenis Mutasi',
    'Perubahan Qty',
    'Satuan',
    'Stok Akhir',
    'HPP Modal',
    'Keterangan',
  ]

  const typeLabels: Record<string, string> = {
    sale: 'Penjualan Kasir',
    sale_void: 'Batal Jual',
    purchase: 'Barang Masuk',
    purchase_void: 'Batal Beli',
    opname: 'Stok Opname',
    adjustment: 'Penyesuaian Manual',
    write_off: 'Retur / Dibuang',
    write_off_void: 'Batal Retur',
    initial: 'Stok Awal',
  }

  const rows: (string | number)[][] = filtered.map((m) => {
    const prod = prodMap.get(m.productId)
    return [
      formatDateShort(m.date),
      prod?.name ?? `Produk #${m.productId}`,
      typeLabels[m.type] ?? m.type,
      m.qtyBase > 0 ? `+${m.qtyBase}` : m.qtyBase,
      prod?.baseUnit ?? 'pcs',
      m.stockAfter,
      m.costPerBase,
      m.note ?? '',
    ]
  })

  return { name: 'Mutasi Stok', headers, rows }
}

export async function fetchWriteOffsSheet(
  database: PosDB,
  range?: { startDate?: ISODate; endDate?: ISODate },
): Promise<SheetData> {
  const writeOffs = await database.stockWriteOffs.orderBy('date').reverse().toArray()
  const filtered = writeOffs.filter((w) => inRange(w.date, range?.startDate, range?.endDate))

  const headers = [
    'No. Dokumen',
    'Tanggal',
    'Alasan Retur',
    'Total Kerugian Modal (HPP)',
    'Status',
    'Catatan / Keterangan',
  ]

  const rows: (string | number)[][] = filtered.map((w) => [
    w.docNo,
    formatDateShort(w.date),
    WRITE_OFF_REASON_LABELS[w.reason] ?? w.reason,
    w.totalLoss,
    w.status === 'completed' ? 'Tercatat' : 'Dibatalkan (Void)',
    w.note ?? '',
  ])

  return { name: 'Retur Barang', headers, rows }
}

/**
 * Eksekusi ekspor data ke file .csv atau .xlsx sesuai opsi
 */
export async function exportData(database: PosDB, opts: ExportOptions): Promise<{ filename: string; rowsCount: number }> {
  const now = new Date()
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '')
  const timeStr = now.toTimeString().slice(0, 5).replace(':', '')
  const range = { startDate: opts.startDate, endDate: opts.endDate }

  let sheets: SheetData[] = []
  let baseFilename = `export-${opts.dataset}-${dateStr}-${timeStr}`

  if (opts.dataset === 'all') {
    const [p, s, b, c, sup, m, w] = await Promise.all([
      fetchProductsSheet(database),
      fetchSalesSheet(database, range),
      fetchPurchasesSheet(database, range),
      fetchCustomersSheet(database),
      fetchSuppliersSheet(database),
      fetchMovementsSheet(database, range),
      fetchWriteOffsSheet(database, range),
    ])
    sheets = [p, s, b, c, sup, m, w]
    baseFilename = `buku-lengkap-toko-${dateStr}-${timeStr}`
  } else if (opts.dataset === 'products') {
    sheets = [await fetchProductsSheet(database)]
  } else if (opts.dataset === 'sales') {
    sheets = [await fetchSalesSheet(database, range)]
  } else if (opts.dataset === 'purchases') {
    sheets = [await fetchPurchasesSheet(database, range)]
  } else if (opts.dataset === 'customers') {
    sheets = [await fetchCustomersSheet(database)]
  } else if (opts.dataset === 'suppliers') {
    sheets = [await fetchSuppliersSheet(database)]
  } else if (opts.dataset === 'movements') {
    sheets = [await fetchMovementsSheet(database, range)]
  } else if (opts.dataset === 'write_offs') {
    sheets = [await fetchWriteOffsSheet(database, range)]
  }

  const totalRows = sheets.reduce((sum, s) => sum + s.rows.length, 0)

  if (opts.format === 'csv') {
    // Jika format CSV dan ada beberapa sheet (mis. dataset 'all'), ekspor sheet pertama atau gabungkan
    const target = sheets[0]
    downloadCsv(baseFilename, target.headers, target.rows)
    return { filename: `${baseFilename}.csv`, rowsCount: target.rows.length }
  } else {
    downloadXlsx(baseFilename, sheets)
    return { filename: `${baseFilename}.xlsx`, rowsCount: totalRows }
  }
}

