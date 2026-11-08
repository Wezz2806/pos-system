import type { PosDB } from '../db/db'
import type { ISODate, Purchase, PurchaseItem, Rupiah, Supplier } from '../db/types'
import { nowISO } from '../domain/date'
import { nextDocNumber } from '../db/counters'
import { costPerBaseFromPurchase, movingAverageCost, roundQty } from '../domain/costing'

export class PurchaseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PurchaseError'
  }
}

export interface PurchaseItemDraft {
  productId: number
  productUnitId: number
  productName: string
  unitName: string
  conversion: number
  qty: number
  unitCost: Rupiah
}

export interface SavePurchasePayload {
  refNo?: string
  date?: ISODate
  supplierId?: number
  items: PurchaseItemDraft[]
  paidAmount: Rupiah
  paymentMethod?: 'cash' | 'transfer'
  note?: string
  sessionId?: number
}

export async function savePurchase(database: PosDB, payload: SavePurchasePayload): Promise<Purchase> {
  if (!payload.items || payload.items.length === 0) {
    throw new PurchaseError('Daftar barang masuk tidak boleh kosong.')
  }

  for (const item of payload.items) {
    if (item.qty <= 0) {
      throw new PurchaseError(`Kuantitas untuk "${item.productName}" harus lebih dari 0.`)
    }
    if (item.unitCost < 0) {
      throw new PurchaseError(`Harga beli untuk "${item.productName}" tidak boleh negatif.`)
    }
  }

  // Hitung total dan baris item
  const calculatedItems = payload.items.map((item) => {
    const qtyBase = roundQty(item.qty * item.conversion)
    const costPerBase = costPerBaseFromPurchase(item.unitCost, item.conversion)
    const subtotal = Math.round(item.qty * item.unitCost)
    return {
      ...item,
      qtyBase,
      costPerBase,
      subtotal,
    }
  })

  const total = calculatedItems.reduce((sum, item) => sum + item.subtotal, 0)
  const paidAmount = Math.max(0, Math.min(payload.paidAmount, total))
  const debtRemaining = total - paidAmount
  const paymentMethod = payload.paymentMethod ?? 'cash'

  if (debtRemaining > 0 && !payload.supplierId) {
    throw new PurchaseError('Supplier wajib dipilih jika pembelian memiliki sisa pembayaran tempo (hutang).')
  }

  const now = payload.date || nowISO()

  return database.transaction(
    'rw',
    [
      database.purchases,
      database.purchaseItems,
      database.products,
      database.stockMovements,
      database.suppliers,
      database.cashLedger,
      database.counters,
    ],
    async () => {
      let supplier: Supplier | undefined
      if (payload.supplierId) {
        supplier = await database.suppliers.get(payload.supplierId)
        if (!supplier) {
          throw new PurchaseError('Data supplier tidak ditemukan.')
        }
      }

      let refNo = payload.refNo?.trim()
      if (!refNo) {
        refNo = await nextDocNumber(database, 'PB')
        while (await database.purchases.where('refNo').equals(refNo).first()) {
          refNo = await nextDocNumber(database, 'PB')
        }
      }

      const purchaseRecord: Purchase = {
        refNo,
        date: now,
        supplierId: payload.supplierId,
        total,
        paidAmount,
        debtRemaining,
        note: payload.note?.trim() || undefined,
        status: 'completed',
      }

      const purchaseId = (await database.purchases.add(purchaseRecord)) as number
      purchaseRecord.id = purchaseId

      // Simpan purchaseItems dan update stok + HPP moving average
      for (const item of calculatedItems) {
        const pItem: PurchaseItem = {
          purchaseId,
          productId: item.productId,
          productUnitId: item.productUnitId,
          productName: item.productName,
          unitName: item.unitName,
          conversion: item.conversion,
          qty: item.qty,
          qtyBase: item.qtyBase,
          unitCost: item.unitCost,
          costPerBase: item.costPerBase,
          subtotal: item.subtotal,
        }
        await database.purchaseItems.add(pItem)

        const prod = await database.products.get(item.productId)
        if (prod) {
          // Hitung HPP moving average baru
          const newCost = movingAverageCost(prod.stock, prod.costPrice, item.qtyBase, item.costPerBase)
          const newStock = roundQty(prod.stock + item.qtyBase)

          await database.products.update(item.productId, {
            stock: newStock,
            costPrice: newCost,
            updatedAt: now,
          })

          await database.stockMovements.add({
            productId: item.productId,
            date: now,
            type: 'purchase',
            qtyBase: item.qtyBase,
            stockAfter: newStock,
            costPerBase: item.costPerBase,
            refType: 'purchase',
            refId: purchaseId,
            note: `Pembelian ${refNo} (${supplier ? supplier.name : 'Tunai'})`,
          })
        }
      }

      // Catat ke Cash Ledger jika ada pengeluaran kas tunai
      if (paidAmount > 0 && paymentMethod === 'cash') {
        await database.cashLedger.add({
          date: now,
          type: 'purchase',
          amount: -paidAmount,
          refType: 'purchase',
          refId: purchaseId,
          sessionId: payload.sessionId,
          note: `Pembelian ${refNo}${supplier ? ` ke ${supplier.name}` : ''}`,
        })
      }

      // Tambahkan sisa hutang ke saldo supplier jika ada hutang
      if (debtRemaining > 0 && supplier) {
        await database.suppliers.update(supplier.id!, {
          balance: supplier.balance + debtRemaining,
        })
      }

      return purchaseRecord
    },
  )
}

export async function voidPurchase(
  database: PosDB,
  purchaseId: number,
  reason: string,
): Promise<Purchase> {
  const cleanReason = reason.trim()
  if (!cleanReason) {
    throw new PurchaseError('Alasan pembatalan pembelian wajib diisi.')
  }

  const now = nowISO()

  return database.transaction(
    'rw',
    [
      database.purchases,
      database.purchaseItems,
      database.products,
      database.stockMovements,
      database.suppliers,
      database.supplierPayments,
      database.cashLedger,
    ],
    async () => {
      const purchase = await database.purchases.get(purchaseId)
      if (!purchase) {
        throw new PurchaseError('Faktur pembelian tidak ditemukan.')
      }
      if (purchase.status === 'void') {
        throw new PurchaseError('Faktur pembelian ini sudah dibatalkan sebelumnya.')
      }

      // Cek apakah sudah ada pembayaran hutang terhadap faktur ini
      const payments = await database.supplierPayments
        .where('purchaseId')
        .equals(purchaseId)
        .count()
      if (payments > 0) {
        throw new PurchaseError(
          'Faktur pembelian tidak dapat dibatalkan karena sudah terdapat riwayat pembayaran hutang terkait.',
        )
      }

      const items = await database.purchaseItems
        .where('purchaseId')
        .equals(purchaseId)
        .toArray()

      // Balikkan stok produk
      for (const item of items) {
        const prod = await database.products.get(item.productId)
        if (prod) {
          const newStock = roundQty(prod.stock - item.qtyBase)
          await database.products.update(item.productId, {
            stock: newStock,
            updatedAt: now,
          })

          await database.stockMovements.add({
            productId: item.productId,
            date: now,
            type: 'purchase_void',
            qtyBase: -item.qtyBase,
            stockAfter: newStock,
            costPerBase: item.costPerBase,
            refType: 'purchase',
            refId: purchaseId,
            note: `Batal Pembelian ${purchase.refNo}: ${cleanReason}`,
          })
        }
      }

      // Balikkan kas jika sebelumnya dibayar secara tunai
      if (purchase.paidAmount > 0) {
        // Cari apakah ada transaksi cashLedger terkait
        const cashEntry = await database.cashLedger
          .where('refId')
          .equals(purchaseId)
          .filter((c) => c.type === 'purchase')
          .first()

        if (cashEntry) {
          await database.cashLedger.add({
            date: now,
            type: 'purchase_void',
            amount: purchase.paidAmount, // pengembalian kas (+ masuk)
            refType: 'purchase',
            refId: purchaseId,
            note: `Batal Pembelian ${purchase.refNo}: ${cleanReason}`,
          })
        }
      }

      // Kurangi hutang supplier jika sebelumnya ada tempo
      if (purchase.debtRemaining > 0 && purchase.supplierId) {
        const supplier = await database.suppliers.get(purchase.supplierId)
        if (supplier) {
          const newBalance = Math.max(0, supplier.balance - purchase.debtRemaining)
          await database.suppliers.update(purchase.supplierId, {
            balance: newBalance,
          })
        }
      }

      const updatedNote = purchase.note
        ? `${purchase.note} [BATAL: ${cleanReason}]`
        : `[BATAL: ${cleanReason}]`

      await database.purchases.update(purchaseId, {
        status: 'void',
        note: updatedNote,
      })

      purchase.status = 'void'
      purchase.note = updatedNote
      return purchase
    },
  )
}

export interface PurchaseDetail {
  purchase: Purchase
  items: PurchaseItem[]
  supplier?: Supplier
  payments: import('../db/types').SupplierPayment[]
}

export async function getPurchaseDetail(
  database: PosDB,
  purchaseId: number,
): Promise<PurchaseDetail | undefined> {
  const purchase = await database.purchases.get(purchaseId)
  if (!purchase) return undefined

  const items = await database.purchaseItems
    .where('purchaseId')
    .equals(purchaseId)
    .toArray()

  let supplier: Supplier | undefined
  if (purchase.supplierId) {
    supplier = await database.suppliers.get(purchase.supplierId)
  }

  const payments = await database.supplierPayments
    .where('purchaseId')
    .equals(purchaseId)
    .toArray()

  return {
    purchase,
    items,
    supplier,
    payments,
  }
}

export async function getRecentPurchases(
  database: PosDB,
  limit = 50,
): Promise<Array<Purchase & { supplierName?: string; itemCount: number }>> {
  const purchases = await database.purchases
    .orderBy('id')
    .reverse()
    .limit(limit)
    .toArray()

  const result: Array<Purchase & { supplierName?: string; itemCount: number }> = []

  for (const p of purchases) {
    let supplierName: string | undefined
    if (p.supplierId) {
      const s = await database.suppliers.get(p.supplierId)
      supplierName = s?.name
    }

    const itemCount = await database.purchaseItems
      .where('purchaseId')
      .equals(p.id!)
      .count()

    result.push({
      ...p,
      supplierName,
      itemCount,
    })
  }

  return result
}
