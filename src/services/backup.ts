import type { PosDB } from '../db/db'
import { nowISO } from '../domain/date'

export interface StoreSettings {
  storeName: string
  storeAddress: string
  storePhone: string
  receiptFooter: string
  paperWidth: '58mm' | '80mm'
  autoPrintReceipt: boolean
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'TOKO KELONTONG BAROKAH',
  storeAddress: 'Jl. Raya Desa No. 10',
  storePhone: '081234567890',
  receiptFooter: 'Terima kasih atas kunjungan Anda!\nBarang yang sudah dibeli tidak dapat ditukar.',
  paperWidth: '58mm',
  autoPrintReceipt: true,
}

export async function getStoreSettings(database: PosDB): Promise<StoreSettings> {
  const records = await database.settings.toArray()
  const map = new Map<string, unknown>()
  for (const r of records) {
    map.set(r.key, r.value)
  }

  return {
    storeName: (map.get('storeName') as string) || DEFAULT_STORE_SETTINGS.storeName,
    storeAddress: (map.get('storeAddress') as string) || DEFAULT_STORE_SETTINGS.storeAddress,
    storePhone: (map.get('storePhone') as string) || DEFAULT_STORE_SETTINGS.storePhone,
    receiptFooter: (map.get('receiptFooter') as string) || DEFAULT_STORE_SETTINGS.receiptFooter,
    paperWidth: (map.get('paperWidth') as '58mm' | '80mm') || DEFAULT_STORE_SETTINGS.paperWidth,
    autoPrintReceipt: map.has('autoPrintReceipt')
      ? Boolean(map.get('autoPrintReceipt'))
      : DEFAULT_STORE_SETTINGS.autoPrintReceipt,
  }
}

export async function saveStoreSettings(
  database: PosDB,
  settings: Partial<StoreSettings>,
): Promise<void> {
  const current = await getStoreSettings(database)
  const updated: StoreSettings = { ...current, ...settings }

  await database.transaction('rw', database.settings, async () => {
    for (const [key, value] of Object.entries(updated)) {
      await database.settings.put({ key, value })
    }
  })
}

export interface BackupData {
  schemaVersion: number
  exportedAt: string
  appVersion: string
  data: {
    categories: unknown[]
    productGroups?: unknown[]
    products: unknown[]
    productUnits: unknown[]
    barcodes: unknown[]
    customers: unknown[]
    suppliers: unknown[]
    sales: unknown[]
    saleItems: unknown[]
    debtPayments: unknown[]
    purchases: unknown[]
    purchaseItems: unknown[]
    supplierPayments: unknown[]
    stockMovements: unknown[]
    stockOpnames: unknown[]
    stockOpnameItems: unknown[]
    stockWriteOffs?: unknown[]
    stockWriteOffItems?: unknown[]
    expenses: unknown[]
    cashLedger: unknown[]
    cashSessions: unknown[]
    settings: unknown[]
    counters: unknown[]
  }
}

export async function exportDatabaseJson(database: PosDB): Promise<string> {
  const categories = await database.categories.toArray()
  const productGroups = await database.productGroups.toArray()
  const products = await database.products.toArray()
  const productUnits = await database.productUnits.toArray()
  const barcodes = await database.barcodes.toArray()
  const customers = await database.customers.toArray()
  const suppliers = await database.suppliers.toArray()
  const sales = await database.sales.toArray()
  const saleItems = await database.saleItems.toArray()
  const debtPayments = await database.debtPayments.toArray()
  const purchases = await database.purchases.toArray()
  const purchaseItems = await database.purchaseItems.toArray()
  const supplierPayments = await database.supplierPayments.toArray()
  const stockMovements = await database.stockMovements.toArray()
  const stockOpnames = await database.stockOpnames.toArray()
  const stockOpnameItems = await database.stockOpnameItems.toArray()
  const stockWriteOffs = await database.stockWriteOffs.toArray()
  const stockWriteOffItems = await database.stockWriteOffItems.toArray()
  const expenses = await database.expenses.toArray()
  const cashLedger = await database.cashLedger.toArray()
  const cashSessions = await database.cashSessions.toArray()
  const settings = await database.settings.toArray()
  const counters = await database.counters.toArray()

  const backup: BackupData = {
    schemaVersion: 3,
    exportedAt: nowISO(),
    appVersion: '1.0.0',
    data: {
      categories,
      productGroups,
      products,
      productUnits,
      barcodes,
      customers,
      suppliers,
      sales,
      saleItems,
      debtPayments,
      purchases,
      purchaseItems,
      supplierPayments,
      stockMovements,
      stockOpnames,
      stockOpnameItems,
      stockWriteOffs,
      stockWriteOffItems,
      expenses,
      cashLedger,
      cashSessions,
      settings,
      counters,
    },
  }

  return JSON.stringify(backup, null, 2)
}

export async function importDatabaseJson(
  database: PosDB,
  jsonString: string,
): Promise<{ success: boolean; stats: Record<string, number> }> {
  let parsed: BackupData
  try {
    parsed = JSON.parse(jsonString) as BackupData
  } catch {
    throw new Error('Format file backup tidak valid (bukan JSON yang sah).')
  }

  if (!parsed.schemaVersion || !parsed.data) {
    throw new Error('Struktur file backup tidak sesuai dengan aplikasi POS.')
  }

  const { data } = parsed
  const stats: Record<string, number> = {}

  await database.transaction(
    'rw',
    [
      database.categories,
      database.productGroups,
      database.products,
      database.productUnits,
      database.barcodes,
      database.customers,
      database.suppliers,
      database.sales,
      database.saleItems,
      database.debtPayments,
      database.purchases,
      database.purchaseItems,
      database.supplierPayments,
      database.stockMovements,
      database.stockOpnames,
      database.stockOpnameItems,
      database.stockWriteOffs,
      database.stockWriteOffItems,
      database.expenses,
      database.cashLedger,
      database.cashSessions,
      database.settings,
      database.counters,
    ],
    async () => {
      // 1. Bersihkan semua tabel
      await database.categories.clear()
      await database.productGroups.clear()
      await database.products.clear()
      await database.productUnits.clear()
      await database.barcodes.clear()
      await database.customers.clear()
      await database.suppliers.clear()
      await database.sales.clear()
      await database.saleItems.clear()
      await database.debtPayments.clear()
      await database.purchases.clear()
      await database.purchaseItems.clear()
      await database.supplierPayments.clear()
      await database.stockMovements.clear()
      await database.stockOpnames.clear()
      await database.stockOpnameItems.clear()
      await database.stockWriteOffs.clear()
      await database.stockWriteOffItems.clear()
      await database.expenses.clear()
      await database.cashLedger.clear()
      await database.cashSessions.clear()
      await database.settings.clear()
      await database.counters.clear()

      // 2. Isi kembali dengan data baru
      if (data.categories?.length) {
        await database.categories.bulkAdd(data.categories as never[])
        stats.categories = data.categories.length
      }
      if (data.productGroups?.length) {
        await database.productGroups.bulkAdd(data.productGroups as never[])
        stats.productGroups = data.productGroups.length
      }
      if (data.products?.length) {
        await database.products.bulkAdd(data.products as never[])
        stats.products = data.products.length
      }
      if (data.productUnits?.length) {
        await database.productUnits.bulkAdd(data.productUnits as never[])
        stats.productUnits = data.productUnits.length
      }
      if (data.barcodes?.length) {
        await database.barcodes.bulkAdd(data.barcodes as never[])
        stats.barcodes = data.barcodes.length
      }
      if (data.customers?.length) {
        await database.customers.bulkAdd(data.customers as never[])
        stats.customers = data.customers.length
      }
      if (data.suppliers?.length) {
        await database.suppliers.bulkAdd(data.suppliers as never[])
        stats.suppliers = data.suppliers.length
      }
      if (data.sales?.length) {
        await database.sales.bulkAdd(data.sales as never[])
        stats.sales = data.sales.length
      }
      if (data.saleItems?.length) {
        await database.saleItems.bulkAdd(data.saleItems as never[])
        stats.saleItems = data.saleItems.length
      }
      if (data.debtPayments?.length) {
        await database.debtPayments.bulkAdd(data.debtPayments as never[])
        stats.debtPayments = data.debtPayments.length
      }
      if (data.purchases?.length) {
        await database.purchases.bulkAdd(data.purchases as never[])
        stats.purchases = data.purchases.length
      }
      if (data.purchaseItems?.length) {
        await database.purchaseItems.bulkAdd(data.purchaseItems as never[])
        stats.purchaseItems = data.purchaseItems.length
      }
      if (data.supplierPayments?.length) {
        await database.supplierPayments.bulkAdd(data.supplierPayments as never[])
        stats.supplierPayments = data.supplierPayments.length
      }
      if (data.stockMovements?.length) {
        await database.stockMovements.bulkAdd(data.stockMovements as never[])
        stats.stockMovements = data.stockMovements.length
      }
      if (data.stockOpnames?.length) {
        await database.stockOpnames.bulkAdd(data.stockOpnames as never[])
        stats.stockOpnames = data.stockOpnames.length
      }
      if (data.stockOpnameItems?.length) {
        await database.stockOpnameItems.bulkAdd(data.stockOpnameItems as never[])
        stats.stockOpnameItems = data.stockOpnameItems.length
      }
      if (data.stockWriteOffs?.length) {
        await database.stockWriteOffs.bulkAdd(data.stockWriteOffs as never[])
        stats.stockWriteOffs = data.stockWriteOffs.length
      }
      if (data.stockWriteOffItems?.length) {
        await database.stockWriteOffItems.bulkAdd(data.stockWriteOffItems as never[])
        stats.stockWriteOffItems = data.stockWriteOffItems.length
      }
      if (data.expenses?.length) {
        await database.expenses.bulkAdd(data.expenses as never[])
        stats.expenses = data.expenses.length
      }
      if (data.cashLedger?.length) {
        await database.cashLedger.bulkAdd(data.cashLedger as never[])
        stats.cashLedger = data.cashLedger.length
      }
      if (data.cashSessions?.length) {
        await database.cashSessions.bulkAdd(data.cashSessions as never[])
        stats.cashSessions = data.cashSessions.length
      }
      if (data.settings?.length) {
        await database.settings.bulkAdd(data.settings as never[])
      }
      if (data.counters?.length) {
        await database.counters.bulkAdd(data.counters as never[])
      }
    },
  )

  return { success: true, stats }
}

export async function resetAllData(database: PosDB): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.categories,
      database.productGroups,
      database.products,
      database.productUnits,
      database.barcodes,
      database.customers,
      database.suppliers,
      database.sales,
      database.saleItems,
      database.debtPayments,
      database.purchases,
      database.purchaseItems,
      database.supplierPayments,
      database.stockMovements,
      database.stockOpnames,
      database.stockOpnameItems,
      database.stockWriteOffs,
      database.stockWriteOffItems,
      database.expenses,
      database.cashLedger,
      database.cashSessions,
      database.heldCarts,
      database.settings,
      database.counters,
    ],
    async () => {
      await database.categories.clear()
      await database.productGroups.clear()
      await database.products.clear()
      await database.productUnits.clear()
      await database.barcodes.clear()
      await database.customers.clear()
      await database.suppliers.clear()
      await database.sales.clear()
      await database.saleItems.clear()
      await database.debtPayments.clear()
      await database.purchases.clear()
      await database.purchaseItems.clear()
      await database.supplierPayments.clear()
      await database.stockMovements.clear()
      await database.stockOpnames.clear()
      await database.stockOpnameItems.clear()
      await database.stockWriteOffs.clear()
      await database.stockWriteOffItems.clear()
      await database.expenses.clear()
      await database.cashLedger.clear()
      await database.cashSessions.clear()
      await database.heldCarts.clear()
      await database.settings.clear()
      await database.counters.clear()
    },
  )
}
