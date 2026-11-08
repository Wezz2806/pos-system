import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { formatQty, formatRupiah } from '../../domain/money'
import { formatDateShort } from '../../domain/date'
import {
  getWriteOffDetail,
  voidWriteOff,
  WriteOffError,
  WRITE_OFF_REASON_LABELS,
} from '../../services/writeOffs'

interface Props {
  open: boolean
  writeOffId?: number
  onClose: () => void
}

export function WriteOffDetailModal({ open, writeOffId, onClose }: Props) {
  const toast = useToast()
  const detail = useLiveQuery(
    () => (writeOffId !== undefined ? getWriteOffDetail(db, writeOffId) : undefined),
    [writeOffId],
  )
  const [isVoiding, setIsVoiding] = useState(false)
  const [error, setError] = useState('')

  if (!open || writeOffId === undefined) return null

  const handleVoid = async () => {
    if (
      !confirm('Batalkan retur ini? Stok barang akan dikembalikan dan kerugian dihapus dari laporan.')
    ) {
      return
    }
    setError('')
    setIsVoiding(true)
    try {
      await voidWriteOff(db, writeOffId)
      toast.show('Retur dibatalkan, stok dikembalikan')
      onClose()
    } catch (e) {
      setError(e instanceof WriteOffError ? e.message : 'Gagal membatalkan retur.')
    } finally {
      setIsVoiding(false)
    }
  }

  const wo = detail?.writeOff

  return (
    <Modal
      open
      title={wo ? `Retur ${wo.docNo}` : 'Detail Retur'}
      onClose={onClose}
      footer={
        <>
          {wo?.status === 'completed' && (
            <button
              type="button"
              className="btn btn-outline"
              style={{ color: 'var(--danger)' }}
              onClick={handleVoid}
              disabled={isVoiding}
            >
              <Icon name="trash" size={14} /> Batalkan Retur
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Tutup
          </button>
        </>
      }
    >
      {!detail || !wo ? (
        <div className="empty">
          <p>Memuat…</p>
        </div>
      ) : (
        <div className="stack">
          {error && (
            <div className="notice notice-error">
              <Icon name="alert" size={18} />
              <div>{error}</div>
            </div>
          )}
          <div className="summary-list">
            <div className="summary-row">
              <span className="muted">Tanggal</span>
              <span>{formatDateShort(wo.date)}</span>
            </div>
            <div className="summary-row">
              <span className="muted">Alasan</span>
              <span className="badge badge-warning">{WRITE_OFF_REASON_LABELS[wo.reason]}</span>
            </div>
            <div className="summary-row">
              <span className="muted">Status</span>
              {wo.status === 'void' ? (
                <span className="badge badge-danger">Dibatalkan</span>
              ) : (
                <span className="badge badge-success">Tercatat</span>
              )}
            </div>
            {wo.note && (
              <div className="summary-row">
                <span className="muted">Catatan</span>
                <span>{wo.note}</span>
              </div>
            )}
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Barang</th>
                  <th scope="col" className="right">
                    Jumlah
                  </th>
                  <th scope="col" className="right">
                    HPP
                  </th>
                  <th scope="col" className="right">
                    Kerugian
                  </th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((it) => (
                  <tr key={it.id}>
                    <td className="cell-main">{it.productName}</td>
                    <td className="right num">
                      {formatQty(it.qtyBase)} {it.baseUnit}
                    </td>
                    <td className="right num">{formatRupiah(it.costPerBase)}</td>
                    <td className="right num" style={{ color: 'var(--danger)', fontWeight: 700 }}>
                      {formatRupiah(it.loss)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="summary-total">
            <span>Total Kerugian (tanpa pendapatan)</span>
            <span className="num">{formatRupiah(wo.totalLoss)}</span>
          </div>
        </div>
      )}
    </Modal>
  )
}
