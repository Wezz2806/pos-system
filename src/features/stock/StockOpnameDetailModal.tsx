import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { formatDateShort } from '../../domain/date'
import { formatRupiah } from '../../domain/money'
import { getStockOpnameDetail, type StockOpnameDetail } from '../../services/stockOpname'

interface Props {
  open: boolean
  opnameId?: number
  onClose: () => void
}

export function StockOpnameDetailModal(props: Props) {
  if (!props.open || !props.opnameId) return null
  return <StockOpnameDetailInner key={props.opnameId} {...props} />
}

function StockOpnameDetailInner({ opnameId, onClose }: Props) {
  const [detail, setDetail] = useState<StockOpnameDetail | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!opnameId) return
      setLoading(true)
      const res = await getStockOpnameDetail(db, opnameId)
      if (!cancelled) {
        setDetail(res ?? null)
        setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [opnameId])

  if (loading || !detail) {
    return (
      <Modal open title="Memuat Detail Stok Opname..." onClose={onClose}>
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Memuat data...
        </div>
      </Modal>
    )
  }

  const { opname, items } = detail
  const changedItems = items.filter((i) => i.diff !== 0)

  return (
    <Modal
      open
      title={`Hasil Sesi Stok Opname #${opname.id}`}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Tutup
        </button>
      }
    >
      <div className="stack">
        <div className="card" style={{ background: 'var(--bg-card-subtle)', padding: '12px 16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Waktu Opname</div>
              <div style={{ fontWeight: 600 }}>{formatDateShort(opname.date)}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Catatan Sesi</div>
              <div style={{ fontWeight: 600 }}>{opname.note || '-'}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Produk Dihitung</div>
              <div style={{ fontWeight: 600 }}>{items.length} produk</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Produk Mengalami Selisih</div>
              <div style={{ fontWeight: 700, color: changedItems.length > 0 ? 'var(--warning)' : 'var(--success)' }}>
                {changedItems.length} produk
              </div>
            </div>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: '300px', overflowY: 'auto' }}>
          <table className="table" style={{ fontSize: '13px' }}>
            <thead>
              <tr>
                <th>Produk</th>
                <th style={{ textAlign: 'right' }}>Stok Sistem</th>
                <th style={{ textAlign: 'right' }}>Stok Fisik</th>
                <th style={{ textAlign: 'right' }}>Selisih</th>
                <th style={{ textAlign: 'right' }}>HPP Saat Itu</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const sign = item.diff > 0 ? '+' : ''
                return (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.productName}</div>
                    </td>
                    <td style={{ textAlign: 'right' }} className="num">
                      {item.systemQty} {item.baseUnit}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }} className="num">
                      {item.actualQty} {item.baseUnit}
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color:
                          item.diff === 0
                            ? 'var(--text-muted)'
                            : item.diff < 0
                              ? 'var(--danger)'
                              : 'var(--success)',
                      }}
                      className="num"
                    >
                      {sign}
                      {item.diff} {item.baseUnit}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--text-muted)' }} className="num">
                      {formatRupiah(Math.round(item.costPerBase))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}
