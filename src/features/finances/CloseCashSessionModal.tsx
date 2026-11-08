import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import type { CashSession } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { useToast } from '../../components/toastContext'
import {
  closeCashSession,
  getCashSessionSummary,
  type CashSessionSummary,
  FinanceError,
} from '../../services/finances'

interface Props {
  open: boolean
  session?: CashSession
  onClose: () => void
  onSuccess?: () => void
}

export function CloseCashSessionModal(props: Props) {
  if (!props.open || !props.session) return null
  return <CloseCashSessionInner key={props.session.id} {...props} />
}

function CloseCashSessionInner({ session, onClose, onSuccess }: Props) {
  const toast = useToast()
  const [summary, setSummary] = useState<CashSessionSummary | null>(null)
  const [countedCash, setCountedCash] = useState<number>(0)
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!session?.id) return
    getCashSessionSummary(db, session.id).then((res) => {
      if (!cancelled && res) {
        setSummary(res)
        setCountedCash(res.expectedCash)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [session?.id])

  if (loading || !summary || !session) {
    return (
      <Modal open title="Menghitung Arus Kas Sesi..." onClose={onClose}>
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Mengkalkulasi buku kas sesi kasir...
        </div>
      </Modal>
    )
  }

  const diff = countedCash - summary.expectedCash

  const handleSubmit = async () => {
    setError('')
    setIsSubmitting(true)
    try {
      const res = await closeCashSession(db, {
        sessionId: session.id!,
        countedCash,
        note: note.trim() || undefined,
      })

      toast.show(
        `Kasir berhasil ditutup (Selisih: ${res.difference! >= 0 ? '+' : ''}${formatRupiah(res.difference!)})`,
      )
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof FinanceError ? e.message : 'Gagal menutup sesi kasir.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title="Tutup Kasir (Pencocokan Kas Laci)"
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
            id="btn-konfirmasi-tutup-kasir"
          >
            {isSubmitting ? 'Memproses...' : 'Tutup Kasir Sekarang'}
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

        {/* Ringkasan Arus Kas Sesi */}
        <div className="card" style={{ background: 'var(--bg-card-subtle)', padding: '14px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px' }}>
            Rincian Arus Kas Sistem:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Modal Awal Kasir:</span>
              <span className="num font-bold">{formatRupiah(summary.openingCash)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Penjualan Tunai:</span>
              <span className="num font-bold" style={{ color: 'var(--success)' }}>
                +{formatRupiah(summary.salesCash)}
              </span>
            </div>
            {summary.debtPaymentsCash > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Pelunasan Bon Tunai:</span>
                <span className="num font-bold" style={{ color: 'var(--success)' }}>
                  +{formatRupiah(summary.debtPaymentsCash)}
                </span>
              </div>
            )}
            {summary.manualIn > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Kas Masuk Manual:</span>
                <span className="num font-bold" style={{ color: 'var(--success)' }}>
                  +{formatRupiah(summary.manualIn)}
                </span>
              </div>
            )}
            {summary.purchasesCash > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Pembelian Tunai:</span>
                <span className="num font-bold" style={{ color: 'var(--danger)' }}>
                  -{formatRupiah(summary.purchasesCash)}
                </span>
              </div>
            )}
            {summary.supplierPaymentsCash > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Bayar Hutang Supplier:</span>
                <span className="num font-bold" style={{ color: 'var(--danger)' }}>
                  -{formatRupiah(summary.supplierPaymentsCash)}
                </span>
              </div>
            )}
            {summary.expensesCash > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Biaya Operasional:</span>
                <span className="num font-bold" style={{ color: 'var(--danger)' }}>
                  -{formatRupiah(summary.expensesCash)}
                </span>
              </div>
            )}
            {summary.manualOut > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Tarik Kas / Setoran:</span>
                <span className="num font-bold" style={{ color: 'var(--danger)' }}>
                  -{formatRupiah(summary.manualOut)}
                </span>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                paddingTop: '8px',
                marginTop: '4px',
                borderTop: '1px dashed var(--border)',
                fontWeight: 700,
                fontSize: '15px',
              }}
            >
              <span>Uang Kas Seharusnya di Laci:</span>
              <span className="num" style={{ color: 'var(--primary)' }}>
                {formatRupiah(summary.expectedCash)}
              </span>
            </div>
          </div>
        </div>

        {/* Input Hitungan Fisik */}
        <div className="field">
          <label className="field-label">Hitungan Fisik Uang di Laci *</label>
          <InputRupiah
            value={countedCash}
            onChange={(val) => setCountedCash(val)}
            autoFocus
          />
        </div>

        {/* Selisih */}
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--border)',
            background:
              diff === 0
                ? 'var(--bg-card)'
                : diff > 0
                  ? 'var(--success-light)'
                  : 'var(--danger-light)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: '13px' }}>
              {diff === 0
                ? 'Kas Tepat Seimbang'
                : diff > 0
                  ? 'Selisih Kas Lebih (Surplus)'
                  : 'Selisih Kas Kurang (Minus)'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {diff === 0
                ? 'Uang fisik di laci cocok 100% dengan hitungan sistem.'
                : 'Perbedaan antara hitungan uang fisik vs pencatatan sistem.'}
            </div>
          </div>
          <div
            className="num"
            style={{
              fontSize: '18px',
              fontWeight: 700,
              color:
                diff === 0
                  ? 'var(--success)'
                  : diff > 0
                    ? 'var(--success)'
                    : 'var(--danger)',
            }}
          >
            {diff >= 0 ? '+' : ''}
            {formatRupiah(diff)}
          </div>
        </div>

        <div className="field">
          <label className="field-label">Catatan Penutupan Kas (Opsional)</label>
          <input
            className="input"
            placeholder="mis. Selisih 2.000 karena pembulatan receh"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
