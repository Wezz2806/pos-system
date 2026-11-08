import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Supplier } from '../../db/types'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { SupplierFormModal } from './SupplierFormModal'
import { PaySupplierModal } from './PaySupplierModal'
import { SupplierDetailModal } from './SupplierDetailModal'
import { ExportModal } from '../../components/ExportModal'
import { setSupplierActive } from '../../services/suppliers'
import { useToast } from '../../components/toastContext'

type SupplierFilter = 'all' | 'has_debt' | 'zero_debt'

export function SuppliersPage() {
  const toast = useToast()
  const rawSuppliers = useLiveQuery(() => db.suppliers.toArray())
  const rawCompletedPurchases = useLiveQuery(() =>
    db.purchases.where('status').equals('completed').toArray(),
  )

  const suppliers = useMemo(() => rawSuppliers ?? [], [rawSuppliers])
  const completedPurchases = useMemo(() => rawCompletedPurchases ?? [], [rawCompletedPurchases])
  const openPurchases = useMemo(
    () => completedPurchases.filter((p) => p.debtRemaining > 0),
    [completedPurchases],
  )

  const [searchQuery, setSearchQuery] = useState('')
  const [filter, setFilter] = useState<SupplierFilter>('all')

  // Modals
  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier>()
  const [detailSupplierId, setDetailSupplierId] = useState<number>()
  const [payingSupplier, setPayingSupplier] = useState<Supplier>()
  const [exportOpen, setExportOpen] = useState(false)

  // Total pembelian barang per supplier
  const purchaseStatsBySupplier = useMemo(() => {
    const map = new Map<number, { total: number; count: number }>()
    for (const p of completedPurchases) {
      if (p.supplierId === undefined || p.supplierId === null) continue
      const cur = map.get(p.supplierId) ?? { total: 0, count: 0 }
      cur.total += p.total
      cur.count += 1
      map.set(p.supplierId, cur)
    }
    return map
  }, [completedPurchases])

  // Statistik
  const stats = useMemo(() => {
    const active = suppliers.filter((s) => Boolean(s.active))
    const withDebt = active.filter((s) => s.balance > 0)
    const totalDebt = withDebt.reduce((acc, s) => acc + s.balance, 0)
    const totalPurchasesAmount = completedPurchases.reduce((acc, p) => acc + p.total, 0)

    return {
      totalSuppliers: active.length,
      withDebtCount: withDebt.length,
      totalDebt,
      totalPurchasesAmount,
      totalPurchasesCount: completedPurchases.length,
      openInvoicesCount: openPurchases.length,
    }
  }, [suppliers, completedPurchases, openPurchases])

  // Filter list
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return suppliers.filter((s) => {
      if (!s.active) return false
      if (filter === 'has_debt' && s.balance <= 0) return false
      if (filter === 'zero_debt' && s.balance > 0) return false
      if (!q) return true
      return s.name.toLowerCase().includes(q) || (s.phone && s.phone.includes(q))
    })
  }, [suppliers, searchQuery, filter])

  const openPurchasesForPaying = useMemo(() => {
    if (!payingSupplier) return []
    return openPurchases.filter(
      (p) => p.supplierId === payingSupplier.id && p.status === 'completed',
    )
  }, [openPurchases, payingSupplier])

  const handleToggleActive = async (s: Supplier) => {
    if (s.balance > 0) {
      toast.show('Supplier yang masih memiliki saldo hutang tidak dapat dinonaktifkan.', 'warning')
      return
    }
    const next = !s.active
    await setSupplierActive(db, s.id!, next)
    toast.show(next ? `Supplier ${s.name} diaktifkan kembali` : `Supplier ${s.name} dinonaktifkan`)
  }

  return (
    <div className="page">
      <PageHeader
        title="Supplier &amp; Hutang Dagang"
        subtitle="Manajemen distributor pemasok barang, pembayaran hutang tempo, dan riwayat faktur"
        actions={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setExportOpen(true)}
              id="btn-ekspor-supplier"
              title="Ekspor data supplier dan hutang ke format Excel atau CSV"
            >
              <Icon name="download" size={16} /> Ekspor (.csv / .xlsx)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingSupplier(undefined)
                setFormModalOpen(true)
              }}
              id="btn-tambah-supplier"
            >
              <Icon name="plus" size={16} /> Tambah Supplier
            </button>
          </>
        }
      />

      {/* 4 Stat Cards */}
      <div className="grid grid-4">
        <div className="card stat">
          <span className="stat-label">Total Pembelian Supplier</span>
          <span className="stat-value num" style={{ color: 'var(--primary)' }}>
            {formatRupiah(stats.totalPurchasesAmount)}
          </span>
          <span className="stat-hint">{stats.totalPurchasesCount} faktur barang masuk</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Total Hutang Dagang</span>
          <span
            className="stat-value num"
            style={{ color: stats.totalDebt > 0 ? 'var(--danger)' : undefined }}
          >
            {formatRupiah(stats.totalDebt)}
          </span>
          <span className="stat-hint">Kewajiban bayar ke supplier</span>
        </div>
        <button
          type="button"
          className={`card stat stat-interactive ${filter === 'has_debt' ? 'is-selected' : ''}`}
          onClick={() => setFilter(filter === 'has_debt' ? 'all' : 'has_debt')}
        >
          <span className="stat-label">Supplier Ada Tagihan</span>
          <span className="stat-value num">{stats.withDebtCount}</span>
          <span className="stat-hint">Dari {stats.totalSuppliers} supplier aktif</span>
        </button>
        <div className="card stat">
          <span className="stat-label">Faktur Tempo Belum Lunas</span>
          <span className="stat-value num">{stats.openInvoicesCount}</span>
          <span className="stat-hint">Nota pembelian berstatus tempo</span>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="card card-flush">
        <div className="toolbar">
          <div className="search">
            <Icon name="search" size={18} />
            <input
              id="cari-supplier"
              className="input"
              placeholder="Cari nama supplier atau kontak sales…"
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

          <div className="segmented">
            <button
              type="button"
              className={filter === 'all' ? 'active' : ''}
              onClick={() => setFilter('all')}
            >
              Semua ({suppliers.filter((s) => s.active).length})
            </button>
            <button
              type="button"
              className={filter === 'has_debt' ? 'active' : ''}
              onClick={() => setFilter('has_debt')}
            >
              Ada Hutang ({suppliers.filter((s) => s.active && s.balance > 0).length})
            </button>
            <button
              type="button"
              className={filter === 'zero_debt' ? 'active' : ''}
              onClick={() => setFilter('zero_debt')}
            >
              Lunas ({suppliers.filter((s) => s.active && s.balance <= 0).length})
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon="truck"
            title="Tidak Ada Data Supplier"
            text={
              searchQuery
                ? 'Tidak ditemukan supplier yang cocok dengan kata kunci pencarian.'
                : 'Belum ada supplier yang terdaftar. Tambahkan data supplier distributor Anda.'
            }
            action={
              !searchQuery ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingSupplier(undefined)
                    setFormModalOpen(true)
                  }}
                >
                  <Icon name="plus" size={16} /> Tambah Supplier Pertama
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Nama Supplier</th>
                  <th scope="col">Kontak / Telepon</th>
                  <th scope="col">Alamat Gudang</th>
                  <th scope="col" className="right">
                    Total Pembelian
                  </th>
                  <th scope="col" className="right">
                    Total Hutang
                  </th>
                  <th scope="col">Status Hutang</th>
                  <th scope="col" className="right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const hasDebt = s.balance > 0
                  const ps = s.id !== undefined ? purchaseStatsBySupplier.get(s.id) : undefined
                  return (
                    <tr key={s.id}>
                      <td>
                        <div className="cell-main">{s.name}</div>
                      </td>
                      <td>
                        {s.phone ? <span className="num">{s.phone}</span> : <span className="muted">–</span>}
                      </td>
                      <td>
                        <span className="muted">{s.address || '–'}</span>
                      </td>
                      <td className="right">
                        <div className="price-stack" style={{ justifyItems: 'end' }}>
                          <span className="num" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                            {formatRupiah(ps?.total ?? 0)}
                          </span>
                          <span className="cell-sub">{ps?.count ?? 0} faktur</span>
                        </div>
                      </td>
                      <td className="right num">
                        <span
                          style={{
                            fontWeight: 700,
                            color: hasDebt ? 'var(--danger)' : 'var(--text-muted)',
                          }}
                        >
                          {formatRupiah(s.balance)}
                        </span>
                      </td>
                      <td>
                        {hasDebt ? (
                          <span className="badge badge-warning">Ada Hutang</span>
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
                              title="Bayar Hutang Supplier"
                              onClick={() => setPayingSupplier(s)}
                            >
                              <Icon name="cash" size={14} /> Bayar
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-subtle"
                            title="Lihat Detail & Riwayat Faktur"
                            onClick={() => setDetailSupplierId(s.id)}
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-icon"
                            aria-label={`Ubah data ${s.name}`}
                            title="Ubah Data"
                            onClick={() => {
                              setEditingSupplier(s)
                              setFormModalOpen(true)
                            }}
                          >
                            <Icon name="edit" size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-icon"
                            aria-label={`Nonaktifkan ${s.name}`}
                            title="Nonaktifkan"
                            onClick={() => handleToggleActive(s)}
                          >
                            <Icon name="trash" size={15} />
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

      {/* Modals */}
      <SupplierFormModal
        open={formModalOpen}
        supplier={editingSupplier}
        onClose={() => setFormModalOpen(false)}
      />

      <PaySupplierModal
        open={payingSupplier !== undefined}
        supplier={payingSupplier}
        openPurchases={openPurchasesForPaying}
        onClose={() => setPayingSupplier(undefined)}
      />

      <SupplierDetailModal
        open={detailSupplierId !== undefined}
        supplierId={detailSupplierId}
        onClose={() => setDetailSupplierId(undefined)}
        onPayDebt={(s) => setPayingSupplier(s)}
        onEdit={(s) => {
          setEditingSupplier(s)
          setFormModalOpen(true)
        }}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialDataset="suppliers"
      />
    </div>
  )
}
