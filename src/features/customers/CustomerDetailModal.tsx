import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { buildWhatsAppReminderUrl, getCustomerDetail, type CustomerDetail } from '../../services/customers'
import { PayDebtModal } from './PayDebtModal'

interface Props {
  open: boolean
  customerId?: number
  onClose: () => void
}

export function CustomerDetailModal(props: Props) {
  if (!props.open || !props.customerId) return null
  return <CustomerDetailInner key={props.customerId} customerId={props.customerId} onClose={props.onClose} />
}

function CustomerDetailInner({ customerId, onClose }: { customerId: number; onClose: () => void }) {
  const [detail, setDetail] = useState<CustomerDetail>()
  const [activeTab, setActiveTab] = useState<'open' | 'payments' | 'all'>('open')
  const [payTargetSaleId, setPayTargetSaleId] = useState<number>()
  const [payModalOpen, setPayModalOpen] = useState(false)

  const reload = () => {
    getCustomerDetail(db, customerId).then((res) => {
      if (res) setDetail(res)
    })
  }

  useEffect(() => {
    let cancelled = false
    getCustomerDetail(db, customerId).then((res) => {
      if (!cancelled && res) setDetail(res)
    })
    return () => {
      cancelled = true
    }
  }, [customerId])

  if (!detail) return null

  const { customer, openDebts, paidSales, payments } = detail
  const allCustomerSales = [...openDebts, ...paidSales]
  const totalPurchasedAmount = allCustomerSales.reduce((sum, s) => sum + s.total, 0)
  const waUrl = buildWhatsAppReminderUrl(customer, openDebts)

  return (
    <>
      <Modal
        open
        large
        title={`Detail Pelanggan: ${customer.name}`}
        onClose={onClose}
        footer={
          <>
            <button className="btn" onClick={onClose}>
              Tutup
            </button>
            {customer.balance > 0 && (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setPayTargetSaleId(undefined)
                  setPayModalOpen(true)
                }}
                id="btn-bayar-bon-detail"
              >
                <Icon name="wallet" size={16} /> Bayar Cicilan Bon
              </button>
            )}
          </>
        }
      >
        <div className="stack">
          {/* Kartu Profil & Ringkasan Bon */}
          <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>{customer.name}</div>
                <div className="cell-sub" style={{ marginTop: 2 }}>
                  {customer.phone ? `WhatsApp: ${customer.phone}` : 'Tanpa nomor telepon'}
                  {customer.address && ` · ${customer.address}`}
                </div>
                {customer.note && <div className="cell-sub" style={{ fontStyle: 'italic' }}>"{customer.note}"</div>}
              </div>

              <div className="row" style={{ gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div className="text-right">
                  <div className="cell-sub">Total Nominal Pembelian</div>
                  <div className="stat-value num" style={{ color: 'var(--primary)' }}>
                    {formatRupiah(totalPurchasedAmount)}
                  </div>
                  <div className="cell-sub">{allCustomerSales.length} transaksi selesai</div>
                </div>

                <div className="text-right">
                  <div className="cell-sub">Saldo Bon Tertunggak</div>
                  <div
                    className="stat-value num"
                    style={{ color: customer.balance > 0 ? 'var(--warning)' : 'var(--success)' }}
                  >
                    {formatRupiah(customer.balance)}
                  </div>
                  {customer.debtLimit && (
                    <div className="cell-sub">
                      Limit: {formatRupiah(customer.debtLimit)}{' '}
                      {customer.balance > customer.debtLimit && (
                        <span className="badge badge-danger">Melebihi Limit</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Tombol Aksi Cepat WhatsApp */}
            {customer.balance > 0 && (
              <div className="row" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                {customer.phone ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm"
                    style={{ background: '#25D366', color: '#fff', borderColor: '#25D366' }}
                  >
                    Kirim Pengingat WhatsApp
                  </a>
                ) : (
                  <span className="cell-sub" style={{ color: 'var(--text-faint)' }}>
                    * Nomor WhatsApp belum diisi untuk fitur pengingat tagihan.
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Tab Navigasi */}
          <div className="segmented">
            <button
              type="button"
              className={activeTab === 'open' ? 'active' : ''}
              onClick={() => setActiveTab('open')}
            >
              Nota Belum Lunas ({openDebts.length})
            </button>
            <button
              type="button"
              className={activeTab === 'payments' ? 'active' : ''}
              onClick={() => setActiveTab('payments')}
            >
              Riwayat Cicilan ({payments.length})
            </button>
            <button
              type="button"
              className={activeTab === 'all' ? 'active' : ''}
              onClick={() => setActiveTab('all')}
            >
              Semua Nota ({openDebts.length + paidSales.length})
            </button>
          </div>

          {/* Isi Tab 1: Nota Belum Lunas */}
          {activeTab === 'open' && (
            <div>
              {openDebts.length === 0 ? (
                <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
                  Semua nota telah lunas. Tidak ada bon aktif untuk pelanggan ini.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Tanggal / Nota</th>
                        <th className="right">Total Nota</th>
                        <th className="right">Sudah Dibayar</th>
                        <th className="right">Sisa Bon</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {openDebts.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <div className="cell-main">{s.invoiceNo}</div>
                            <div className="cell-sub">
                              {new Date(s.date).toLocaleDateString('id-ID', {
                                dateStyle: 'medium',
                              })}
                            </div>
                          </td>
                          <td className="right cell-main num">{formatRupiah(s.total)}</td>
                          <td className="right num">{formatRupiah(s.total - s.debtRemaining)}</td>
                          <td className="right num cell-main" style={{ color: 'var(--warning)' }}>
                            {formatRupiah(s.debtRemaining)}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                setPayTargetSaleId(s.id)
                                setPayModalOpen(true)
                              }}
                            >
                              Bayar Nota Ini
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Isi Tab 2: Riwayat Cicilan */}
          {activeTab === 'payments' && (
            <div>
              {payments.length === 0 ? (
                <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
                  Belum ada riwayat pembayaran cicilan bon.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Tanggal Pembayaran</th>
                        <th>Metode</th>
                        <th className="right">Nominal</th>
                        <th>Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td>
                            {new Date(p.date).toLocaleString('id-ID', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </td>
                          <td>
                            <span className="badge">{p.method.toUpperCase()}</span>
                          </td>
                          <td className="right cell-main num" style={{ color: 'var(--success)' }}>
                            +{formatRupiah(p.amount)}
                          </td>
                          <td className="cell-sub">{p.note || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Isi Tab 3: Semua Nota */}
          {activeTab === 'all' && (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nota</th>
                    <th>Tanggal</th>
                    <th className="right">Total</th>
                    <th className="right">Sisa Bon</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[...openDebts, ...paidSales].map((s) => (
                    <tr key={s.id}>
                      <td className="cell-main">{s.invoiceNo}</td>
                      <td>{new Date(s.date).toLocaleDateString('id-ID')}</td>
                      <td className="right num">{formatRupiah(s.total)}</td>
                      <td className="right num">
                        {s.debtRemaining > 0 ? formatRupiah(s.debtRemaining) : '0'}
                      </td>
                      <td>
                        {s.debtRemaining === 0 ? (
                          <span className="badge badge-success">Lunas</span>
                        ) : (
                          <span className="badge badge-warning">Belum Lunas</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Dialog Bayar Bon */}
      {payModalOpen && (
        <PayDebtModal
          open
          customer={customer}
          openDebts={openDebts}
          targetSaleId={payTargetSaleId}
          onSuccess={reload}
          onClose={() => {
            setPayModalOpen(false)
            setPayTargetSaleId(undefined)
          }}
        />
      )}
    </>
  )
}
