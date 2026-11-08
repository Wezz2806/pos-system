import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Customer } from '../../db/types'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { CustomerFormModal } from './CustomerFormModal'
import { CustomerDetailModal } from './CustomerDetailModal'
import { PayDebtModal } from './PayDebtModal'
import { ExportModal } from '../../components/ExportModal'

type CustomerFilter = 'all' | 'has_debt' | 'exceeded_limit'

export function CustomersPage() {
  const rawCustomers = useLiveQuery(() => db.customers.toArray())
  const rawCompletedSales = useLiveQuery(() =>
    db.sales.where('status').equals('completed').toArray(),
  )
  const customers = useMemo(() => rawCustomers ?? [], [rawCustomers])
  const completedSales = useMemo(() => rawCompletedSales ?? [], [rawCompletedSales])
  const sales = useMemo(
    () => completedSales.filter((s) => s.debtRemaining > 0),
    [completedSales],
  )

  const [searchQuery, setSearchQuery] = useState('')
  const [filter, setFilter] = useState<CustomerFilter>('all')

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer>()
  const [detailCustomerId, setDetailCustomerId] = useState<number>()
  const [payingCustomer, setPayingCustomer] = useState<Customer>()
  const [exportOpen, setExportOpen] = useState(false)

  // Total nominal pembelian per pelanggan terdaftar (dari transaksi completed)
  const purchaseStatsByCustomer = useMemo(() => {
    const map = new Map<number, { total: number; count: number }>()
    for (const s of completedSales) {
      if (s.customerId === undefined || s.customerId === null) continue
      const cur = map.get(s.customerId) ?? { total: 0, count: 0 }
      cur.total += s.total
      cur.count += 1
      map.set(s.customerId, cur)
    }
    return map
  }, [completedSales])

  // Ringkasan Statistik
  const stats = useMemo(() => {
    const active = customers.filter((c) => Boolean(c.active))
    const withDebt = active.filter((c) => c.balance > 0)
    const exceeded = withDebt.filter((c) => c.debtLimit && c.balance > c.debtLimit)
    const totalDebt = withDebt.reduce((acc, c) => acc + c.balance, 0)
    let totalMemberPurchases = 0
    let totalMemberTransactions = 0
    for (const c of active) {
      const ps = c.id !== undefined ? purchaseStatsByCustomer.get(c.id) : undefined
      if (ps) {
        totalMemberPurchases += ps.total
        totalMemberTransactions += ps.count
      }
    }

    return {
      totalCustomers: active.length,
      withDebtCount: withDebt.length,
      exceededCount: exceeded.length,
      totalDebt,
      totalMemberPurchases,
      totalMemberTransactions,
    }
  }, [customers, purchaseStatsByCustomer])

  // Filter daftar pelanggan
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return customers.filter((c) => {
      if (!c.active) return false
      if (filter === 'has_debt' && c.balance <= 0) return false
      if (filter === 'exceeded_limit' && (!c.debtLimit || c.balance <= c.debtLimit)) return false
      if (!q) return true
      return c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q))
    })
  }, [customers, searchQuery, filter])

  const openDebtsForPaying = useMemo(() => {
    if (!payingCustomer) return []
    return sales.filter((s) => s.customerId === payingCustomer.id)
  }, [sales, payingCustomer])

  return (
    <div className="page">
      <PageHeader
        title="Pelanggan &amp; Bon"
        subtitle="Manajemen data pelanggan, limit hutang, dan catatan pembayaran cicilan bon"
        actions={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setExportOpen(true)}
              id="btn-ekspor-pelanggan"
              title="Ekspor data pelanggan dan bon ke format Excel atau CSV"
            >
              <Icon name="download" size={16} /> Ekspor (.csv / .xlsx)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingCustomer(undefined)
                setFormModalOpen(true)
              }}
              id="btn-tambah-pelanggan"
            >
              <Icon name="plus" size={16} /> Tambah Pelanggan
            </button>
          </>
        }
      />

      {/* 4 Stat Cards */}
      <div className="grid grid-4">
        <div className="card stat">
          <span className="stat-label">Total Pembelian Pelanggan</span>
          <span className="stat-value num" style={{ color: 'var(--primary)' }}>
            {formatRupiah(stats.totalMemberPurchases)}
          </span>
          <span className="stat-hint">
            {stats.totalMemberTransactions} transaksi dari {stats.totalCustomers} pelanggan terdaftar
          </span>
        </div>
        <div className="card stat">
          <span className="stat-label">Total Piutang Bon</span>
          <span className="stat-value num" style={{ color: stats.totalDebt > 0 ? 'var(--warning)' : undefined }}>
            {formatRupiah(stats.totalDebt)}
          </span>
          <span className="stat-hint">Uang tertahan di pelanggan</span>
        </div>
        <button
          type="button"
          className={`card stat stat-interactive ${filter === 'has_debt' ? 'is-selected' : ''}`}
          onClick={() => setFilter(filter === 'has_debt' ? 'all' : 'has_debt')}
        >
          <span className="stat-label">Pelanggan Punya Bon</span>
          <span className="stat-value num">{stats.withDebtCount}</span>
          <span className="stat-hint">Dari {stats.totalCustomers} total pelanggan</span>
        </button>
        <button
          type="button"
          className={`card stat stat-interactive ${filter === 'exceeded_limit' ? 'is-selected' : ''}`}
          onClick={() => setFilter(filter === 'exceeded_limit' ? 'all' : 'exceeded_limit')}
        >
          <span className="stat-label">Melebihi Limit Bon</span>
          <span
            className="stat-value num"
            style={{ color: stats.exceededCount > 0 ? 'var(--danger)' : undefined }}
          >
            {stats.exceededCount}
          </span>
          <span className="stat-hint">Perlu penagihan segera</span>
        </button>
      </div>

      {/* Main Table Card */}
      <div className="card card-flush">
        <div className="toolbar">
          <div className="search">
            <Icon name="search" size={18} />
            <input
              id="cari-pelanggan"
              className="input"
              placeholder="Cari nama atau no. telepon pelanggan…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                aria-label="Bersihkan pencarian"
                onClick={() => setSearchQuery('')}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>

          <select
            className="select"
            value={filter}
            onChange={(e) => setFilter(e.target.value as CustomerFilter)}
            aria-label="Filter status pelanggan"
          >
            <option value="all">Semua Pelanggan</option>
            <option value="has_debt">Punya Bon Aktif</option>
            <option value="exceeded_limit">Melebihi Limit Bon</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon="users"
            title="Tidak ada pelanggan ditemukan"
            text="Coba gunakan kata kunci pencarian lain atau tambahkan pelanggan baru."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Pelanggan</th>
                  <th scope="col">Telepon / WhatsApp</th>
                  <th scope="col" className="right">
                    Total Pembelian
                  </th>
                  <th scope="col" className="right">
                    Limit Bon
                  </th>
                  <th scope="col" className="right">
                    Saldo Bon
                  </th>
                  <th scope="col" className="right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const hasDebt = c.balance > 0
                  const isExceeded = c.debtLimit && c.balance > c.debtLimit
                  const ps = c.id !== undefined ? purchaseStatsByCustomer.get(c.id) : undefined

                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="cell-main">{c.name}</div>
                        {c.address && <div className="cell-sub">{c.address}</div>}
                      </td>
                      <td>
                        {c.phone ? (
                          <span className="num">{c.phone}</span>
                        ) : (
                          <span className="muted">Tanpa telepon</span>
                        )}
                      </td>
                      <td className="right">
                        <div className="price-stack" style={{ justifyItems: 'end' }}>
                          <span className="num" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                            {formatRupiah(ps?.total ?? 0)}
                          </span>
                          <span className="cell-sub">{ps?.count ?? 0} transaksi</span>
                        </div>
                      </td>
                      <td className="right num">
                        {c.debtLimit ? formatRupiah(c.debtLimit) : <span className="muted">Tanpa Limit</span>}
                      </td>
                      <td className="right">
                        {hasDebt ? (
                          <div className="price-stack" style={{ justifyItems: 'end' }}>
                            <span className="num" style={{ fontWeight: 800, color: 'var(--warning)' }}>
                              {formatRupiah(c.balance)}
                            </span>
                            {isExceeded && <span className="badge badge-danger">Lewat Limit</span>}
                          </div>
                        ) : (
                          <span className="badge badge-success">Lunas</span>
                        )}
                      </td>
                      <td className="right">
                        <div className="cell-actions">
                          {hasDebt && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => setPayingCustomer(c)}
                            >
                              Bayar Bon
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-subtle"
                            onClick={() => setDetailCustomerId(c.id)}
                            title="Lihat Detail Riwayat Bon"
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-icon"
                            aria-label={`Ubah data ${c.name}`}
                            onClick={() => {
                              setEditingCustomer(c)
                              setFormModalOpen(true)
                            }}
                            title="Ubah Data Pelanggan"
                          >
                            <Icon name="edit" size={16} />
                          </button>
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

      {/* Modal Tambah / Ubah Pelanggan */}
      <CustomerFormModal
        open={formModalOpen}
        customer={editingCustomer}
        onClose={() => setFormModalOpen(false)}
      />

      {/* Modal Detail Pelanggan & Bon */}
      <CustomerDetailModal
        open={detailCustomerId !== undefined}
        customerId={detailCustomerId}
        onClose={() => setDetailCustomerId(undefined)}
      />

      {/* Modal Bayar Bon Langsung dari Tabel */}
      {payingCustomer && (
        <PayDebtModal
          open
          customer={payingCustomer}
          openDebts={openDebtsForPaying}
          onSuccess={() => {}}
          onClose={() => setPayingCustomer(undefined)}
        />
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialDataset="customers"
      />
    </div>
  )
}
