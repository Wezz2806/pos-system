import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { TrendChart } from '../../components/charts/TrendChart'
import { formatRupiah } from '../../domain/money'
import { endOfDayISO, formatDateShort, startOfDayISO } from '../../domain/date'
import {
  getDashboardMetrics,
  getSalesTrend,
  type DashboardMetrics,
  type TrendPoint,
} from '../../services/reports'

export function DashboardPage() {
  const salesCount = useLiveQuery(() => db.sales.count())
  const expCount = useLiveQuery(() => db.expenses.count())
  const prodCount = useLiveQuery(() => db.products.count())
  const writeOffCount = useLiveQuery(() => db.stockWriteOffs.count())

  const recentSales = useLiveQuery(() =>
    db.sales
      .where('status')
      .equals('completed')
      .reverse()
      .limit(5)
      .toArray(),
  )

  const activeCashSession = useLiveQuery(() =>
    db.cashSessions.where('status').equals('open').first(),
  )

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null)
  const [weekTrend, setWeekTrend] = useState<TrendPoint[]>([])

  useEffect(() => {
    let cancelled = false
    const now = new Date()
    const past = new Date(now)
    past.setDate(past.getDate() - 6)

    Promise.all([
      getDashboardMetrics(db),
      getSalesTrend(db, { startDate: startOfDayISO(past), endDate: endOfDayISO(now) }, 'day'),
    ]).then(([res, trend]) => {
      if (!cancelled) {
        setMetrics(res)
        setWeekTrend(trend)
      }
    })
    return () => {
      cancelled = true
    }
  }, [salesCount, expCount, prodCount, writeOffCount])

  const netWorth =
    (metrics?.totalStockAsset ?? 0) +
    (metrics?.cashInDrawer ?? 0) +
    (metrics?.activeReceivables ?? 0) -
    (metrics?.activePayables ?? 0)

  return (
    <div className="page">
      <PageHeader
        title="Dashboard Toko Kelontong"
        subtitle="Ringkasan kinerja kasir hari ini, status kas laci, piutang bon, dan total aset modal"
        actions={
          <Link to="/kasir" className="btn btn-primary" id="btn-dashboard-ke-kasir">
            <Icon name="cart" size={16} /> Buka Layar Kasir
          </Link>
        }
      />

      {/* Sesi Kasir Status Banner */}
      {activeCashSession ? (
        <div className="status-banner active">
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <span className="badge badge-success">KASIR BUKA</span>
            <span style={{ fontWeight: 600 }}>
              Sesi aktif sejak {formatDateShort(activeCashSession.openedAt)} · Modal awal{' '}
              <strong className="num">{formatRupiah(activeCashSession.openingCash)}</strong>
            </span>
          </div>
          <Link to="/keuangan" className="btn btn-sm btn-outline">
            Kelola Kasir <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      ) : (
        <div className="status-banner idle">
          <div className="muted">
            Kasir belum dibuka hari ini. Buka register untuk mencatat modal uang kembalian.
          </div>
          <Link to="/keuangan" className="btn btn-sm btn-primary">
            <Icon name="wallet" size={14} /> Buka Kasir Sekarang
          </Link>
        </div>
      )}

      {/* 4 Stat Cards Utama */}
      <div className="grid grid-4">
        <div className="card stat">
          <span className="stat-label">Omzet Penjualan Hari Ini</span>
          <span className="stat-value num" style={{ color: 'var(--primary)' }}>
            {formatRupiah(metrics?.todayRevenue ?? 0)}
          </span>
          <span className="stat-hint">{metrics?.todaySalesCount ?? 0} Transaksi selesai</span>
        </div>

        <div className="card stat">
          <span className="stat-label">Laba Bersih Hari Ini</span>
          <span
            className="stat-value num"
            style={{
              color: (metrics?.todayNetProfit ?? 0) >= 0 ? 'var(--success)' : 'var(--danger)',
            }}
          >
            {formatRupiah(metrics?.todayNetProfit ?? 0)}
          </span>
          <span className="stat-hint">
            Laba kotor {formatRupiah(metrics?.todayGrossProfit ?? 0)} − biaya{' '}
            {formatRupiah(metrics?.todayExpenses ?? 0)}
            {(metrics?.todayWriteOffLoss ?? 0) > 0 &&
              ` − kerugian barang ${formatRupiah(metrics?.todayWriteOffLoss ?? 0)}`}
          </span>
        </div>

        <div className="card stat">
          <span className="stat-label">Nilai Aset Stok (Modal HPP)</span>
          <span className="stat-value num">{formatRupiah(metrics?.totalStockAsset ?? 0)}</span>
          <span className="stat-hint">Modal barang tertanam di rak toko</span>
        </div>

        <div className="card stat">
          <span className="stat-label">Piutang Bon Beredar</span>
          <span
            className="stat-value num"
            style={{
              color: (metrics?.activeReceivables ?? 0) > 0 ? 'var(--warning)' : undefined,
            }}
          >
            {formatRupiah(metrics?.activeReceivables ?? 0)}
          </span>
          <span className="stat-hint">Uang toko di tangan pelanggan</span>
        </div>
      </div>

      {/* Baris Kedua: Ringkasan Kesehatan Keuangan & Transaksi Terakhir */}
      <div className="grid grid-2">
        {/* Ringkasan Keuangan Kas Toko */}
        <div className="card card-flush">
          <div className="card-head">
            <div className="card-title">
              <Icon name="wallet" size={18} />
              <span>Kesehatan Keuangan Toko</span>
            </div>
            <Link to="/laporan" className="btn btn-xs btn-ghost" style={{ color: 'var(--primary)' }}>
              Lihat Laporan <Icon name="arrow-right" size={14} />
            </Link>
          </div>

          <div className="card-pad">
            <div className="summary-list">
              <div className="summary-row">
                <span className="muted">Kas Fisik di Laci Register</span>
                <span className="num font-bold">{formatRupiah(metrics?.cashInDrawer ?? 0)}</span>
              </div>
              <div className="summary-row">
                <span className="muted">Total Nilai Stok Barang (Modal)</span>
                <span className="num font-bold">{formatRupiah(metrics?.totalStockAsset ?? 0)}</span>
              </div>
              <div className="summary-row">
                <span className="muted">Piutang Bon Belum Lunas</span>
                <span className="num font-bold" style={{ color: 'var(--warning)' }}>
                  {formatRupiah(metrics?.activeReceivables ?? 0)}
                </span>
              </div>
              <div className="summary-row">
                <span className="muted">Hutang ke Supplier</span>
                <span className="num font-bold" style={{ color: 'var(--danger)' }}>
                  {formatRupiah(metrics?.activePayables ?? 0)}
                </span>
              </div>
              {(metrics?.todayWriteOffLoss ?? 0) > 0 && (
                <div className="summary-row">
                  <span className="muted">Kerugian Barang Kadaluarsa/Rusak Hari Ini</span>
                  <span className="num font-bold" style={{ color: 'var(--danger)' }}>
                    -{formatRupiah(metrics?.todayWriteOffLoss ?? 0)}
                  </span>
                </div>
              )}
            </div>

            <div className="summary-total">
              <span>Kekayaan Bersih Toko (Net Worth)</span>
              <span className="num">{formatRupiah(netWorth)}</span>
            </div>
          </div>
        </div>

        {/* Transaksi Penjualan Terbaru */}
        <div className="card card-flush">
          <div className="card-head">
            <div className="card-title">
              <Icon name="receipt" size={18} />
              <span>Transaksi Penjualan Terakhir</span>
            </div>
            <Link to="/kasir" className="btn btn-xs btn-ghost" style={{ color: 'var(--primary)' }}>
              Buka Kasir <Icon name="arrow-right" size={14} />
            </Link>
          </div>

          {!recentSales || recentSales.length === 0 ? (
            <EmptyState
              icon="receipt"
              title="Belum ada transaksi hari ini"
              text="Transaksi penjualan yang selesai di layar kasir akan tampil di sini."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">No. Faktur</th>
                    <th scope="col">Waktu</th>
                    <th scope="col" className="right">
                      Total
                    </th>
                    <th scope="col" className="right">
                      Laba
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.map((s) => (
                    <tr key={s.id}>
                      <td className="num font-bold">{s.invoiceNo}</td>
                      <td>{formatDateShort(s.date)}</td>
                      <td className="right num">{formatRupiah(s.total)}</td>
                      <td className="right num" style={{ fontWeight: 700, color: 'var(--success)' }}>
                        +{formatRupiah(s.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Tren Penjualan 7 Hari Terakhir */}
      {weekTrend.length > 0 && (
        <div className="card card-flush">
          <div className="card-head">
            <div className="card-title">
              <Icon name="chart" size={18} />
              <span>Tren Penjualan 7 Hari Terakhir</span>
            </div>
            <Link to="/laporan" className="btn btn-xs btn-ghost" style={{ color: 'var(--primary)' }}>
              Analisis Lengkap <Icon name="arrow-right" size={14} />
            </Link>
          </div>
          <TrendChart
            points={weekTrend}
            valueLabel="Omzet"
            secondaryLabel="Laba Kotor"
            ariaLabel="Tren omzet dan laba kotor penjualan 7 hari terakhir"
          />
        </div>
      )}
    </div>
  )
}
