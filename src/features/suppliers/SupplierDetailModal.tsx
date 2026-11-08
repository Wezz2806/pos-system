import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import type { Supplier } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { formatDateShort } from '../../domain/date'
import { getSupplierDetail, type SupplierDetail } from '../../services/suppliers'

interface Props {
  open: boolean
  supplierId?: number
  onClose: () => void
  onPayDebt: (supplier: Supplier) => void
  onEdit: (supplier: Supplier) => void
}

export function SupplierDetailModal(props: Props) {
  if (!props.open || !props.supplierId) return null
  return <SupplierDetailInner key={props.supplierId} {...props} />
}

function SupplierDetailInner({ supplierId, onClose, onPayDebt, onEdit }: Props) {
  const [detail, setDetail] = useState<SupplierDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'open' | 'history' | 'payments'>('open')

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!supplierId) return
      setLoading(true)
      const res = await getSupplierDetail(db, supplierId)
      if (!cancelled) {
        setDetail(res ?? null)
        setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [supplierId])

  if (loading || !detail) {
    return (
      <Modal open title="Memuat Detail Supplier..." onClose={onClose}>
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Memuat data...
        </div>
      </Modal>
    )
  }

  const { supplier, openPurchases, purchaseHistory, payments } = detail

  return (
    <Modal
      open
      title={`Detail Supplier: ${supplier.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Tutup
          </button>
          <button
            className="btn btn-outline"
            onClick={() => {
              onClose()
              onEdit(supplier)
            }}
          >
            <Icon name="edit" size={16} /> Ubah Data
          </button>
          {supplier.balance > 0 && (
            <button
              className="btn btn-primary"
              onClick={() => {
                onClose()
                onPayDebt(supplier)
              }}
            >
              <Icon name="cash" size={16} /> Bayar Hutang
            </button>
          )}
        </>
      }
    >
      <div className="stack">
        {/* Ringkasan Supplier */}
        <div className="card" style={{ background: 'var(--bg-card-subtle)', padding: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No. Telepon / Sales</div>
              <div style={{ fontWeight: 600 }}>{supplier.phone || '-'}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Alamat Gudang</div>
              <div style={{ fontWeight: 600 }}>{supplier.address || '-'}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sisa Hutang Belum Lunas</div>
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  color: supplier.balance > 0 ? 'var(--danger)' : 'var(--success)',
                }}
                className="num"
              >
                {formatRupiah(supplier.balance)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Pembelian Barang</div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--primary)' }} className="num">
                {formatRupiah(
                  purchaseHistory
                    .filter((p) => p.status === 'completed')
                    .reduce((acc, p) => acc + p.total, 0),
                )}
              </div>
              <div className="cell-sub">
                {purchaseHistory.filter((p) => p.status === 'completed').length} kali pengadaan
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="btn-group" style={{ width: '100%' }}>
          <button
            type="button"
            className={`btn ${tab === 'open' ? 'btn-primary' : 'btn-outline'}`}
            style={{ flex: 1 }}
            onClick={() => setTab('open')}
          >
            Faktur Tempo ({openPurchases.length})
          </button>
          <button
            type="button"
            className={`btn ${tab === 'history' ? 'btn-primary' : 'btn-outline'}`}
            style={{ flex: 1 }}
            onClick={() => setTab('history')}
          >
            Semua Pembelian ({purchaseHistory.length})
          </button>
          <button
            type="button"
            className={`btn ${tab === 'payments' ? 'btn-primary' : 'btn-outline'}`}
            style={{ flex: 1 }}
            onClick={() => setTab('payments')}
          >
            Riwayat Bayar ({payments.length})
          </button>
        </div>

        {/* Tab 1: Faktur Tempo */}
        {tab === 'open' && (
          <div>
            {openPurchases.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Tidak ada faktur tempo yang belum lunas.
              </div>
            ) : (
              <table className="table" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>No. Faktur</th>
                    <th>Tanggal</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th style={{ textAlign: 'right' }}>Terbayar</th>
                    <th style={{ textAlign: 'right' }}>Sisa Hutang</th>
                  </tr>
                </thead>
                <tbody>
                  {openPurchases.map((p) => (
                    <tr key={p.id}>
                      <td className="num font-bold">{p.refNo}</td>
                      <td>{formatDateShort(p.date)}</td>
                      <td style={{ textAlign: 'right' }} className="num">
                        {formatRupiah(p.total)}
                      </td>
                      <td style={{ textAlign: 'right' }} className="num">
                        {formatRupiah(p.paidAmount)}
                      </td>
                      <td style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 600 }} className="num">
                        {formatRupiah(p.debtRemaining)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 2: Riwayat Semua Pembelian */}
        {tab === 'history' && (
          <div>
            {purchaseHistory.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Belum ada transaksi pembelian untuk supplier ini.
              </div>
            ) : (
              <table className="table" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>No. Faktur</th>
                    <th>Tanggal</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Total Belanja</th>
                    <th style={{ textAlign: 'right' }}>Sisa Hutang</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseHistory.map((p) => (
                    <tr key={p.id} style={{ opacity: p.status === 'void' ? 0.6 : 1 }}>
                      <td className="num font-bold">{p.refNo}</td>
                      <td>{formatDateShort(p.date)}</td>
                      <td>
                        {p.status === 'void' ? (
                          <span className="badge badge-danger">Batal (Void)</span>
                        ) : p.debtRemaining === 0 ? (
                          <span className="badge badge-success">Lunas</span>
                        ) : (
                          <span className="badge badge-warning">Tempo</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }} className="num">
                        {formatRupiah(p.total)}
                      </td>
                      <td style={{ textAlign: 'right' }} className="num">
                        {formatRupiah(p.debtRemaining)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 3: Riwayat Pembayaran */}
        {tab === 'payments' && (
          <div>
            {payments.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Belum ada riwayat pembayaran hutang untuk supplier ini.
              </div>
            ) : (
              <table className="table" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Metode</th>
                    <th>Catatan</th>
                    <th style={{ textAlign: 'right' }}>Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((pm) => (
                    <tr key={pm.id}>
                      <td>{formatDateShort(pm.date)}</td>
                      <td>
                        <span className="badge badge-info">{pm.method === 'cash' ? 'Tunai' : 'Transfer'}</span>
                      </td>
                      <td>{pm.note || '-'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--success)' }} className="num">
                        {formatRupiah(pm.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
