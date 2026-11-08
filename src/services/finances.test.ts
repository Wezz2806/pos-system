import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import {
  saveExpense,
  deleteExpense,
  openCashSession,
  getCashSessionSummary,
  closeCashSession,
  addManualCashAdjustment,
  FinanceError,
} from './finances'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`finances-test-${n++}`)
})

describe('saveExpense & deleteExpense', () => {
  it('mencatat biaya operasional dan arus kas keluar di cashLedger', async () => {
    const exp = await saveExpense(db, {
      category: 'Listrik & Air',
      amount: 150000,
      note: 'Token listrik PLN',
    })

    expect(exp.id).toBeDefined()
    expect(exp.amount).toBe(150000)

    const ledger = await db.cashLedger.where('type').equals('expense').toArray()
    expect(ledger.length).toBe(1)
    expect(ledger[0].amount).toBe(-150000)

    // Hapus pengeluaran
    await deleteExpense(db, exp.id!)

    expect(await db.expenses.get(exp.id!)).toBeUndefined()
    expect(await db.cashLedger.where('type').equals('expense').count()).toBe(0)
  })
})

describe('Cash Session / Tutup Kas', () => {
  it('membuka sesi kasir dan menghitung kas akhir serta selisih fisik saat tutup kas', async () => {
    // 1. Buka sesi kasir dengan modal 200.000
    const session = await openCashSession(db, {
      openingCash: 200000,
      note: 'Shift Pagi',
    })
    expect(session.status).toBe('open')

    // Coba buka lagi saat masih open -> harus ditolak
    await expect(openCashSession(db, { openingCash: 100000 })).rejects.toBeInstanceOf(FinanceError)

    // 2. Simulasi transaksi dalam sesi ini:
    // a. Penjualan tunai +100.000
    await db.cashLedger.add({
      date: '2026-10-15T09:00:00Z',
      type: 'sale',
      amount: 100000,
      sessionId: session.id,
      note: 'Penjualan INV-001',
    })

    // b. Bayar cicilan bon pelanggan +50.000
    await db.cashLedger.add({
      date: '2026-10-15T10:00:00Z',
      type: 'debt_payment',
      amount: 50000,
      sessionId: session.id,
      note: 'Cicilan bon',
    })

    // c. Pengeluaran beli plastik kresek -15.000
    await saveExpense(db, {
      category: 'Plastik & Kantong',
      amount: 15000,
      sessionId: session.id,
    })

    // Expected cash = 200.000 (modal) + 100.000 (jual) + 50.000 (bon) - 15.000 (biaya) = 335.000
    const summary = await getCashSessionSummary(db, session.id!)
    expect(summary?.expectedCash).toBe(335000)
    expect(summary?.salesCash).toBe(100000)
    expect(summary?.expensesCash).toBe(15000)

    // 3. Tutup kasir dengan hitungan fisik 340.000 (selisih lebih +5.000)
    const closed = await closeCashSession(db, {
      sessionId: session.id!,
      countedCash: 340000,
      note: 'Ada kelebihan tip pelanggan 5rb',
    })

    expect(closed.status).toBe('closed')
    expect(closed.expectedCash).toBe(335000)
    expect(closed.countedCash).toBe(340000)
    expect(closed.difference).toBe(5000)
  })

  it('mendukung penyesuaian manual kas (tarik uang / tambah modal)', async () => {
    const session = await openCashSession(db, { openingCash: 100000 })

    // Tarik uang kas untuk setoran bank -50.000
    const adj = await addManualCashAdjustment(db, {
      sessionId: session.id,
      type: 'manual_out',
      amount: 50000,
      note: 'Setor ke rekening bank BCA',
    })
    expect(adj.amount).toBe(-50000)

    const summary = await getCashSessionSummary(db, session.id!)
    expect(summary?.expectedCash).toBe(50000) // 100.000 - 50.000
  })
})
