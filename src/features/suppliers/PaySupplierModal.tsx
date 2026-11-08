import { useState } from 'react'
import { db } from '../../db/db'
import type { Purchase, Supplier } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { formatRupiah } from '../../domain/money'
import { formatDateShort } from '../../domain/date'
import { recordSupplierPayment, SupplierError } from '../../services/suppliers'

interface Props {
  open: boolean
  supplier?: Supplier
  openPurchases: Purchase[]
  onClose: () => void
  onSuccess?: () => void
}

export function PaySupplierModal(props: Props) {
  if (!props.open || !props.supplier) return null
  return <PaySupplierInner key={props.supplier.id} {...props} />
}

function PaySupplierInner({ supplier, openPurchases, onClose, onSuccess }: Props) {
  const toast = useToast()
  const [amount, setAmount] = useState(supplier?.balance ?? 0)
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash')
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<number | undefined>(undefined)
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!supplier) return null

  const handleSelectAll = () => {
    setSelectedPurchaseId(undefined)
    setAmount(supplier.balance)
  }

  const handleSelectPurchase = (p: Purchase) => {
    setSelectedPurchaseId(p.id)
    setAmount(p.debtRemaining)
  }

  const handleSubmit = async () => {
    setError('')
    if (amount <= 0) {
      setError('Nominal pembayaran harus lebih dari 0.')
      return
    }

    setIsSubmitting(true)
    try {
      const res = await recordSupplierPayment(db, {
        supplierId: supplier.id!,
        amount,
        method,
        purchaseId: selectedPurchaseId,
        note: note.trim() || undefined,
      })

      toast.show(`Pembayaran hutang supplier berhasil dicatat (${formatRupiah(res.allocatedTotal)})`)
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof SupplierError ? e.message : 'Gagal mencatat pembayaran hutang supplier.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title={`Bayar Hutang: ${supplier.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={isSubmitting}
            id="btn-konfirmasi-bayar-supplier"
          >
            {isSubmitting ? 'Memproses...' : `Bayar ${formatRupiah(amount)}`}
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

        <div className="card" style={{ background: 'var(--bg-card-subtle)', padding: '12px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Total Hutang Dagang</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--danger)' }} className="num">
                {formatRupiah(supplier.balance)}
              </div>
            </div>
            <button type="button" className="btn btn-sm btn-subtle" onClick={handleSelectAll}>
              Lunasi Semua
            </button>
          </div>
        </div>

        {openPurchases.length > 0 && (
          <div>
            <label className="field-label" style={{ marginBottom: '6px' }}>
              Pilih Faktur yang Ingin Dibayar
            </label>
            <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--radius)',
                  border: `1px solid ${selectedPurchaseId === undefined ? 'var(--primary)' : 'var(--border)'}`,
                  background: selectedPurchaseId === undefined ? 'var(--primary-light)' : 'var(--bg-card)',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
                onClick={handleSelectAll}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>Semua Faktur (Otomatis Tertua / FIFO)</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Bagi nominal bayar ke faktur paling lama dulu
                  </div>
                </div>
                <span className="badge badge-info">FIFO</span>
              </div>

              {openPurchases.map((p) => {
                const isSelected = selectedPurchaseId === p.id
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 'var(--radius)',
                      border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                      background: isSelected ? 'var(--primary-light)' : 'var(--bg-card)',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                    onClick={() => handleSelectPurchase(p)}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '13px' }} className="num">
                        {p.refNo}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {formatDateShort(p.date)}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sisa Tagihan</div>
                      <div style={{ fontWeight: 700, color: 'var(--danger)', fontSize: '13px' }} className="num">
                        {formatRupiah(p.debtRemaining)}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <div className="field">
          <label className="field-label">Nominal Pembayaran *</label>
          <InputRupiah
            value={amount}
            onChange={(val) => setAmount(val)}
            autoFocus
          />
        </div>

        <div className="field">
          <label className="field-label">Metode Pembayaran</label>
          <div className="btn-group" style={{ width: '100%' }}>
            <button
              type="button"
              className={`btn ${method === 'cash' ? 'btn-primary' : 'btn-outline'}`}
              style={{ flex: 1 }}
              onClick={() => setMethod('cash')}
            >
              <Icon name="cash" size={16} /> Tunai (Kas Keluar)
            </button>
            <button
              type="button"
              className={`btn ${method === 'transfer' ? 'btn-primary' : 'btn-outline'}`}
              style={{ flex: 1 }}
              onClick={() => setMethod('transfer')}
            >
              <Icon name="card" size={16} /> Transfer Bank
            </button>
          </div>
        </div>

        <div className="field">
          <label className="field-label">Catatan / Bukti Bayar</label>
          <input
            className="input"
            placeholder="mis. Diserahkan ke sales, No. ref transfer BCA"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
