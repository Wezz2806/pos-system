import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Expense } from '../../db/types'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { formatDateShort } from '../../domain/date'
import { ExpenseFormModal } from './ExpenseFormModal'
import { OpenCashSessionModal } from './OpenCashSessionModal'
import { CloseCashSessionModal } from './CloseCashSessionModal'
import { ManualCashModal } from './ManualCashModal'
import { SessionDetailModal } from './SessionDetailModal'
import { deleteExpense } from '../../services/finances'
import { useToast } from '../../components/toastContext'

type FinanceTab = 'expenses' | 'sessions' | 'ledger'

export function FinancesPage() {
  const toast = useToast()
  const [activeTab, setActiveTab] = useState<FinanceTab>('expenses')

  // Live queries
  const rawExpenses = useLiveQuery(() => db.expenses.orderBy('id').reverse().limit(100).toArray())
  const rawSessions = useLiveQuery(() => db.cashSessions.orderBy('id').reverse().limit(50).toArray())
  const rawLedger = useLiveQuery(() => db.cashLedger.orderBy('id').reverse().limit(100).toArray())

  const expenses = useMemo(() => rawExpenses ?? [], [rawExpenses])
  const sessions = useMemo(() => rawSessions ?? [], [rawSessions])
  const ledger = useMemo(() => rawLedger ?? [], [rawLedger])

  // Cari sesi yang aktif saat ini
  const activeSession = useMemo(() => sessions.find((s) => s.status === 'open'), [sessions])

  // Modals state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false)
  const [openSessionModalOpen, setOpenSessionModalOpen] = useState(false)
  const [closeSessionModalOpen, setCloseSessionModalOpen] = useState(false)
  const [manualCashModalOpen, setManualCashModalOpen] = useState(false)
  const [detailSessionId, setDetailSessionId] = useState<number>()

  // Filter
  const [expenseSearch, setExpenseSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  // Statistik Ringkasan
  const stats = useMemo(() => {
    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0)

    // Hitung total saldo kas fisik yang ada di register (semua mutasi cashLedger)
    const netCashInDrawer = ledger.reduce((acc, l) => acc + l.amount, 0)

    return {
      totalExpenses,
      netCashInDrawer: Math.max(0, netCashInDrawer),
      expensesCount: expenses.length,
      sessionsCount: sessions.filter((s) => s.status === 'closed').length,
    }
  }, [expenses, ledger, sessions])

  // Filter Expenses
  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase()
    return expenses.filter((e) => {
      if (selectedCategory !== 'all' && e.category !== selectedCategory) return false
      if (!q) return true
      return (
        e.category.toLowerCase().includes(q) ||
        (e.note && e.note.toLowerCase().includes(q))
      )
    })
  }, [expenses, expenseSearch, selectedCategory])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const e of expenses) set.add(e.category)
    return Array.from(set)
  }, [expenses])

  const handleDeleteExpense = async (e: Expense) => {
    if (confirm(`Hapus pencatatan biaya "${e.category}" sebesar ${formatRupiah(e.amount)}?`)) {
      await deleteExpense(db, e.id!)
      toast.show('Pencatatan biaya operasional dihapus')
    }
  }

  return (
    <div className="page">
      <PageHeader
        title="Keuangan &amp; Tutup Kas"
        subtitle="Biaya operasional toko, sesi register kasir, pencocokan uang fisik laci, dan buku kas"
        actions={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setManualCashModalOpen(true)}
              id="btn-tarik-setor-kas"
            >
              <Icon name="wallet" size={16} /> Tarik / Setor Kas
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setExpenseModalOpen(true)}
              id="btn-catat-biaya"
            >
              <Icon name="plus" size={16} /> Catat Biaya
            </button>
            {activeSession ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setCloseSessionModalOpen(true)}
                id="btn-tutup-kasir"
              >
                <Icon name="check" size={16} /> Tutup Kasir
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setOpenSessionModalOpen(true)}
                id="btn-buka-kasir"
              >
                <Icon name="wallet" size={16} /> Buka Kasir
              </button>
            )}
          </>
        }
      />

      {/* Banner Sesi Kasir Aktif */}
      {activeSession ? (
        <div className="status-banner active">
          <div>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <span className="badge badge-success">SESI KASIR AKTIF</span>
              <span style={{ fontWeight: 700 }}>
                Dibuka: {formatDateShort(activeSession.openedAt)}
              </span>
            </div>
            <div className="cell-sub" style={{ marginTop: '4px' }}>
              Modal Awal: <strong className="num">{formatRupiah(activeSession.openingCash)}</strong>
              {activeSession.note ? ` · Catatan: ${activeSession.note}` : ''}
            </div>
          </div>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setManualCashModalOpen(true)}
            >
              <Icon name="wallet" size={14} /> Tarik / Tambah Modal
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setCloseSessionModalOpen(true)}
            >
              <Icon name="check" size={14} /> Tutup Kasir Sekarang
            </button>
          </div>
        </div>
      ) : (
        <div className="status-banner idle">
          <div>
            <div style={{ fontWeight: 700 }}>Belum Ada Sesi Kasir yang Aktif</div>
            <div className="cell-sub">
              Buka register kasir untuk mulai mencatat modal awal dan menghitung selisih kas saat toko tutup.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setOpenSessionModalOpen(true)}
          >
            <Icon name="wallet" size={14} /> Buka Kasir
          </button>
        </div>
      )}

      {/* 4 Stat Cards */}
      <div className="grid grid-4">
        <div className="card stat">
          <span className="stat-label">Total Biaya Operasional</span>
          <span className="stat-value num" style={{ color: 'var(--danger)' }}>
            {formatRupiah(stats.totalExpenses)}
          </span>
          <span className="stat-hint">Pengeluaran listrik, sewa, kresek dll</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Estimasi Kas di Laci</span>
          <span className="stat-value num" style={{ color: 'var(--primary)' }}>
            {formatRupiah(stats.netCashInDrawer)}
          </span>
          <span className="stat-hint">Total saldo buku kas kasir</span>
        </div>
        <button
          type="button"
          className={`card stat stat-interactive ${activeTab === 'expenses' ? 'is-selected' : ''}`}
          onClick={() => setActiveTab('expenses')}
        >
          <span className="stat-label">Pengeluaran Tercatat</span>
          <span className="stat-value num">{stats.expensesCount} Transaksi</span>
          <span className="stat-hint">Item pos operasional</span>
        </button>
        <button
          type="button"
          className={`card stat stat-interactive ${activeTab === 'sessions' ? 'is-selected' : ''}`}
          onClick={() => setActiveTab('sessions')}
        >
          <span className="stat-label">Sesi Kasir Selesai</span>
          <span className="stat-value num">{stats.sessionsCount} Sesi</span>
          <span className="stat-hint">Riwayat penutupan kasir</span>
        </button>
      </div>

      {/* Tab Navigation Card */}
      <div className="card card-flush">
        <div className="card-tabs">
          <div className="segmented" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className={activeTab === 'expenses' ? 'active' : ''}
              onClick={() => setActiveTab('expenses')}
            >
              <Icon name="wallet" size={16} /> Biaya Operasional ({expenses.length})
            </button>
            <button
              type="button"
              className={activeTab === 'sessions' ? 'active' : ''}
              onClick={() => setActiveTab('sessions')}
            >
              <Icon name="receipt" size={16} /> Riwayat Tutup Kasir ({sessions.length})
            </button>
            <button
              type="button"
              className={activeTab === 'ledger' ? 'active' : ''}
              onClick={() => setActiveTab('ledger')}
            >
              <Icon name="chart" size={16} /> Buku Kas Kasir (Mutasi Kas)
            </button>
          </div>
        </div>

        {/* TAB 1: Biaya Operasional */}
        {activeTab === 'expenses' && (
          <>
            <div className="toolbar">
              <div className="search">
                <Icon name="search" size={18} />
                <input
                  className="input"
                  placeholder="Cari kategori atau keterangan pengeluaran…"
                  value={expenseSearch}
                  onChange={(e) => setExpenseSearch(e.target.value)}
                />
                {expenseSearch && (
                  <button
                    type="button"
                    className="search-clear"
                    aria-label="Bersihkan pencarian"
                    onClick={() => setExpenseSearch('')}
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </div>

              {categories.length > 0 && (
                <div className="btn-group">
                  <button
                    type="button"
                    className={`btn btn-sm ${selectedCategory === 'all' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setSelectedCategory('all')}
                  >
                    Semua
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`btn btn-sm ${selectedCategory === cat ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setSelectedCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredExpenses.length === 0 ? (
              <EmptyState
                icon="wallet"
                title="Belum Ada Biaya Operasional"
                text="Catat pengeluaran seperti kantong kresek, listrik, bensin, atau uang makan untuk laporan laba bersih yang akurat."
                action={
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setExpenseModalOpen(true)}
                  >
                    <Icon name="plus" size={16} /> Catat Pengeluaran Pertama
                  </button>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Tanggal</th>
                      <th scope="col">Kategori</th>
                      <th scope="col">Keterangan</th>
                      <th scope="col" className="right">
                        Nominal Biaya
                      </th>
                      <th scope="col" className="right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredExpenses.map((exp) => (
                      <tr key={exp.id}>
                        <td>{formatDateShort(exp.date)}</td>
                        <td>
                          <span className="badge badge-info">{exp.category}</span>
                        </td>
                        <td>{exp.note || <span className="muted">–</span>}</td>
                        <td
                          className="right num"
                          style={{ fontWeight: 700, color: 'var(--danger)' }}
                        >
                          -{formatRupiah(exp.amount)}
                        </td>
                        <td className="right">
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-icon"
                            style={{ color: 'var(--danger)' }}
                            aria-label={`Hapus pengeluaran ${exp.category}`}
                            title="Hapus Pengeluaran"
                            onClick={() => handleDeleteExpense(exp)}
                          >
                            <Icon name="trash" size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* TAB 2: Riwayat Tutup Kasir */}
        {activeTab === 'sessions' && (
          <>
            <div className="toolbar">
              <span className="muted">
                Riwayat pembukaan dan penutupan shift kasir toko beserta catatan selisih fisik uang.
              </span>
            </div>

            {sessions.length === 0 ? (
              <EmptyState
                icon="receipt"
                title="Belum Ada Riwayat Sesi Kasir"
                text="Buka kasir di awal shift dan lakukan tutup kasir saat toko tutup untuk membandingkan uang di laci."
                action={
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setOpenSessionModalOpen(true)}
                  >
                    <Icon name="wallet" size={16} /> Buka Kasir Pertama
                  </button>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Sesi #</th>
                      <th scope="col">Waktu Buka</th>
                      <th scope="col">Waktu Tutup</th>
                      <th scope="col" className="right">
                        Modal Awal
                      </th>
                      <th scope="col" className="right">
                        Uang Fisik Dihitung
                      </th>
                      <th scope="col" className="right">
                        Selisih Kas
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col" className="right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((sess) => {
                      const isClosed = sess.status === 'closed'
                      const diff = sess.difference ?? 0
                      return (
                        <tr key={sess.id}>
                          <td className="num font-bold">Sesi #{sess.id}</td>
                          <td>{formatDateShort(sess.openedAt)}</td>
                          <td>
                            {sess.closedAt ? (
                              formatDateShort(sess.closedAt)
                            ) : (
                              <span style={{ color: 'var(--primary)', fontWeight: 600 }}>
                                Sedang Berjalan
                              </span>
                            )}
                          </td>
                          <td className="right num">{formatRupiah(sess.openingCash)}</td>
                          <td className="right num">
                            {isClosed ? formatRupiah(sess.countedCash ?? 0) : '–'}
                          </td>
                          <td
                            className="right num"
                            style={{
                              fontWeight: 700,
                              color: !isClosed
                                ? 'var(--text-muted)'
                                : diff >= 0
                                  ? 'var(--success)'
                                  : 'var(--danger)',
                            }}
                          >
                            {isClosed ? `${diff >= 0 ? '+' : ''}${formatRupiah(diff)}` : '–'}
                          </td>
                          <td>
                            {isClosed ? (
                              <span className="badge badge-success">Selesai</span>
                            ) : (
                              <span className="badge badge-warning">Aktif (Open)</span>
                            )}
                          </td>
                          <td className="right">
                            <button
                              type="button"
                              className="btn btn-sm btn-subtle"
                              onClick={() => setDetailSessionId(sess.id)}
                            >
                              <Icon name="search" size={14} /> Rincian
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* TAB 3: Buku Kas Kasir (Mutasi Kas) */}
        {activeTab === 'ledger' && (
          <>
            <div className="toolbar">
              <span className="muted">
                Catatan mutasi real-time semua uang kas fisik yang keluar dan masuk ke laci kasir.
              </span>
            </div>

            {ledger.length === 0 ? (
              <EmptyState
                icon="chart"
                title="Buku Kas Masih Kosong"
                text="Transaksi penjualan, penerimaan piutang bon, biaya, dan pembelian tunai akan tercatat di sini."
              />
            ) : (
              <div className="table-wrap" style={{ maxHeight: '460px', overflowY: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Waktu</th>
                      <th scope="col">Jenis Transaksi</th>
                      <th scope="col">Keterangan</th>
                      <th scope="col" className="right">
                        Arus Kas
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((entry) => {
                      const isPositive = entry.amount > 0
                      return (
                        <tr key={entry.id}>
                          <td>{formatDateShort(entry.date)}</td>
                          <td>
                            <span className="badge badge-neutral">{entry.type}</span>
                          </td>
                          <td>{entry.note || '–'}</td>
                          <td
                            className="right num"
                            style={{
                              fontWeight: 700,
                              color: isPositive ? 'var(--success)' : 'var(--danger)',
                            }}
                          >
                            {isPositive
                              ? `+${formatRupiah(entry.amount)}`
                              : `-${formatRupiah(Math.abs(entry.amount))}`}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      <ExpenseFormModal
        open={expenseModalOpen}
        sessionId={activeSession?.id}
        onClose={() => setExpenseModalOpen(false)}
      />

      <OpenCashSessionModal
        open={openSessionModalOpen}
        onClose={() => setOpenSessionModalOpen(false)}
      />

      <CloseCashSessionModal
        open={closeSessionModalOpen}
        session={activeSession}
        onClose={() => setCloseSessionModalOpen(false)}
      />

      <ManualCashModal
        open={manualCashModalOpen}
        sessionId={activeSession?.id}
        onClose={() => setManualCashModalOpen(false)}
      />

      <SessionDetailModal
        open={detailSessionId !== undefined}
        sessionId={detailSessionId}
        onClose={() => setDetailSessionId(undefined)}
      />
    </div>
  )
}
