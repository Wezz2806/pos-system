import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import {
  saveCustomer,
  recordDebtPayment,
  formatPhoneForWhatsApp,
  buildWhatsAppReminderUrl,
  CustomerError,
} from './customers'
import { saveSale } from './sales'
import { saveProduct } from './products'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`customers-test-${n++}`)
})

describe('saveCustomer', () => {
  it('berhasil menambah pelanggan baru', async () => {
    const id = await saveCustomer(db, {
      name: 'Pak Budi',
      phone: '08123456789',
      debtLimit: 500000,
      note: 'Tetangga sebelah',
    })
    expect(id).toBeDefined()

    const cust = await db.customers.get(id)
    expect(cust?.name).toBe('Pak Budi')
    expect(cust?.balance).toBe(0)
    expect(cust?.debtLimit).toBe(500000)
    expect(cust?.active).toBe(true)
  })

  it('menolak nama pelanggan duplikat', async () => {
    await saveCustomer(db, { name: 'Bu Tina' })
    await expect(saveCustomer(db, { name: 'bu tina' })).rejects.toBeInstanceOf(CustomerError)
  })

  it('bisa memperbarui data pelanggan', async () => {
    const id = await saveCustomer(db, { name: 'Pak Joko' })
    await saveCustomer(db, { id, name: 'Pak Joko Baru', phone: '08999999' })

    const updated = await db.customers.get(id)
    expect(updated?.name).toBe('Pak Joko Baru')
    expect(updated?.phone).toBe('08999999')
  })
})

describe('recordDebtPayment (FIFO & per-nota)', () => {
  it('berhasil mencicil bon secara FIFO dan mengurangi sisa bon tiap nota', async () => {
    // 1. Buat customer & produk
    const custId = await saveCustomer(db, { name: 'Pelanggan Bon' })
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Beras',
      costPrice: 50000,
      stock: 50,
      units: [{ ...emptyUnit(true), name: 'karung', priceRetail: 60000 }],
    })
    const unit = (await db.productUnits.where('productId').equals(prodId).first())!

    // 2. Buat Transaksi 1: Bon 60.000 (INV-1)
    const sale1 = await saveSale(db, {
      items: [
        {
          productId: prodId,
          productUnitId: unit.id!,
          productName: 'Beras',
          unitName: 'karung',
          conversion: 1,
          qty: 1,
          listPrice: 60000,
          price: 60000,
          isCustomPrice: false,
          costPerBase: 50000,
        },
      ],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 0, // Bon 60.000
      paymentMethod: 'cash',
      customerId: custId,
    })

    // Buat Transaksi 2: Bon 60.000 (INV-2)
    const sale2 = await saveSale(db, {
      items: [
        {
          productId: prodId,
          productUnitId: unit.id!,
          productName: 'Beras',
          unitName: 'karung',
          conversion: 1,
          qty: 1,
          listPrice: 60000,
          price: 60000,
          isCustomPrice: false,
          costPerBase: 50000,
        },
      ],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 0, // Bon 60.000
      paymentMethod: 'cash',
      customerId: custId,
    })

    // Total bon customer sekarang = 120.000
    let cust = (await db.customers.get(custId))!
    expect(cust.balance).toBe(120000)

    // 3. Pelanggan membayar cicilan 80.000 tunai
    // Ekspektasi FIFO: Nota 1 (60.000) lunas (sisa 0), Nota 2 (60.000) terbayar 20.000 (sisa 40.000)
    const res = await recordDebtPayment(db, {
      customerId: custId,
      amount: 80000,
      method: 'cash',
    })

    expect(res.paidTotal).toBe(80000)
    expect(res.customerBalanceAfter).toBe(40000)
    expect(res.affectedInvoices).toHaveLength(2)

    cust = (await db.customers.get(custId))!
    expect(cust.balance).toBe(40000)

    const updatedSale1 = await db.sales.get(sale1.id!)
    const updatedSale2 = await db.sales.get(sale2.id!)
    expect(updatedSale1?.debtRemaining).toBe(0)
    expect(updatedSale2?.debtRemaining).toBe(40000)

    // Cek cash ledger kasir bertambah 80.000
    const ledgers = await db.cashLedger.where('type').equals('debt_payment').toArray()
    expect(ledgers).toHaveLength(1)
    expect(ledgers[0].amount).toBe(80000)

    // Cek riwayat debt payments
    const payments = await db.debtPayments.where('customerId').equals(custId).toArray()
    expect(payments).toHaveLength(2) // 1 record per nota yang dialokasikan
  })

  it('bisa membayar cicilan untuk nota spesifik', async () => {
    const custId = await saveCustomer(db, { name: 'Pelanggan Spesifik' })
    const prodId = await saveProduct(db, {
      ...emptyProductForm(),
      name: 'Minyak',
      costPrice: 10000,
      stock: 20,
      units: [{ ...emptyUnit(true), name: 'liter', priceRetail: 15000 }],
    })
    const unit = (await db.productUnits.where('productId').equals(prodId).first())!

    const s1 = await saveSale(db, {
      items: [{ productId: prodId, productUnitId: unit.id!, productName: 'Minyak', unitName: 'liter', conversion: 1, qty: 1, listPrice: 15000, price: 15000, isCustomPrice: false, costPerBase: 10000 }],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 0,
      paymentMethod: 'cash',
      customerId: custId,
    })

    const s2 = await saveSale(db, {
      items: [{ productId: prodId, productUnitId: unit.id!, productName: 'Minyak', unitName: 'liter', conversion: 1, qty: 1, listPrice: 15000, price: 15000, isCustomPrice: false, costPerBase: 10000 }],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 0,
      paymentMethod: 'cash',
      customerId: custId,
    })

    // Bayar nota kedua secara spesifik 10.000
    await recordDebtPayment(db, {
      customerId: custId,
      saleId: s2.id,
      amount: 10000,
      method: 'transfer',
    })

    expect((await db.sales.get(s1.id!))?.debtRemaining).toBe(15000) // Masih utuh
    expect((await db.sales.get(s2.id!))?.debtRemaining).toBe(5000) // Sisa 5.000
    expect((await db.customers.get(custId))?.balance).toBe(20000)
  })

  it('menolak pembayaran jika melebihi total bon pelanggan', async () => {
    const custId = await saveCustomer(db, { name: 'Pelanggan Lewat' })
    await expect(
      recordDebtPayment(db, {
        customerId: custId,
        amount: 50000,
        method: 'cash',
      }),
    ).rejects.toBeInstanceOf(CustomerError)
  })
})

describe('WhatsApp reminder helper', () => {
  it('memformat nomor 08xx menjadi 628xx', () => {
    expect(formatPhoneForWhatsApp('0812-3456-7890')).toBe('6281234567890')
    expect(formatPhoneForWhatsApp('+62 812 3456')).toBe('628123456')
  })

  it('membuat link WhatsApp dengan nama, total bon, dan rincian nota', () => {
    const cust = {
      name: 'Bu Dewi',
      phone: '0812345678',
      balance: 150000,
      active: true,
    }
    const debts = [
      {
        invoiceNo: 'INV-20261015-0001',
        date: '2026-10-15T10:00:00Z',
        debtRemaining: 150000,
      } as unknown as import('../db/types').Sale,
    ]
    const url = buildWhatsAppReminderUrl(cust, debts, 'Toko Berkah')
    expect(url).toContain('https://wa.me/62812345678?text=')
    expect(decodeURIComponent(url)).toContain('Bu Dewi')
    expect(decodeURIComponent(url)).toContain('Rp 150.000')
    expect(decodeURIComponent(url)).toContain('Toko Berkah')
  })
})
