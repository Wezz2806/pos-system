import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import { saveSale, voidSale, saveHeldCart, getHeldCarts, deleteHeldCart, SaleError, type CartItemDraft } from './sales'
import { saveProduct } from './products'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`sales-test-${n++}`)
})

async function setupDemoProductsAndCustomer() {
  // 1. Indomie (satuan: pcs konversi 1, dus konversi 40)
  const indomieForm = {
    ...emptyProductForm(),
    name: 'Indomie Goreng',
    costPrice: 2900,
    stock: 100, // 100 pcs
    minStock: 10,
    units: [
      {
        ...emptyUnit(true),
        name: 'pcs',
        conversion: 1,
        priceRetail: 3500,
        priceSemi: 3300,
        priceWholesale: 3150,
        barcodes: ['1111111111111'],
      },
      {
        ...emptyUnit(false),
        name: 'dus',
        conversion: 40,
        priceRetail: 135000,
        priceSemi: 129000,
        priceWholesale: 124000,
        barcodes: ['2222222222222'],
      },
    ],
  }
  const indomieId = await saveProduct(db, indomieForm)
  const units = await db.productUnits.where('productId').equals(indomieId).toArray()
  const unitPcs = units.find((u) => u.name === 'pcs')!
  const unitDus = units.find((u) => u.name === 'dus')!

  // 2. Customer Bu Sari (limit 500.000)
  const customerId = (await db.customers.add({
    name: 'Bu Sari',
    phone: '081234567890',
    debtLimit: 500000,
    balance: 0,
    active: true,
  })) as number

  return { indomieId, unitPcs, unitDus, customerId }
}

describe('saveSale', () => {
  it('berhasil transaksi tunai dengan kembalian', async () => {
    const { indomieId, unitPcs } = await setupDemoProductsAndCustomer()

    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 2,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    }

    const sale = await saveSale(db, {
      items: [item],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 10000,
      paymentMethod: 'cash',
    })

    expect(sale.id).toBeDefined()
    expect(sale.invoiceNo).toMatch(/^INV-\d{8}-0001$/)
    expect(sale.subtotal).toBe(7000)
    expect(sale.total).toBe(7000)
    expect(sale.paidAmount).toBe(7000)
    expect(sale.changeGiven).toBe(3000)
    expect(sale.debtAmount).toBe(0)
    expect(sale.status).toBe('completed')

    // Cek stok produk berkurang dari 100 menjadi 98
    const prod = await db.products.get(indomieId)
    expect(prod?.stock).toBe(98)

    // Cek stock movements
    const moves = await db.stockMovements.where('productId').equals(indomieId).toArray()
    const saleMove = moves.find((m) => m.type === 'sale')
    expect(saleMove).toBeDefined()
    expect(saleMove?.qtyBase).toBe(-2)
    expect(saleMove?.stockAfter).toBe(98)

    // Cek cash ledger masuk 7000
    const ledger = await db.cashLedger.toArray()
    expect(ledger).toHaveLength(1)
    expect(ledger[0].amount).toBe(7000)
    expect(ledger[0].type).toBe('sale')
  })

  it('berhasil potong stok untuk satuan dus (konversi 40)', async () => {
    const { indomieId, unitDus } = await setupDemoProductsAndCustomer()

    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitDus.id!,
      productName: 'Indomie Goreng',
      unitName: 'dus',
      conversion: 40,
      qty: 2, // 2 dus = 80 pcs
      listPrice: 135000,
      price: 135000,
      isCustomPrice: false,
      costPerBase: 2900,
    }

    await saveSale(db, {
      items: [item],
      priceTier: 'retail',
      discount: 10000,
      cashReceived: 260000,
      paymentMethod: 'cash',
    })

    const prod = await db.products.get(indomieId)
    expect(prod?.stock).toBe(20) // 100 - 80 = 20
  })

  it('transaksi non-tunai (QRIS) tidak menambah cash ledger tunai', async () => {
    const { indomieId, unitPcs } = await setupDemoProductsAndCustomer()

    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 2,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    }

    await saveSale(db, {
      items: [item],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 7000,
      paymentMethod: 'qris',
    })

    const ledger = await db.cashLedger.toArray()
    expect(ledger).toHaveLength(0) // Tidak masuk kas tunai laci
  })

  it('transaksi sebagian bayar & sebagian bon menambah saldo hutang pelanggan', async () => {
    const { indomieId, unitPcs, customerId } = await setupDemoProductsAndCustomer()

    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 10,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    } // Subtotal 35.000

    const sale = await saveSale(db, {
      items: [item],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 15000, // Bayar 15.000 tunai
      paymentMethod: 'cash',
      customerId,
    })

    expect(sale.paidAmount).toBe(15000)
    expect(sale.debtAmount).toBe(20000)
    expect(sale.debtRemaining).toBe(20000)

    const cust = await db.customers.get(customerId)
    expect(cust?.balance).toBe(20000)

    const ledger = await db.cashLedger.toArray()
    expect(ledger).toHaveLength(1)
    expect(ledger[0].amount).toBe(15000)
  })

  it('menolak transaksi bon tanpa pelanggan', async () => {
    const { indomieId, unitPcs } = await setupDemoProductsAndCustomer()

    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 2,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    }

    await expect(
      saveSale(db, {
        items: [item],
        priceTier: 'retail',
        discount: 0,
        cashReceived: 0, // Bon penuh tapi customerId tidak ada
        paymentMethod: 'cash',
      }),
    ).rejects.toBeInstanceOf(SaleError)
  })

  it('menangani tabrakan invoiceNo jika nomor sudah ada sebelumnya', async () => {
    const { indomieId, unitPcs } = await setupDemoProductsAndCustomer()
    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 1,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    }

    // Buat manual penjualan pertama dengan nomor 0001
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    await db.sales.add({
      invoiceNo: `INV-${today}-0001`,
      date: new Date().toISOString(),
      priceTier: 'retail',
      subtotal: 3500,
      discount: 0,
      total: 3500,
      paidAmount: 3500,
      cashReceived: 3500,
      changeGiven: 0,
      debtAmount: 0,
      debtRemaining: 0,
      paymentMethod: 'cash',
      cogs: 2900,
      profit: 600,
      status: 'completed',
    })

    // saveSale harus otomatis mendeteksi bahwa 0001 sudah ada dan loncat ke 0002 tanpa error
    const s2 = await saveSale(db, {
      items: [item],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 5000,
      paymentMethod: 'cash',
    })

    expect(s2.invoiceNo).toBe(`INV-${today}-0002`)
  })
})

describe('voidSale', () => {
  it('berhasil membatalkan transaksi: stok pulih, kas dibalik, bon dikurangi', async () => {
    const { indomieId, unitPcs, customerId } = await setupDemoProductsAndCustomer()

    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 5,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    } // Subtotal 17.500

    const sale = await saveSale(db, {
      items: [item],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 7500, // Bayar 7.500, sisa 10.000 bon
      paymentMethod: 'cash',
      customerId,
    })

    // Cek kondisi sebelum void:
    // Stok: 100 - 5 = 95
    // Saldo customer: 10.000
    // Saldo kas: 7.500
    expect((await db.products.get(indomieId))?.stock).toBe(95)
    expect((await db.customers.get(customerId))?.balance).toBe(10000)

    // Lakukan void
    await voidSale(db, sale.id!, 'Barang salah ambil / pelanggan membatalkan')

    const voidedSale = await db.sales.get(sale.id!)
    expect(voidedSale?.status).toBe('void')
    expect(voidedSale?.voidReason).toBe('Barang salah ambil / pelanggan membatalkan')

    // Stok kembali utuh 100
    expect((await db.products.get(indomieId))?.stock).toBe(100)

    // Stock movement tercatat sale_void (+5)
    const moves = await db.stockMovements.where('productId').equals(indomieId).toArray()
    const voidMove = moves.find((m) => m.type === 'sale_void')
    expect(voidMove?.qtyBase).toBe(5)
    expect(voidMove?.stockAfter).toBe(100)

    // Kas tercatat keluar -7500
    const ledgers = await db.cashLedger.toArray()
    const voidLedger = ledgers.find((l) => l.type === 'sale_void')
    expect(voidLedger?.amount).toBe(-7500)

    // Saldo bon customer kembali ke 0
    expect((await db.customers.get(customerId))?.balance).toBe(0)
  })

  it('menolak void untuk transaksi yang sudah di-void', async () => {
    const { indomieId, unitPcs } = await setupDemoProductsAndCustomer()
    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 1,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    }
    const sale = await saveSale(db, {
      items: [item],
      priceTier: 'retail',
      discount: 0,
      cashReceived: 3500,
      paymentMethod: 'cash',
    })

    await voidSale(db, sale.id!, 'Salah input')
    await expect(voidSale(db, sale.id!, 'Coba lagi')).rejects.toBeInstanceOf(SaleError)
  })
})

describe('heldCarts', () => {
  it('bisa simpan, baca, dan hapus transaksi hold', async () => {
    const { indomieId, unitPcs } = await setupDemoProductsAndCustomer()
    const item: CartItemDraft = {
      productId: indomieId,
      productUnitId: unitPcs.id!,
      productName: 'Indomie Goreng',
      unitName: 'pcs',
      conversion: 1,
      qty: 3,
      listPrice: 3500,
      price: 3500,
      isCustomPrice: false,
      costPerBase: 2900,
    }

    const heldId = await saveHeldCart(db, 'Pelanggan baju biru', 'retail', [item])
    expect(heldId).toBeDefined()

    const list = await getHeldCarts(db)
    expect(list).toHaveLength(1)
    expect(list[0].label).toBe('Pelanggan baju biru')

    await deleteHeldCart(db, heldId)
    expect(await getHeldCarts(db)).toHaveLength(0)
  })
})
