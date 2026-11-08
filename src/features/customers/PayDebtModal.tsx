import { useState } from 'react'
import { db } from '../../db/db'
import type { Customer, PaymentMethod, Rupiah, Sale } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { useToast } from '../../components/toastContext'
import { recordDebtPayment, CustomerError } from '../../services/customers'
import { printHtml } from '../../lib/printLabels'

interface Props {
  open: boolean
  customer?: Customer
  openDebts: Sale[]
  targetSaleId?: number
  onSuccess: () => void
  onClose: () => void
}

export function PayDebtModal(props: Props) {
  if (!props.open || !props.customer) return null
  return <PayDebtInner key={props.targetSaleId ?? 'all'} {...props} customer={props.customer} />
}

function PayDebtInner({
  customer,
  openDebts,
  targetSaleId,
  onSuccess,
  onClose,
}: Props & { customer: Customer }) {
  const toast = useToast()

  const targetSale = targetSaleId ? openDebts.find((d) => d.id === targetSaleId) : undefined
  const maxPayable = targetSale ? targetSale.debtRemaining : customer.balance

  const [amount, setAmount] = useState<Rupiah>(maxPayable)
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const balanceAfter = Math.max(0, customer.balance - amount)

  const handlePrintPaymentReceipt = (paid: Rupiah, affected: string[]) => {
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Bukti Pembayaran Bon</title>
  <style>
    body { font-family: monospace; font-size: 10pt; width: 48mm; margin: 0; padding: 2mm; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .divider { border-bottom: 1px dashed #000; margin: 2mm 0; }
    .bold { font-weight: bold; }
  </style>
</head>
<body>
  <div class="text-center bold">BUKTI PEMBAYARAN BON</div>
  <div class="divider"></div>
  <div>Tanggal: ${new Date().toLocaleString('id-ID')}</div>
  <div>Pelanggan: ${customer.name}</div>
  <div>Metode: ${method.toUpperCase()}</div>
  <div class="divider"></div>
  <div>Nota Terkait: ${affected.join(', ')}</div>
  <div>Nominal Dibayar: <span class="bold">${formatRupiah(paid)}</span></div>
  <div class="divider"></div>
  <div>Sisa Bon Pelanggan: <span class="bold">${formatRupiah(balanceAfter)}</span></div>
  <div class="divider"></div>
  <div class="text-center">Terima kasih atas pembayaran Anda! 🙏</div>
</body>
</html>`
    printHtml(html)
  }

  const handleSubmit = async () => {
    setError('')
    if (amount <= 0) {
      setError('Nominal pembayaran harus lebih dari 0.')
      return
    }
    if (amount > maxPayable) {
      setError(`Nominal tidak boleh melebihi sisa tagihan (${formatRupiah(maxPayable)}).`)
      return
    }

    setIsSubmitting(true)
    try {
      const res = await recordDebtPayment(db, {
        customerId: customer.id!,
        amount,
        method,
        saleId: targetSaleId,
        note: note.trim() || undefined,
      })

      toast.show(`Pembayaran bon ${formatRupiah(res.paidTotal)} berhasil dicatat`)
      handlePrintPaymentReceipt(res.paidTotal, res.affectedInvoices)
      onSuccess()
      onClose()
    } catch (e) {
      setError(e instanceof CustomerError ? e.message : 'Gagal mencatat pembayaran.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title={`Bayar Bon: ${customer.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            className="btn btn-primary btn-lg"
            onClick={handleSubmit}
            disabled={isSubmitting || amount <= 0 || amount > maxPayable}
            id="btn-konfirmasi-bayar-bon"
          >
            {isSubmitting ? 'Menyimpan...' : `Simpan Pembayaran (${formatRupiah(amount)})`}
          </button>
        </>
      }
    >
      <div className="stack">
        {error && (
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>{error}</div>
          </div>
        )}

        {/* Info Tagihan */}
        <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <div className="cell-sub">
                {targetSale ? `Khusus Nota: ${targetSale.invoiceNo}` : `Total Bon (${openDebts.length} nota tertunggak)`}
              </div>
              <div className="stat-value num" style={{ color: 'var(--warning)', marginTop: 2 }}>
                {formatRupiah(maxPayable)}
              </div>
            </div>
            <div className="text-right">
              <div className="cell-sub">Sisa Setelah Pembayaran</div>
              <div className="stat-value num" style={{ color: balanceAfter === 0 ? 'var(--success)' : 'var(--text)' }}>
                {formatRupiah(balanceAfter)}
              </div>
            </div>
          </div>
        </div>

        {/* Pilihan Metode Pembayaran */}
        <div className="field">
          <label className="field-label">Metode Pembayaran</label>
          <div className="segmented">
            <button
              type="button"
              className={method === 'cash' ? 'active' : ''}
              onClick={() => setMethod('cash')}
            >
              Tunai (Masuk Kas)
            </button>
            <button
              type="button"
              className={method === 'qris' ? 'active' : ''}
              onClick={() => setMethod('qris')}
            >
              QRIS
            </button>
            <button
              type="button"
              className={method === 'transfer' ? 'active' : ''}
              onClick={() => setMethod('transfer')}
            >
              Transfer Bank
            </button>
          </div>
        </div>

        {/* Input Nominal Pembayaran */}
        <div className="field">
          <label className="field-label">Nominal Pembayaran (Rp)</label>
          <InputRupiah value={amount} onChange={setAmount} autoFocus />
        </div>

        {/* Tombol Cepat Nominal */}
        <div className="quick-cash-grid">
          <button type="button" className="btn btn-sm" onClick={() => setAmount(maxPayable)}>
            Lunas Penuh ({formatRupiah(maxPayable)})
          </button>
          {[20000, 50000, 100000, 200000]
            .filter((nom) => nom < maxPayable)
            .map((nom) => (
              <button
                key={nom}
                type="button"
                className="btn btn-sm num"
                onClick={() => setAmount(nom)}
              >
                {formatRupiah(nom)}
              </button>
            ))}
        </div>

        {!targetSale && openDebts.length > 1 && (
          <div className="notice notice-info">
            <Icon name="tag" size={18} />
            <div>
              <strong>Alokasi Otomatis (FIFO):</strong> Pembayaran akan digunakan untuk melunasi nota-nota terlama terlebih dahulu.
            </div>
          </div>
        )}

        <div className="field">
          <label className="field-label">Catatan Pembayaran (Opsional)</label>
          <input
            className="input"
            placeholder="mis. Cicilan minggu ke-2 / ditransfer via BCA"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
