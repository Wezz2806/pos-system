import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import type { Customer, Sale, SaleItem } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { useToast } from '../../components/toastContext'
import { getRecentSales, getSaleDetail, voidSale } from '../../services/sales'
import { ReceiptModal } from './ReceiptModal'

interface Props {
  open: boolean
  onClose: () => void
}

export function RecentSalesModal(props: Props) {
  if (!props.open) return null
  return <RecentSalesInner {...props} />
}

function RecentSalesInner({ onClose }: Props) {
  const toast = useToast()
  const [sales, setSales] = useState<Sale[]>([])
  const [customersMap, setCustomersMap] = useState<Map<number, Customer>>(new Map())
  const [selectedSaleDetail, setSelectedSaleDetail] = useState<{
    sale: Sale
    items: SaleItem[]
    customer?: Customer
  }>()

  // State untuk void
  const [voidingSale, setVoidingSale] = useState<Sale>()
  const [voidReason, setVoidReason] = useState('')
  const [isVoiding, setIsVoiding] = useState(false)

  const load = async () => {
    const list = await getRecentSales(db, 30)
    setSales(list)
    const custs = await db.customers.toArray()
    setCustomersMap(new Map(custs.map((c) => [c.id!, c])))
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([getRecentSales(db, 30), db.customers.toArray()]).then(([list, custs]) => {
      if (!cancelled) {
        setSales(list)
        setCustomersMap(new Map(custs.map((c) => [c.id!, c])))
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const handleOpenDetail = async (sale: Sale) => {
    const detail = await getSaleDetail(db, sale.id!)
    if (detail) {
      setSelectedSaleDetail(detail)
    }
  }

  const handleConfirmVoid = async () => {
    if (!voidingSale) return
    const reason = voidReason.trim()
    if (!reason) {
      toast.show('Alasan pembatalan (void) wajib diisi', 'warning')
      return
    }

    setIsVoiding(true)
    try {
      await voidSale(db, voidingSale.id!, reason)
      toast.show(`Nota ${voidingSale.invoiceNo} berhasil dibatalkan`)
      setVoidingSale(undefined)
      setVoidReason('')
      await load()
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Gagal membatalkan transaksi', 'error')
    } finally {
      setIsVoiding(false)
    }
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (voidingSale) {
          setVoidingSale(undefined)
        } else if (selectedSaleDetail) {
          setSelectedSaleDetail(undefined)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [voidingSale, selectedSaleDetail, onClose])

  return (
    <>
      <Modal
        open
        large
        title="Riwayat Transaksi Terakhir"
        onClose={onClose}
        footer={
          <button className="btn" onClick={onClose}>
            Tutup
          </button>
        }
      >
        <div className="stack">
          {sales.length === 0 ? (
            <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
              Belum ada transaksi penjualan yang tercatat.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Waktu / Nota</th>
                    <th>Pelanggan</th>
                    <th>Metode</th>
                    <th className="right">Total</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sales.map((s) => {
                    const cust = s.customerId ? customersMap.get(s.customerId) : undefined
                    const timeStr = new Date(s.date).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                    const isVoid = s.status === 'void'

                    return (
                      <tr key={s.id} className={isVoid ? 'dim' : ''}>
                        <td>
                          <div className="cell-main">{s.invoiceNo}</div>
                          <div className="cell-sub">{timeStr}</div>
                        </td>
                        <td>{cust ? cust.name : <span className="muted">Umum</span>}</td>
                        <td>
                          <span className="badge">{s.paymentMethod.toUpperCase()}</span>
                          {s.debtAmount > 0 && <span className="badge badge-warning" style={{ marginLeft: 4 }}>Bon</span>}
                        </td>
                        <td className="right cell-main num">{formatRupiah(s.total)}</td>
                        <td>
                          {isVoid ? (
                            <span className="badge badge-danger">BATAL (VOID)</span>
                          ) : (
                            <span className="badge badge-success">SELESAI</span>
                          )}
                        </td>
                        <td>
                          <div className="cell-actions">
                            <button
                              className="btn btn-sm btn-ghost"
                              onClick={() => handleOpenDetail(s)}
                              title="Lihat / Cetak Struk"
                            >
                              <Icon name="print" size={16} /> Struk
                            </button>
                            {!isVoid && (
                              <button
                                className="btn btn-sm btn-ghost"
                                style={{ color: 'var(--danger)' }}
                                onClick={() => {
                                  setVoidingSale(s)
                                  setVoidReason('')
                                }}
                                title="Batalkan Transaksi (Void)"
                              >
                                Void
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Dialog Void Konfirmasi */}
      {voidingSale && (
        <Modal
          open
          title={`Batalkan Transaksi: ${voidingSale.invoiceNo}`}
          onClose={() => setVoidingSale(undefined)}
          footer={
            <>
              <button className="btn" onClick={() => setVoidingSale(undefined)} disabled={isVoiding}>
                Batal
              </button>
              <button
                className="btn btn-danger"
                onClick={handleConfirmVoid}
                disabled={isVoiding || !voidReason.trim()}
              >
                {isVoiding ? 'Memproses Void...' : 'Ya, Batalkan Transaksi'}
              </button>
            </>
          }
        >
          <div className="stack">
            <div className="notice notice-warning">
              <Icon name="alert" size={18} />
              <div>
                <strong>Perhatian:</strong> Pembatalan transaksi (void) akan mengembalikan stok produk ke toko,
                mengurangi kas jika pembayaran tunai, dan membatalkan bon pelanggan. Tindakan ini tidak dapat diulang.
              </div>
            </div>

            <div className="field">
              <label className="field-label">Alasan Pembatalan (Wajib)</label>
              <input
                className="input"
                placeholder="mis. Pembeli membatalkan pesanan / salah input kasir"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                autoFocus
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Pratinjau / Cetak Struk */}
      {selectedSaleDetail && (
        <ReceiptModal
          open
          sale={selectedSaleDetail.sale}
          items={selectedSaleDetail.items}
          customer={selectedSaleDetail.customer}
          onClose={() => setSelectedSaleDetail(undefined)}
        />
      )}
    </>
  )
}
