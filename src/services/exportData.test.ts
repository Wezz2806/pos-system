import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import { seedDemoData } from '../db/seed'
import {
  escapeCsvField,
  generateCsvString,
  fetchProductsSheet,
  fetchSalesSheet,
  fetchPurchasesSheet,
  fetchCustomersSheet,
  fetchSuppliersSheet,
  fetchMovementsSheet,
  fetchWriteOffsSheet,
} from './exportData'

let db: PosDB
let n = 0

beforeEach(async () => {
  db = new PosDB(`test-export-${n++}`)
  await seedDemoData(db)
})

describe('exportData helpers', () => {
  it('escapeCsvField menangani koma, tanda kutip, dan baris baru', () => {
    expect(escapeCsvField('Beras Rojolele')).toBe('Beras Rojolele')
    expect(escapeCsvField('Gula, Pasir')).toBe('"Gula, Pasir"')
    expect(escapeCsvField('Roti "Enak"')).toBe('"Roti ""Enak"""')
    expect(escapeCsvField('Baris 1\nBaris 2')).toBe('"Baris 1\nBaris 2"')
    expect(escapeCsvField(null)).toBe('')
    expect(escapeCsvField(12500)).toBe('12500')
  })

  it('generateCsvString menghasilkan format CSV UTF-8 BOM', () => {
    const headers = ['Nama', 'Harga']
    const rows = [
      ['Indomie, Goreng', 3500],
      ['Kopi', 1500],
    ]
    const csv = generateCsvString(headers, rows)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"Indomie, Goreng",3500')
  })
})

describe('fetchSheet data functions', () => {
  it('fetchProductsSheet mengambil seluruh produk dan kolom harga', async () => {
    const sheet = await fetchProductsSheet(db)
    expect(sheet.name).toBe('Katalog Produk')
    expect(sheet.headers).toContain('Nama Produk')
    expect(sheet.headers).toContain('HPP Modal')
    expect(sheet.headers).toContain('Harga Eceran (Retail)')
    expect(sheet.rows.length).toBeGreaterThan(0)
  })

  it('fetchSalesSheet mengambil riwayat penjualan', async () => {
    const sheet = await fetchSalesSheet(db)
    expect(sheet.name).toBe('Laporan Penjualan')
    expect(sheet.headers).toContain('No. Faktur')
    expect(sheet.headers).toContain('Total Penjualan')
    expect(sheet.rows.length).toBeGreaterThan(0)
  })

  it('fetchPurchasesSheet mengambil riwayat pembelian supplier', async () => {
    const sheet = await fetchPurchasesSheet(db)
    expect(sheet.name).toBe('Laporan Pembelian')
    expect(sheet.headers).toContain('No. Faktur / PO')
    expect(sheet.rows.length).toBeGreaterThan(0)
  })

  it('fetchCustomersSheet mengambil pelanggan dan total pembelian', async () => {
    const sheet = await fetchCustomersSheet(db)
    expect(sheet.name).toBe('Data Pelanggan')
    expect(sheet.headers).toContain('Nama Pelanggan')
    expect(sheet.headers).toContain('Total Pembelian')
    expect(sheet.rows.length).toBeGreaterThan(0)
  })

  it('fetchSuppliersSheet mengambil supplier dan total pengadaan', async () => {
    const sheet = await fetchSuppliersSheet(db)
    expect(sheet.name).toBe('Data Supplier')
    expect(sheet.headers).toContain('Nama Supplier')
    expect(sheet.headers).toContain('Total Pembelian Barang')
    expect(sheet.rows.length).toBeGreaterThan(0)
  })

  it('fetchMovementsSheet mengambil kartu mutasi stok', async () => {
    const sheet = await fetchMovementsSheet(db)
    expect(sheet.name).toBe('Mutasi Stok')
    expect(sheet.headers).toContain('Nama Produk')
    expect(sheet.headers).toContain('Jenis Mutasi')
    expect(sheet.rows.length).toBeGreaterThan(0)
  })

  it('fetchWriteOffsSheet mengambil retur barang kadaluarsa/rusak', async () => {
    const sheet = await fetchWriteOffsSheet(db)
    expect(sheet.name).toBe('Retur Barang')
    expect(sheet.headers).toContain('Total Kerugian Modal (HPP)')
    expect(sheet.rows.length).toBeGreaterThan(0)
  })
})

