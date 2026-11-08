import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { formatDateShort } from '../../domain/date'
import { useToast } from '../../components/toastContext'
import { getPurchaseDetail, voidPurchase, type PurchaseDetail, PurchaseError } from '../../services/purchases'

interface Props {
  open: boolean
  purchaseId?: number
  onClose: () => void
  onVoidSuccess?: () => void
}

export function PurchaseDetailModal(props: Props) {
  if (!props.open || !props.purchaseId) return null
  return <PurchaseDetailInner key={props.purchaseId} {...props} />
}

function PurchaseDetailInner({ purchaseId, onClose, onVoidSuccess }: Props) {
  const toast = useToast()
  const [detail, setDetail] = useState<PurchaseDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [voidModalOpen, setVoidModalOpen] = useState(false)
  const [voidReason, setVoidReason] = useState('')
  const [isVoiding, setIsVoiding] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!purchaseId) return
      setLoading(true)
      const res = await getPurchaseDetail(db, purchaseId)
      if (!cancelled) {
        setDetail(res ?? null)
        setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [purchaseId])

  if (loading || !detail) {
    return (
      <Modal open title="Memuat Faktur Pembelian..." onClose={onClose}>
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Memuat data faktur...
        </div>
      </Modal>
    )
  }

  const { purchase, items, supplier } = detail
  const isVoid = purchase.status === 'void'

  const handleConfirmVoid = async () => {
    setError('')
    if (!voidReason.trim()) {
      setError('Alasan pembatalan faktur wajib diisi.')
      return
    }

    setIsVoiding(true)
    try {
      await voidPurchase(db, purchase.id!, voidReason)
      toast.show(`Faktur pembelian ${purchase.refNo} berhasil dibatalkan`)
      onVoidSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof PurchaseError ? e.message : 'Gagal membatalkan faktur pembelian.')
    } finally {
      setIsVoiding(false)
    }
  }

  return (
    <>
      <Modal
        open
        title={`Faktur Pembelian: ${purchase.refNo}`}
        onClose={onClose}
        footer={
          <>
            <button className="btn" onClick={onClose}>
              Tutup
            </button>
            {!isVoid && (
              <button
                className="btn btn-outline"
                style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }}
                onClick={() => setVoidModalOpen(true)}
              >
                <Icon name="trash" size={16} /> Batalkan Faktur (Void)
              </button>
            )}
          </>
        }
      >
        <div className="stack">
          {isVoid && (
            <div className="notice notice-error">
              <Icon name="alert" size={18} />
              <div>
                <strong>FAKTUR DIBATALKAN (VOID)</strong>
                <div>{purchase.note || 'Stok dan saldo hutang telah dikembalikan.'}</div>
              </div>
            </div>
          )}

          {/* Ringkasan Header */}
          <div className="card" style={{ background: 'var(--bg-card-subtle)', padding: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Supplier / Distributor</div>
                <div style={{ fontWeight: 600 }}>{supplier ? supplier.name : 'Tunai Tanpa Supplier'}</div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Tanggal Penerimaan</div>
                <div style={{ fontWeight: 600 }}>{formatDateShort(purchase.date)}</div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Belanja</div>
                <div style={{ fontSize: '18px', fontWeight: 700 }} className="num">
                  {formatRupiah(purchase.total)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Status Pembayaran</div>
                <div>
                  {isVoid ? (
                    <span className="badge badge-danger">Batal</span>
                  ) : purchase.debtRemaining === 0 ? (
                    <span className="badge badge-success">Lunas</span>
                  ) : (
                    <span className="badge badge-warning">
                      Tempo (Sisa {formatRupiah(purchase.debtRemaining)})
                    </span>
                  )}
                </div>
              </div>
            </div>
            {purchase.note && (
              <div style={{ marginTop: '10px', fontSize: '13px', color: 'var(--text-muted)' }}>
                Catatan: {purchase.note}
              </div>
            )}
          </div>

          {/* Rincian Item */}
          <table className="table" style={{ fontSize: '13px' }}>
            <thead>
              <tr>
                <th>Produk</th>
                <th>Satuan</th>
                <th style={{ textAlign: 'right' }}>Qty</th>
                <th style={{ textAlign: 'right' }}>Harga Beli</th>
                <th style={{ textAlign: 'right' }}>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.productName}</div>
                    {item.conversion > 1 && (
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Konversi: {item.qtyBase} unit dasar
                      </div>
                    )}
                  </td>
                  <td>{item.unitName}</td>
                  <td style={{ textAlign: 'right' }} className="num">
                    {item.qty}
                  </td>
                  <td style={{ textAlign: 'right' }} className="num">
                    {formatRupiah(item.unitCost)}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }} className="num">
                    {formatRupiah(item.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} style={{ textAlign: 'right', fontWeight: 600 }}>
                  Total:
                </td>
                <td style={{ textAlign: 'right', fontWeight: 700 }} className="num">
                  {formatRupiah(purchase.total)}
                </td>
              </tr>
              <tr>
                <td colSpan={4} style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                  Dibayar Saat Pembelian:
                </td>
                <td style={{ textAlign: 'right', color: 'var(--success)' }} className="num">
                  {formatRupiah(purchase.paidAmount)}
                </td>
              </tr>
              {purchase.debtRemaining > 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 600 }}>
                    Sisa Hutang:
                  </td>
                  <td style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 700 }} className="num">
                    {formatRupiah(purchase.debtRemaining)}
                  </td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
      </Modal>

      {/* Modal Konfirmasi Void */}
      {voidModalOpen && (
        <Modal
          open
          title={`Konfirmasi Batalkan Faktur ${purchase.refNo}`}
          onClose={() => setVoidModalOpen(false)}
          footer={
            <>
              <button className="btn" onClick={() => setVoidModalOpen(false)} disabled={isVoiding}>
                Kembali
              </button>
              <button
                className="btn btn-primary"
                style={{ background: 'var(--danger)' }}
                onClick={handleConfirmVoid}
                disabled={isVoiding}
              >
                {isVoiding ? 'Membatalkan...' : 'Ya, Batalkan Faktur'}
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
            <p style={{ fontSize: '14px', lineHeight: 1.5 }}>
              Pembatalan faktur akan <strong>mengurangi kembali stok barang masuk</strong>, membalikkan kas yang
              keluar, dan membatalkan sisa hutang ke supplier terkait.
            </p>
            <div className="field">
              <label className="field-label">Alasan Pembatalan *</label>
              <input
                className="input"
                placeholder="mis. Salah input qty, Barang retur total ke supplier"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                autoFocus
              />
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
