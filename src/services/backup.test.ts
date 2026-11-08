import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import {
  getStoreSettings,
  saveStoreSettings,
  exportDatabaseJson,
  importDatabaseJson,
  resetAllData,
} from './backup'
import { saveProduct } from './products'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`backup-test-${n++}`)
})

describe('Settings & Backup', () => {
  it('menyimpan dan memuat konfigurasi profil toko & struk', async () => {
    await saveStoreSettings(db, {
      storeName: 'Toko Berkah Sejahtera',
      paperWidth: '80mm',
    })

    const s = await getStoreSettings(db)
    expect(s.storeName).toBe('Toko Berkah Sejahtera')
    expect(s.paperWidth).toBe('80mm')
  })

  it('melakukan ekspor JSON dan impor kembali ke database dengan sempurna', async () => {
    // 1. Tambah produk
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Sabun Cuci',
      units: [{ ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 5000 }],
    })
    expect(prodId).toBeDefined()

    // 2. Ekspor ke JSON
    const jsonStr = await exportDatabaseJson(db)
    expect(jsonStr).toContain('Sabun Cuci')

    // 3. Buat database baru dan impor
    const db2 = new PosDB(`backup-import-test-${n++}`)
    const res = await importDatabaseJson(db2, jsonStr)
    expect(res.success).toBe(true)
    expect(res.stats.products).toBe(1)

    const importedProd = await db2.products.get(prodId)
    expect(importedProd?.name).toBe('Sabun Cuci')
  })

  it('berhasil melakukan reset seluruh data database', async () => {
    await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Barang Uji',
      units: [{ ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 1000 }],
    })

    expect(await db.products.count()).toBe(1)

    await resetAllData(db)
    expect(await db.products.count()).toBe(0)
  })
})
