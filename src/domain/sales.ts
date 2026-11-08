import type { Rupiah } from '../db/types'
import { roundQty } from './costing'

export interface CartLineInput {
  qty: number
  conversion: number
  /** Harga final per satuan jual */
  price: Rupiah
  /** HPP per satuan dasar saat transaksi */
  costPerBase: number
}

export interface CartLineResult {
  qtyBase: number
  subtotal: Rupiah
  cogs: Rupiah
  profit: Rupiah
}

export function computeLine(line: CartLineInput): CartLineResult {
  const qtyBase = roundQty(line.qty * line.conversion)
  const subtotal = Math.round(line.qty * line.price)
  const cogs = Math.round(qtyBase * line.costPerBase)
  return { qtyBase, subtotal, cogs, profit: subtotal - cogs }
}

export interface SaleTotalsInput {
  lines: CartLineInput[]
  /** Diskon level transaksi (nominal) */
  discount?: Rupiah
  /** Uang yang diterima dari pelanggan. 0 = bon penuh. */
  cashReceived: Rupiah
}

export interface SaleTotals {
  subtotal: Rupiah
  discount: Rupiah
  total: Rupiah
  cogs: Rupiah
  profit: Rupiah
  /** Bagian yang dibayar (<= total) */
  paidAmount: Rupiah
  changeGiven: Rupiah
  /** Sisa yang menjadi bon */
  debtAmount: Rupiah
}

export function computeSaleTotals(input: SaleTotalsInput): SaleTotals {
  let subtotal = 0
  let cogs = 0
  for (const line of input.lines) {
    const r = computeLine(line)
    subtotal += r.subtotal
    cogs += r.cogs
  }
  const discount = Math.min(Math.max(input.discount ?? 0, 0), subtotal)
  const total = subtotal - discount
  const cashReceived = Math.max(input.cashReceived, 0)
  const paidAmount = Math.min(cashReceived, total)
  return {
    subtotal,
    discount,
    total,
    cogs,
    profit: total - cogs,
    paidAmount,
    changeGiven: Math.max(cashReceived - total, 0),
    debtAmount: total - paidAmount,
  }
}

export interface DebtLimitCheck {
  ok: boolean
  /** Berapa rupiah melebihi limit (0 bila aman) */
  exceededBy: Rupiah
}

/** Cek limit bon. Limit undefined = tanpa batas. */
export function checkDebtLimit(
  currentBalance: Rupiah,
  debtLimit: Rupiah | undefined,
  newDebt: Rupiah,
): DebtLimitCheck {
  if (debtLimit === undefined || newDebt <= 0) return { ok: true, exceededBy: 0 }
  const exceededBy = currentBalance + newDebt - debtLimit
  return exceededBy > 0 ? { ok: false, exceededBy } : { ok: true, exceededBy: 0 }
}
