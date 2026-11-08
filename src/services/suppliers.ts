import type { PosDB } from '../db/db'
import type { ISODate, Purchase, Rupiah, Supplier, SupplierPayment } from '../db/types'
import { nowISO } from '../domain/date'
import { allocatePurchaseFifo, allocateToPurchase, type OpenPurchaseDebt } from '../domain/debt'

export class SupplierError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SupplierError'
  }
}

export interface SupplierFormData {
  id?: number
  name: string
  phone?: string
  address?: string
  active?: boolean
}

export async function saveSupplier(database: PosDB, form: SupplierFormData): Promise<number> {
  const cleanName = form.name.trim()
  if (!cleanName) {
    throw new SupplierError('Nama supplier wajib diisi.')
  }

  const cleanPhone = form.phone?.trim() || undefined
  const cleanAddress = form.address?.trim() || undefined

  if (form.id === undefined) {
    const existing = await database.suppliers
      .where('name')
      .equalsIgnoreCase(cleanName)
      .first()
    if (existing) {
      throw new SupplierError(`Supplier dengan nama "${cleanName}" sudah terdaftar.`)
    }

    return (await database.suppliers.add({
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      balance: 0,
      active: true,
    })) as number
  } else {
    const existing = await database.suppliers.get(form.id)
    if (!existing) throw new SupplierError('Data supplier tidak ditemukan.')

    await database.suppliers.update(form.id, {
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      active: form.active ?? existing.active,
    })
    return form.id
  }
}

export async function setSupplierActive(database: PosDB, id: number, active: boolean): Promise<void> {
  await database.suppliers.update(id, { active })
}

export interface SupplierDetail {
  supplier: Supplier
  openPurchases: Purchase[]
  purchaseHistory: Purchase[]
  payments: SupplierPayment[]
}

export async function getSupplierDetail(
  database: PosDB,
  supplierId: number,
): Promise<SupplierDetail | undefined> {
  const supplier = await database.suppliers.get(supplierId)
  if (!supplier) return undefined

  const purchases = await database.purchases
    .where('supplierId')
    .equals(supplierId)
    .filter((p) => p.status === 'completed')
    .toArray()

  purchases.sort((a, b) => b.date.localeCompare(a.date))

  const openPurchases = purchases.filter((p) => p.debtRemaining > 0)
  const purchaseHistory = purchases

  const payments = await database.supplierPayments
    .where('supplierId')
    .equals(supplierId)
    .toArray()
  payments.sort((a, b) => b.date.localeCompare(a.date))

  return {
    supplier,
    openPurchases,
    purchaseHistory,
    payments,
  }
}

export interface RecordSupplierPaymentPayload {
  supplierId: number
  amount: Rupiah
  method: 'cash' | 'transfer'
  /** Jika bayar nota tertentu, isi purchaseId. Jika kosong, gunakan sistem FIFO (nota tertua). */
  purchaseId?: number
  note?: string
  sessionId?: number
  date?: ISODate
}

export async function recordSupplierPayment(
  database: PosDB,
  payload: RecordSupplierPaymentPayload,
): Promise<{ paymentGroupId: string; allocatedTotal: Rupiah }> {
  if (payload.amount <= 0) {
    throw new SupplierError('Nominal pembayaran hutang harus lebih dari 0.')
  }

  const now = payload.date || nowISO()
  const paymentGroupId = `SP-${Date.now()}`

  return database.transaction(
    'rw',
    [
      database.suppliers,
      database.purchases,
      database.supplierPayments,
      database.cashLedger,
    ],
    async () => {
      const supplier = await database.suppliers.get(payload.supplierId)
      if (!supplier) {
        throw new SupplierError('Data supplier tidak ditemukan.')
      }

      if (supplier.balance <= 0) {
        throw new SupplierError('Supplier ini tidak memiliki tagihan hutang yang belum lunas.')
      }

      let allocResult: {
        allocations: Array<{ purchaseId: number; amount: Rupiah }>
        unallocated: Rupiah
      }

      if (payload.purchaseId) {
        const purchase = await database.purchases.get(payload.purchaseId)
        if (!purchase || purchase.supplierId !== payload.supplierId || purchase.status !== 'completed') {
          throw new SupplierError('Faktur pembelian tidak valid atau sudah dibatalkan.')
        }
        if (purchase.debtRemaining <= 0) {
          throw new SupplierError('Faktur pembelian ini sudah lunas.')
        }

        allocResult = allocateToPurchase(payload.amount, {
          purchaseId: purchase.id!,
          date: purchase.date,
          debtRemaining: purchase.debtRemaining,
        })
      } else {
        const openPurchases = await database.purchases
          .where('supplierId')
          .equals(payload.supplierId)
          .filter((p) => p.status === 'completed' && p.debtRemaining > 0)
          .toArray()

        const debts: OpenPurchaseDebt[] = openPurchases.map((p) => ({
          purchaseId: p.id!,
          date: p.date,
          debtRemaining: p.debtRemaining,
        }))

        allocResult = allocatePurchaseFifo(payload.amount, debts)
      }

      if (allocResult.allocations.length === 0) {
        throw new SupplierError('Tidak ada hutang yang dapat dibayarkan dengan nominal tersebut.')
      }

      let allocatedTotal = 0

      for (const alloc of allocResult.allocations) {
        const purchase = await database.purchases.get(alloc.purchaseId)
        if (!purchase) continue

        const newRemaining = Math.max(0, purchase.debtRemaining - alloc.amount)
        await database.purchases.update(alloc.purchaseId, {
          debtRemaining: newRemaining,
        })

        const paymentRecord: SupplierPayment = {
          groupId: paymentGroupId,
          supplierId: payload.supplierId,
          purchaseId: alloc.purchaseId,
          amount: alloc.amount,
          date: now,
          method: payload.method,
          note: payload.note?.trim() || undefined,
        }

        await database.supplierPayments.add(paymentRecord)
        allocatedTotal += alloc.amount
      }

      // Update saldo hutang supplier
      const newBalance = Math.max(0, supplier.balance - allocatedTotal)
      await database.suppliers.update(payload.supplierId, {
        balance: newBalance,
      })

      // Catat ke Cash Ledger jika pembayaran secara tunai (kas keluar -> nilai bertanda negatif)
      if (payload.method === 'cash') {
        await database.cashLedger.add({
          date: now,
          type: 'supplier_payment',
          amount: -allocatedTotal,
          refType: 'supplier_payment',
          refId: payload.supplierId,
          sessionId: payload.sessionId,
          note: `Bayar hutang supplier ${supplier.name}${payload.note ? ` - ${payload.note}` : ''}`,
        })
      }

      return {
        paymentGroupId,
        allocatedTotal,
      }
    },
  )
}
