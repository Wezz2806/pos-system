import type { PosDB } from '../db/db'
import type { CashLedger, CashSession, Expense, ISODate, Rupiah } from '../db/types'
import { nowISO } from '../domain/date'

export class FinanceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FinanceError'
  }
}

export interface SaveExpensePayload {
  date?: ISODate
  category: string
  amount: Rupiah
  note?: string
  sessionId?: number
}

export async function saveExpense(database: PosDB, payload: SaveExpensePayload): Promise<Expense> {
  const cleanCat = payload.category.trim()
  if (!cleanCat) {
    throw new FinanceError('Kategori pengeluaran wajib diisi.')
  }
  if (payload.amount <= 0) {
    throw new FinanceError('Nominal pengeluaran harus lebih dari 0.')
  }

  const now = payload.date || nowISO()

  return database.transaction('rw', [database.expenses, database.cashLedger], async () => {
    const expenseRecord: Expense = {
      date: now,
      category: cleanCat,
      amount: payload.amount,
      note: payload.note?.trim() || undefined,
    }

    const expId = (await database.expenses.add(expenseRecord)) as number
    expenseRecord.id = expId

    // Catat arus kas keluar di cashLedger (nominal negatif)
    await database.cashLedger.add({
      date: now,
      type: 'expense',
      amount: -payload.amount,
      refType: 'expense',
      refId: expId,
      sessionId: payload.sessionId,
      note: `${cleanCat}${payload.note ? `: ${payload.note}` : ''}`,
    })

    return expenseRecord
  })
}

export async function deleteExpense(database: PosDB, expenseId: number): Promise<void> {
  return database.transaction('rw', [database.expenses, database.cashLedger], async () => {
    const exp = await database.expenses.get(expenseId)
    if (!exp) throw new FinanceError('Data pengeluaran tidak ditemukan.')

    // Hapus atau balikkan entri cashLedger terkait
    const ledger = await database.cashLedger
      .where('refId')
      .equals(expenseId)
      .filter((c) => c.type === 'expense')
      .first()

    if (ledger) {
      await database.cashLedger.delete(ledger.id!)
    }

    await database.expenses.delete(expenseId)
  })
}

export interface OpenSessionPayload {
  openingCash: Rupiah
  note?: string
}

export async function openCashSession(
  database: PosDB,
  payload: OpenSessionPayload,
): Promise<CashSession> {
  if (payload.openingCash < 0) {
    throw new FinanceError('Modal awal kasir tidak boleh negatif.')
  }

  const now = nowISO()

  return database.transaction('rw', [database.cashSessions, database.cashLedger], async () => {
    const activeSession = await database.cashSessions
      .where('status')
      .equals('open')
      .first()

    if (activeSession) {
      throw new FinanceError('Masih terdapat sesi kasir yang sedang aktif. Harap tutup kasir terlebih dahulu.')
    }

    const session: CashSession = {
      openedAt: now,
      openingCash: payload.openingCash,
      status: 'open',
      note: payload.note?.trim() || undefined,
    }

    const sessionId = (await database.cashSessions.add(session)) as number
    session.id = sessionId

    // Catat modal awal ke cashLedger
    await database.cashLedger.add({
      date: now,
      type: 'opening',
      amount: payload.openingCash,
      sessionId,
      note: 'Modal Awal Kasir',
    })

    return session
  })
}

export async function getCurrentCashSession(database: PosDB): Promise<CashSession | undefined> {
  return database.cashSessions
    .where('status')
    .equals('open')
    .first()
}

export interface CashSessionSummary {
  session: CashSession
  openingCash: Rupiah
  salesCash: Rupiah
  debtPaymentsCash: Rupiah
  purchasesCash: Rupiah
  supplierPaymentsCash: Rupiah
  expensesCash: Rupiah
  manualIn: Rupiah
  manualOut: Rupiah
  expectedCash: Rupiah
  transactionsCount: number
}

export async function getCashSessionSummary(
  database: PosDB,
  sessionId: number,
): Promise<CashSessionSummary | undefined> {
  const session = await database.cashSessions.get(sessionId)
  if (!session) return undefined

  const entries = await database.cashLedger
    .where('sessionId')
    .equals(sessionId)
    .toArray()

  let salesCash = 0
  let debtPaymentsCash = 0
  let purchasesCash = 0
  let supplierPaymentsCash = 0
  let expensesCash = 0
  let manualIn = 0
  let manualOut = 0

  for (const entry of entries) {
    switch (entry.type) {
      case 'sale':
      case 'sale_void':
        salesCash += entry.amount
        break
      case 'debt_payment':
        debtPaymentsCash += entry.amount
        break
      case 'purchase':
      case 'purchase_void':
        purchasesCash += Math.abs(entry.amount) // tampilkan positif untuk breakdown pengeluaran
        break
      case 'supplier_payment':
        supplierPaymentsCash += Math.abs(entry.amount)
        break
      case 'expense':
        expensesCash += Math.abs(entry.amount)
        break
      case 'manual_in':
        manualIn += entry.amount
        break
      case 'manual_out':
        manualOut += Math.abs(entry.amount)
        break
    }
  }

  // Kas yang seharusnya ada di laci:
  // Modal awal + penjualan tunai + cicilan bon + manual masuk - pembelian tunai - bayar hutang supplier - biaya operasional - manual keluar
  const expectedCash =
    session.openingCash +
    salesCash +
    debtPaymentsCash +
    manualIn -
    purchasesCash -
    supplierPaymentsCash -
    expensesCash -
    manualOut

  return {
    session,
    openingCash: session.openingCash,
    salesCash,
    debtPaymentsCash,
    purchasesCash,
    supplierPaymentsCash,
    expensesCash,
    manualIn,
    manualOut,
    expectedCash,
    transactionsCount: entries.length,
  }
}

export interface CloseSessionPayload {
  sessionId: number
  countedCash: Rupiah
  note?: string
}

export async function closeCashSession(
  database: PosDB,
  payload: CloseSessionPayload,
): Promise<CashSession> {
  if (payload.countedCash < 0) {
    throw new FinanceError('Jumlah uang fisik tidak boleh negatif.')
  }

  const now = nowISO()

  return database.transaction('rw', [database.cashSessions, database.cashLedger], async () => {
    const summary = await getCashSessionSummary(database, payload.sessionId)
    if (!summary) {
      throw new FinanceError('Data sesi kasir tidak ditemukan.')
    }
    if (summary.session.status === 'closed') {
      throw new FinanceError('Sesi kasir ini sudah ditutup sebelumnya.')
    }

    const difference = payload.countedCash - summary.expectedCash

    const updateData: Partial<CashSession> = {
      closedAt: now,
      expectedCash: summary.expectedCash,
      countedCash: payload.countedCash,
      difference,
      note: payload.note?.trim() || summary.session.note,
      status: 'closed',
    }

    await database.cashSessions.update(payload.sessionId, updateData)

    return {
      ...summary.session,
      ...updateData,
    } as CashSession
  })
}

export interface ManualCashAdjustmentPayload {
  type: 'manual_in' | 'manual_out'
  amount: Rupiah
  note: string
  sessionId?: number
}

export async function addManualCashAdjustment(
  database: PosDB,
  payload: ManualCashAdjustmentPayload,
): Promise<CashLedger> {
  const cleanNote = payload.note.trim()
  if (!cleanNote) {
    throw new FinanceError('Keterangan mutasi kas wajib diisi.')
  }
  if (payload.amount <= 0) {
    throw new FinanceError('Nominal mutasi kas harus lebih dari 0.')
  }

  const now = nowISO()
  const signedAmount = payload.type === 'manual_in' ? payload.amount : -payload.amount

  const entry: CashLedger = {
    date: now,
    type: payload.type,
    amount: signedAmount,
    sessionId: payload.sessionId,
    note: cleanNote,
  }

  const id = (await database.cashLedger.add(entry)) as number
  entry.id = id
  return entry
}

export async function getRecentCashSessions(
  database: PosDB,
  limit = 30,
): Promise<CashSession[]> {
  return database.cashSessions
    .orderBy('id')
    .reverse()
    .limit(limit)
    .toArray()
}
