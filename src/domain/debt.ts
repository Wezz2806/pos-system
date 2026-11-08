import type { ISODate, Rupiah } from '../db/types'

export interface OpenDebt {
  saleId: number
  date: ISODate
  debtRemaining: Rupiah
}

export interface Allocation {
  saleId: number
  amount: Rupiah
}

export interface AllocationResult {
  allocations: Allocation[]
  /** Sisa nominal yang tidak teralokasi (melebihi total bon) */
  unallocated: Rupiah
}

/** Bagi pembayaran bon ke nota tertua lebih dulu (FIFO). */
export function allocateFifo(amount: Rupiah, debts: OpenDebt[]): AllocationResult {
  const sorted = [...debts]
    .filter((d) => d.debtRemaining > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.saleId - b.saleId)

  let left = Math.max(amount, 0)
  const allocations: Allocation[] = []
  for (const d of sorted) {
    if (left <= 0) break
    const pay = Math.min(left, d.debtRemaining)
    allocations.push({ saleId: d.saleId, amount: pay })
    left -= pay
  }
  return { allocations, unallocated: left }
}

export interface OpenPurchaseDebt {
  purchaseId: number
  date: ISODate
  debtRemaining: Rupiah
}

export interface PurchaseAllocation {
  purchaseId: number
  amount: Rupiah
}

export interface PurchaseAllocationResult {
  allocations: PurchaseAllocation[]
  unallocated: Rupiah
}

/** Bagi pembayaran hutang supplier ke faktur tertua lebih dulu (FIFO). */
export function allocatePurchaseFifo(
  amount: Rupiah,
  debts: OpenPurchaseDebt[],
): PurchaseAllocationResult {
  const sorted = [...debts]
    .filter((d) => d.debtRemaining > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.purchaseId - b.purchaseId)

  let left = Math.max(amount, 0)
  const allocations: PurchaseAllocation[] = []
  for (const d of sorted) {
    if (left <= 0) break
    const pay = Math.min(left, d.debtRemaining)
    allocations.push({ purchaseId: d.purchaseId, amount: pay })
    left -= pay
  }
  return { allocations, unallocated: left }
}

/** Alokasi ke satu faktur pembelian tertentu. */
export function allocateToPurchase(
  amount: Rupiah,
  debt: OpenPurchaseDebt,
): PurchaseAllocationResult {
  const pay = Math.min(Math.max(amount, 0), debt.debtRemaining)
  return {
    allocations: pay > 0 ? [{ purchaseId: debt.purchaseId, amount: pay }] : [],
    unallocated: amount - pay,
  }
}

/** Alokasi ke satu nota tertentu (dibatasi sisa bon nota itu). */
export function allocateToSale(amount: Rupiah, debt: OpenDebt): AllocationResult {
  const pay = Math.min(Math.max(amount, 0), debt.debtRemaining)
  return {
    allocations: pay > 0 ? [{ saleId: debt.saleId, amount: pay }] : [],
    unallocated: amount - pay,
  }
}
