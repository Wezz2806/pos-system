import { useState } from 'react'
import { db } from '../../db/db'
import type { Product } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { adjustStock, StockError } from '../../services/stockOpname'

interface Props {
  open: boolean
  product?: Product
  onClose: () => void
  onSuccess?: () => void
}

export function QuickAdjustModal(props: Props) {
  if (!props.open || !props.product) return null
  return <QuickAdjustInner key={props.product.id} {...props} />
}

function QuickAdjustInner({ product, onClose, onSuccess }: Props) {
  const toast = useToast()
  const [type, setType] = useState<'decrease' | 'increase'>('decrease')
  const [qty, setQty] = useState(1)
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!product) return null

  const deltaQty = type === 'decrease' ? -Math.abs(qty) : Math.abs(qty)
  const resultingStock = Math.round((product.stock + deltaQty) * 1000) / 1000

  const handleSubmit = async () => {
    setError('')
    if (qty <= 0) {
      setError('Kuantitas penyesuaian harus lebih dari 0.')
      return
    }
    if (!reason.trim()) {
      setError('Alasan penyesuaian wajib diisi (mis. Rusak, Kadaluarsa, Hilang).')
      return
    }

    setIsSubmitting(true)
    try {
      await adjustStock(db, {
        productId: product.id!,
        deltaQty,
        reason: reason.trim(),
      })

      toast.show(
        `Stok ${product.name} disesuaikan (${deltaQty > 0 ? '+' : ''}${deltaQty} ${product.baseUnit})`,
      )
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof StockError ? e.message : 'Gagal menyesuaikan stok.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title={`Penyesuaian Stok Cepat: ${product.name}`}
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
            id="btn-konfirmasi-adjust-stok"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan Penyesuaian'}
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
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Stok Saat Ini</div>
              <div style={{ fontSize: '18px', fontWeight: 700 }} className="num">
                {product.stock} {product.baseUnit}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Stok Setelah Penyesuaian</div>
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  color: resultingStock < 0 ? 'var(--danger)' : 'var(--primary)',
                }}
                className="num"
              >
                {resultingStock} {product.baseUnit}
              </div>
            </div>
          </div>
        </div>

        <div className="field">
          <label className="field-label">Arah Penyesuaian</label>
          <div className="btn-group" style={{ width: '100%' }}>
            <button
              type="button"
              className={`btn ${type === 'decrease' ? 'btn-primary' : 'btn-outline'}`}
              style={{ flex: 1 }}
              onClick={() => setType('decrease')}
            >
              <Icon name="trash" size={14} /> Kurangi Stok (-)
            </button>
            <button
              type="button"
              className={`btn ${type === 'increase' ? 'btn-primary' : 'btn-outline'}`}
              style={{ flex: 1 }}
              onClick={() => setType('increase')}
            >
              <Icon name="plus" size={14} /> Tambah Stok (+)
            </button>
          </div>
        </div>

        <div className="field">
          <label className="field-label">Jumlah ({product.baseUnit}) *</label>
          <input
            type="number"
            min="0.1"
            step={product.allowDecimal ? '0.1' : '1'}
            className="input"
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
            autoFocus
          />
        </div>

        <div className="field">
          <label className="field-label">Alasan Penyesuaian *</label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
            {type === 'decrease' ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  onClick={() => setReason('Kemasan rusak / bocor')}
                >
                  Kemasan rusak
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  onClick={() => setReason('Kadaluarsa / expired')}
                >
                  Kadaluarsa
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  onClick={() => setReason('Hilang / selisih rak')}
                >
                  Hilang
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  onClick={() => setReason('Digunakan sendiri')}
                >
                  Pakai sendiri
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  onClick={() => setReason('Bonus dari supplier')}
                >
                  Bonus supplier
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  onClick={() => setReason('Ditemukan stok terselip')}
                >
                  Stok terselip
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  onClick={() => setReason('Koreksi salah hitung')}
                >
                  Koreksi hitung
                </button>
              </>
            )}
          </div>
          <input
            className="input"
            placeholder="Tuliskan keterangan detail..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
