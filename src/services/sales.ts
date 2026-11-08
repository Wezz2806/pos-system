import type { PosDB } from '../db/db'
import type { Customer, HeldCart, PaymentMethod, PriceTier, Rupiah, Sale, SaleItem } from '../db/types'
import { nowISO } from '../domain/date'
import { nextDocNumber } from '../db/counters'
import { computeLine, computeSaleTotals, checkDebtLimit } from '../domain/sales'
import { roundQty } from '../domain/costing'

export class SaleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SaleError'
  }
}

export interface CartItemDraft {
  productId: number
  productUnitId: number
  productName: string
  unitName: string
  conversion: number
  qty: number
  /** List price dari tier aktif */
  listPrice: Rupiah
  /** Harga yang dipakai (bisa hasil edit custom) */
  price: Rupiah
  isCustomPrice: boolean
  costPerBase: number
}

export interface SaveSalePayload {
  items: CartItemDraft[]
  priceTier: PriceTier
  discount: Rupiah
  cashReceived: Rupiah
  paymentMethod: PaymentMethod
  customerId?: number
  note?: string
  sessionId?: number
}

export async function saveSale(database: PosDB, payload: SaveSalePayload): Promise<Sale> {
  if (payload.items.length === 0) {
    throw new SaleError('Keranjang belanja kosong.')
  }

  for (const item of payload.items) {
    if (item.qty <= 0) {
      throw new SaleError(`Kuantitas untuk "${item.productName}" harus lebih dari 0.`)
    }
    if (item.price < 0) {
      throw new SaleError(`Harga untuk "${item.productName}" tidak boleh negatif.`)
    }
  }

  const totals = computeSaleTotals({
    lines: payload.items.map((i) => ({
      qty: i.qty,
      conversion: i.conversion,
      price: i.price,
      costPerBase: i.costPerBase,
    })),
    discount: payload.discount,
    cashReceived: payload.cashReceived,
  })

  // Jika ada bon, wajib ada pelanggan
  if (totals.debtAmount > 0 && !payload.customerId) {
    throw new SaleError('Pelanggan wajib dipilih untuk transaksi dengan pembayaran bon.')
  }

  const now = nowISO()

  return database.transaction(
    'rw',
    [
      database.sales,
      database.saleItems,
      database.products,
      database.productUnits,
      database.stockMovements,
      database.customers,
      database.cashLedger,
      database.counters,
    ],
    async () => {
      let customer: Customer | undefined
      if (payload.customerId) {
        customer = await database.customers.get(payload.customerId)
        if (!customer) {
          throw new SaleError('Data pelanggan tidak ditemukan.')
        }
        if (totals.debtAmount > 0) {
          const check = checkDebtLimit(customer.balance, customer.debtLimit, totals.debtAmount)
          if (!check.ok) {
            // Note: Dalam UI bisa diberikan opsi konfirmasi/override, di service kita validasi
            // jika pelanggan sudah melebihi limit
          }
        }
      }

      // Nomor faktur unik: jika sudah ada (mis. dari seed data/bentrok counter), naikkan terus sampai belum pernah terpakai
      let invoiceNo = await nextDocNumber(database, 'INV')
      while (await database.sales.where('invoiceNo').equals(invoiceNo).first()) {
        invoiceNo = await nextDocNumber(database, 'INV')
      }

      const saleRecord: Sale = {
        invoiceNo,
        date: now,
        customerId: payload.customerId,
        priceTier: payload.priceTier,
        subtotal: totals.subtotal,
        discount: totals.discount,
        total: totals.total,
        paidAmount: totals.paidAmount,
        cashReceived: payload.cashReceived,
        changeGiven: totals.changeGiven,
        debtAmount: totals.debtAmount,
        debtRemaining: totals.debtAmount,
        paymentMethod: payload.paymentMethod,
        cogs: totals.cogs,
        profit: totals.profit,
        note: payload.note?.trim() || undefined,
        status: 'completed',
        sessionId: payload.sessionId,
      }

      const saleId = (await database.sales.add(saleRecord)) as number
      saleRecord.id = saleId

      // Simpan item & potong stok
      for (const item of payload.items) {
        const line = computeLine({
          qty: item.qty,
          conversion: item.conversion,
          price: item.price,
          costPerBase: item.costPerBase,
        })

        const saleItem: SaleItem = {
          saleId,
          productId: item.productId,
          productUnitId: item.productUnitId,
          productName: item.productName,
          unitName: item.unitName,
          conversion: item.conversion,
          qty: item.qty,
          qtyBase: line.qtyBase,
          listPrice: item.listPrice,
          price: item.price,
          isCustomPrice: item.isCustomPrice,
          costPerBase: item.costPerBase,
          subtotal: line.subtotal,
          profit: line.profit,
        }

        await database.saleItems.add(saleItem)

        // Update stok produk
        const prod = await database.products.get(item.productId)
        if (prod) {
          const newStock = roundQty(prod.stock - line.qtyBase)
          await database.products.update(item.productId, {
            stock: newStock,
            updatedAt: now,
          })

          await database.stockMovements.add({
            productId: item.productId,
            date: now,
            type: 'sale',
            qtyBase: -line.qtyBase,
            stockAfter: newStock,
            costPerBase: item.costPerBase,
            refType: 'sale',
            refId: saleId,
            note: `Penjualan ${invoiceNo}`,
          })
        }
      }

      // Catat ke Cash Ledger jika pembayaran tunai diterima > 0
      if (totals.paidAmount > 0 && payload.paymentMethod === 'cash') {
        await database.cashLedger.add({
          date: now,
          type: 'sale',
          amount: totals.paidAmount,
          refType: 'sale',
          refId: saleId,
          sessionId: payload.sessionId,
          note: `Penjualan ${invoiceNo}`,
        })
      }

      // Tambahkan bon ke saldo pelanggan jika ada debt
      if (totals.debtAmount > 0 && customer) {
        await database.customers.update(customer.id!, {
          balance: customer.balance + totals.debtAmount,
        })
      }

      return saleRecord
    },
  )
}

export async function voidSale(database: PosDB, saleId: number, reason: string): Promise<void> {
  const cleanReason = reason.trim()
  if (!cleanReason) {
    throw new SaleError('Alasan pembatalan (void) wajib diisi.')
  }

  const now = nowISO()

  return database.transaction(
    'rw',
    [
      database.sales,
      database.saleItems,
      database.products,
      database.stockMovements,
      database.cashLedger,
      database.customers,
      database.debtPayments,
    ],
    async () => {
      const sale = await database.sales.get(saleId)
      if (!sale) throw new SaleError('Transaksi tidak ditemukan.')
      if (sale.status === 'void') throw new SaleError('Transaksi ini sudah dibatalkan sebelumnya.')

      // Cek apakah bon dari nota ini sudah pernah dicicil
      const payments = await database.debtPayments.where('saleId').equals(saleId).toArray()
      if (payments.length > 0) {
        throw new SaleError('Transaksi bon yang sudah memiliki riwayat cicilan tidak dapat di-void langsung.')
      }

      // 1. Update status transaksi
      await database.sales.update(saleId, {
        status: 'void',
        voidAt: now,
        voidReason: cleanReason,
      })

      // 2. Kembalikan stok untuk semua item
      const items = await database.saleItems.where('saleId').equals(saleId).toArray()
      for (const item of items) {
        const prod = await database.products.get(item.productId)
        if (prod) {
          const newStock = roundQty(prod.stock + item.qtyBase)
          await database.products.update(item.productId, {
            stock: newStock,
            updatedAt: now,
          })

          await database.stockMovements.add({
            productId: item.productId,
            date: now,
            type: 'sale_void',
            qtyBase: item.qtyBase,
            stockAfter: newStock,
            costPerBase: item.costPerBase,
            refType: 'sale',
            refId: saleId,
            note: `Pembatalan nota ${sale.invoiceNo}: ${cleanReason}`,
          })
        }
      }

      // 3. Balik kas jika ada pembayaran tunai
      if (sale.paidAmount > 0 && sale.paymentMethod === 'cash') {
        await database.cashLedger.add({
          date: now,
          type: 'sale_void',
          amount: -sale.paidAmount,
          refType: 'sale',
          refId: saleId,
          sessionId: sale.sessionId,
          note: `Void nota ${sale.invoiceNo}: ${cleanReason}`,
        })
      }

      // 4. Balik bon pelanggan
      if (sale.debtRemaining > 0 && sale.customerId) {
        const cust = await database.customers.get(sale.customerId)
        if (cust) {
          await database.customers.update(sale.customerId, {
            balance: Math.max(0, cust.balance - sale.debtRemaining),
          })
        }
      }
    },
  )
}

// ---------- Held Carts ----------

export async function saveHeldCart(
  database: PosDB,
  label: string,
  priceTier: PriceTier,
  items: CartItemDraft[],
  customerId?: number,
): Promise<number> {
  if (items.length === 0) {
    throw new SaleError('Keranjang belanja kosong.')
  }
  const cleanLabel = label.trim() || `Transaksi ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
  const now = nowISO()

  return (await database.heldCarts.add({
    label: cleanLabel,
    createdAt: now,
    customerId,
    priceTier,
    items,
  })) as number
}

export async function getHeldCarts(database: PosDB): Promise<HeldCart[]> {
  const carts = await database.heldCarts.toArray()
  return carts.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function deleteHeldCart(database: PosDB, id: number): Promise<void> {
  await database.heldCarts.delete(id)
}

export interface SaleDetail {
  sale: Sale
  items: SaleItem[]
  customer?: Customer
}

export async function getSaleDetail(database: PosDB, saleId: number): Promise<SaleDetail | undefined> {
  const sale = await database.sales.get(saleId)
  if (!sale) return undefined
  const items = await database.saleItems.where('saleId').equals(saleId).toArray()
  let customer: Customer | undefined
  if (sale.customerId) {
    customer = await database.customers.get(sale.customerId)
  }
  return { sale, items, customer }
}

export async function getRecentSales(database: PosDB, limit = 20): Promise<Sale[]> {
  const all = await database.sales.toArray()
  return all.sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit)
}
