import type { PosDB } from '../db/db'
import type { Customer, DebtPayment, PaymentMethod, Rupiah, Sale } from '../db/types'
import { nowISO } from '../domain/date'
import { allocateFifo, allocateToSale, type OpenDebt } from '../domain/debt'
import { formatRupiah } from '../domain/money'

export class CustomerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CustomerError'
  }
}

export interface CustomerFormData {
  id?: number
  name: string
  phone?: string
  address?: string
  debtLimit?: Rupiah
  note?: string
  active?: boolean
}

export async function saveCustomer(database: PosDB, form: CustomerFormData): Promise<number> {
  const cleanName = form.name.trim()
  if (!cleanName) {
    throw new CustomerError('Nama pelanggan wajib diisi.')
  }

  const cleanPhone = form.phone?.trim() || undefined
  const cleanAddress = form.address?.trim() || undefined
  const cleanNote = form.note?.trim() || undefined
  const limit = form.debtLimit && form.debtLimit > 0 ? form.debtLimit : undefined

  if (form.id === undefined) {
    // Cek duplikasi nama jika nama persis sama
    const existing = await database.customers
      .where('name')
      .equalsIgnoreCase(cleanName)
      .first()
    if (existing) {
      throw new CustomerError(`Pelanggan dengan nama "${cleanName}" sudah terdaftar.`)
    }

    return (await database.customers.add({
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      debtLimit: limit,
      balance: 0,
      note: cleanNote,
      active: true,
    })) as number
  } else {
    const existing = await database.customers.get(form.id)
    if (!existing) throw new CustomerError('Data pelanggan tidak ditemukan.')

    await database.customers.update(form.id, {
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      debtLimit: limit,
      note: cleanNote,
      active: form.active ?? existing.active,
    })
    return form.id
  }
}

export async function setCustomerActive(database: PosDB, id: number, active: boolean): Promise<void> {
  await database.customers.update(id, { active })
}

export interface CustomerDetail {
  customer: Customer
  openDebts: Sale[]
  paidSales: Sale[]
  payments: DebtPayment[]
}

export async function getCustomerDetail(database: PosDB, customerId: number): Promise<CustomerDetail | undefined> {
  const customer = await database.customers.get(customerId)
  if (!customer) return undefined

  const sales = await database.sales
    .where('customerId')
    .equals(customerId)
    .filter((s) => s.status === 'completed')
    .toArray()

  sales.sort((a, b) => b.date.localeCompare(a.date))

  const openDebts = sales.filter((s) => s.debtRemaining > 0)
  const paidSales = sales.filter((s) => s.debtRemaining === 0 && s.debtAmount > 0)

  const payments = await database.debtPayments
    .where('customerId')
    .equals(customerId)
    .toArray()
  payments.sort((a, b) => b.date.localeCompare(a.date))

  return { customer, openDebts, paidSales, payments }
}

export interface RecordDebtPaymentPayload {
  customerId: number
  amount: Rupiah
  method: PaymentMethod
  /** Jika diisi, pembayaran hanya dialokasikan ke nota ini. Jika undefined, dibagi secara FIFO. */
  saleId?: number
  note?: string
}

export interface RecordDebtPaymentResult {
  groupId: string
  paidTotal: Rupiah
  customerBalanceAfter: Rupiah
  affectedInvoices: string[]
}

export async function recordDebtPayment(
  database: PosDB,
  payload: RecordDebtPaymentPayload,
): Promise<RecordDebtPaymentResult> {
  if (payload.amount <= 0) {
    throw new CustomerError('Nominal pembayaran harus lebih dari 0.')
  }

  const now = nowISO()
  const groupId = `PAY-${Date.now().toString(36).toUpperCase()}`

  return database.transaction(
    'rw',
    [database.customers, database.sales, database.debtPayments, database.cashLedger],
    async () => {
      const customer = await database.customers.get(payload.customerId)
      if (!customer) throw new CustomerError('Pelanggan tidak ditemukan.')

      if (customer.balance <= 0) {
        throw new CustomerError('Pelanggan ini tidak memiliki saldo bon tertunggak.')
      }

      if (payload.amount > customer.balance) {
        throw new CustomerError(
          `Nominal pembayaran (${formatRupiah(payload.amount)}) melebihi total sisa bon pelanggan (${formatRupiah(customer.balance)}).`,
        )
      }

      // Ambil nota-nota dengan sisa bon
      const sales = await database.sales
        .where('customerId')
        .equals(payload.customerId)
        .filter((s) => s.status === 'completed' && s.debtRemaining > 0)
        .toArray()

      const openDebts: OpenDebt[] = sales.map((s) => ({
        saleId: s.id!,
        date: s.date,
        debtRemaining: s.debtRemaining,
      }))

      let allocationRes
      if (payload.saleId !== undefined) {
        const targetDebt = openDebts.find((d) => d.saleId === payload.saleId)
        if (!targetDebt) throw new CustomerError('Nota yang dipilih tidak memiliki sisa bon.')
        allocationRes = allocateToSale(payload.amount, targetDebt)
      } else {
        allocationRes = allocateFifo(payload.amount, openDebts)
      }

      if (allocationRes.allocations.length === 0) {
        throw new CustomerError('Tidak ada sisa bon yang dapat dialokasikan.')
      }

      const affectedInvoices: string[] = []
      let paidTotal = 0

      for (const alloc of allocationRes.allocations) {
        const sale = sales.find((s) => s.id === alloc.saleId)!
        const newRemaining = sale.debtRemaining - alloc.amount

        await database.sales.update(alloc.saleId, {
          debtRemaining: newRemaining,
        })

        await database.debtPayments.add({
          groupId,
          customerId: payload.customerId,
          saleId: alloc.saleId,
          amount: alloc.amount,
          date: now,
          method: payload.method,
          note: payload.note?.trim() || undefined,
        })

        affectedInvoices.push(sale.invoiceNo)
        paidTotal += alloc.amount
      }

      // Update saldo customer
      const newBalance = customer.balance - paidTotal
      await database.customers.update(payload.customerId, {
        balance: newBalance,
      })

      // Catat ke Cash Ledger jika pembayaran cicilan tunai
      if (paidTotal > 0 && payload.method === 'cash') {
        await database.cashLedger.add({
          date: now,
          type: 'debt_payment',
          amount: paidTotal,
          refType: 'debt_payment',
          refId: customer.id,
          note: `Pembayaran bon ${customer.name} (Nota: ${affectedInvoices.join(', ')})`,
        })
      }

      return {
        groupId,
        paidTotal,
        customerBalanceAfter: newBalance,
        affectedInvoices,
      }
    },
  )
}

/** Format nomor telepon Indonesia ke standar internasional 628... untuk link WhatsApp */
export function formatPhoneForWhatsApp(phone: string): string {
  let cleaned = phone.replace(/[^\d+]/g, '')
  if (cleaned.startsWith('+')) cleaned = cleaned.slice(1)
  if (cleaned.startsWith('0')) {
    cleaned = '62' + cleaned.slice(1)
  }
  return cleaned
}

/** Buat link WhatsApp pesan penagihan ramah */
export function buildWhatsAppReminderUrl(
  customer: Customer,
  openDebts: Sale[],
  storeName = 'Toko Kelontong',
): string {
  if (!customer.phone) return ''

  const phone = formatPhoneForWhatsApp(customer.phone)
  const totalBon = formatRupiah(customer.balance)

  const itemsList = openDebts
    .slice(0, 5)
    .map(
      (d) =>
        `- ${d.invoiceNo} (${new Date(d.date).toLocaleDateString('id-ID')}): sisa ${formatRupiah(d.debtRemaining)}`,
    )
    .join('\n')

  const extra = openDebts.length > 5 ? `\n...dan ${openDebts.length - 5} nota lainnya.` : ''

  const message = `Halo ${customer.name},\n\nSalam dari *${storeName}* 🙏\nSekadar mengingatkan catatan bon belanja Anda saat ini tercatat sebesar *${totalBon}*.\n\nRincian nota:\n${itemsList}${extra}\n\nPembayaran dapat dilakukan langsung di toko atau via transfer/QRIS.\nTerima kasih banyak atas kerjasamanya! 😊`

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}
