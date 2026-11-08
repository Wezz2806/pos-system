import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { formatRupiah } from '../../domain/money'
import { formatDateShort } from '../../domain/date'
import { getCashSessionSummary, type CashSessionSummary } from '../../services/finances'

interface Props {
  open: boolean
  sessionId?: number
  onClose: () => void
}

export function SessionDetailModal(props: Props) {
  if (!props.open || !props.sessionId) return null
  return <SessionDetailInner key={props.sessionId} {...props} />
}

function SessionDetailInner({ sessionId, onClose }: Props) {
  const [summary, setSummary] = useState<CashSessionSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    if (!sessionId) return
    getCashSessionSummary(db, sessionId).then((res) => {
      if (!cancelled) {
        setSummary(res ?? null)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  if (loading || !summary) {
    return (
      <Modal open title="Memuat Detail Sesi..." onClose={onClose}>
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Memuat rincian sesi kasir...
        </div>
      </Modal>
    )
  }

  const { session } = summary
  const isClosed = session.status === 'closed'
  const diff = session.difference ?? 0

  return (
    <Modal
      open
      title={`Rincian Sesi Kasir #${session.id}`}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Tutup
        </button>
      }
    >
      <div className="stack">
        <div className="card" style={{ background: 'var(--bg-card-subtle)', padding: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Waktu Buka</div>
              <div style={{ fontWeight: 600 }}>{formatDateShort(session.openedAt)}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Waktu Tutup</div>
              <div style={{ fontWeight: 600 }}>
                {session.closedAt ? formatDateShort(session.closedAt) : 'Masih Berjalan (Open)'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Status Sesi</div>
              <div>
                {isClosed ? (
                  <span className="badge badge-success">Ditutup</span>
                ) : (
                  <span className="badge badge-info">Aktif (Open)</span>
                )}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Catatan Kasir</div>
              <div style={{ fontWeight: 600 }}>{session.note || '-'}</div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Modal Awal Kasir:</span>
            <span className="num font-bold">{formatRupiah(summary.openingCash)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Total Penjualan Tunai:</span>
            <span className="num font-bold" style={{ color: 'var(--success)' }}>
              +{formatRupiah(summary.salesCash)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Pelunasan Bon Tunai:</span>
            <span className="num font-bold" style={{ color: 'var(--success)' }}>
              +{formatRupiah(summary.debtPaymentsCash)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Kas Masuk Manual:</span>
            <span className="num font-bold" style={{ color: 'var(--success)' }}>
              +{formatRupiah(summary.manualIn)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Pembelian Tunai:</span>
            <span className="num font-bold" style={{ color: 'var(--danger)' }}>
              -{formatRupiah(summary.purchasesCash)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Bayar Hutang Supplier:</span>
            <span className="num font-bold" style={{ color: 'var(--danger)' }}>
              -{formatRupiah(summary.supplierPaymentsCash)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Biaya Operasional:</span>
            <span className="num font-bold" style={{ color: 'var(--danger)' }}>
              -{formatRupiah(summary.expensesCash)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Tarik Kas / Setoran:</span>
            <span className="num font-bold" style={{ color: 'var(--danger)' }}>
              -{formatRupiah(summary.manualOut)}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              paddingTop: '8px',
              borderTop: '1px solid var(--border)',
              fontWeight: 700,
              fontSize: '14px',
            }}
          >
            <span>Kas Seharusnya (Sistem):</span>
            <span className="num">{formatRupiah(summary.expectedCash)}</span>
          </div>

          {isClosed && (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 700,
                  fontSize: '14px',
                }}
              >
                <span>Uang Fisik Dihitung:</span>
                <span className="num">{formatRupiah(session.countedCash ?? 0)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 700,
                  fontSize: '14px',
                  color:
                    diff === 0
                      ? 'var(--success)'
                      : diff > 0
                        ? 'var(--success)'
                        : 'var(--danger)',
                }}
              >
                <span>Selisih Fisik:</span>
                <span className="num">
                  {diff >= 0 ? '+' : ''}
                  {formatRupiah(diff)}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
