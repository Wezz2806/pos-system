import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { TrendChart } from '../../components/charts/TrendChart'
import { RankBars } from '../../components/charts/RankBars'
import { ExportModal } from '../../components/ExportModal'
import { formatRupiah } from '../../domain/money'
import {
  getAssetReport,
  getProfitLossReport,
  getPurchasesByCustomer,
  getPurchasesBySupplier,
  getSalesTrend,
  getTopSellingProducts,
  type AssetReport,
  type CustomerPurchaseReport,
  type DateRange,
  type ProfitLossReport,
  type SupplierPurchaseReport,
  type TopProductItem,
  type TrendPoint,
} from '../../services/reports'
import { formatDateShort, startOfDayISO, endOfDayISO } from '../../domain/date'

type ReportTab =
  | 'assets'
  | 'profit_loss'
  | 'top_products'
  | 'sales_chart'
  | 'supplier_purchases'
  | 'member_purchases'
type PeriodFilter = 'today' | '7days' | '30days' | 'this_month' | 'all'

const PERIODS: { value: PeriodFilter; label: string }[] = [
  { value: 'today', label: 'Hari Ini' },
  { value: '7days', label: '7 Hari Terakhir' },
  { value: '30days', label: '30 Hari Terakhir' },
  { value: 'this_month', label: 'Bulan Ini' },
  { value: 'all', label: 'Semua Waktu' },
]

function rangeForPeriod(period: PeriodFilter): DateRange {
  const now = new Date()
  if (period === 'today') return { startDate: startOfDayISO(now), endDate: endOfDayISO(now) }
  if (period === '7days' || period === '30days') {
    const past = new Date(now)
    past.setDate(past.getDate() - (period === '7days' ? 7 : 30))
    return { startDate: startOfDayISO(past), endDate: endOfDayISO(now) }
  }
  if (period === 'this_month') {
    return {
      startDate: startOfDayISO(new Date(now.getFullYear(), now.getMonth(), 1)),
      endDate: endOfDayISO(now),
    }
  }
  return {}
}

function PeriodBar({
  period,
  onChange,
}: {
  period: PeriodFilter
  onChange: (p: PeriodFilter) => void
}) {
  return (
    <div className="card card-tabs" style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 700 }}>Periode Laporan:</span>
        <div className="segmented" style={{ flexWrap: 'wrap' }}>
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              className={period === p.value ? 'active' : ''}
              onClick={() => onChange(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function ReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>('assets')
  const [period, setPeriod] = useState<PeriodFilter>('this_month')

  // Live queries to trigger auto-refresh when sales, products, expenses change
  const rawSalesCount = useLiveQuery(() => db.sales.count())
  const rawExpCount = useLiveQuery(() => db.expenses.count())
  const rawProdCount = useLiveQuery(() => db.products.count())
  const rawPurchaseCount = useLiveQuery(() => db.purchases.count())
  const rawWriteOffCount = useLiveQuery(() => db.stockWriteOffs.count())

  const [assetReport, setAssetReport] = useState<AssetReport | null>(null)
  const [plReport, setPlReport] = useState<ProfitLossReport | null>(null)
  const [topProducts, setTopProducts] = useState<TopProductItem[]>([])
  const [salesTrend, setSalesTrend] = useState<TrendPoint[] | null>(null)
  const [supplierReport, setSupplierReport] = useState<SupplierPurchaseReport | null>(null)
  const [customerReport, setCustomerReport] = useState<CustomerPurchaseReport | null>(null)
  const [exportOpen, setExportOpen] = useState(false)

  // Load Asset Report
  useEffect(() => {
    let cancelled = false
    getAssetReport(db).then((res) => {
      if (!cancelled) setAssetReport(res)
    })
    return () => {
      cancelled = true
    }
  }, [rawSalesCount, rawExpCount, rawProdCount])

  // Load Profit & Loss and Top Products by Period
  useEffect(() => {
    let cancelled = false
    const { startDate, endDate } = rangeForPeriod(period)

    Promise.all([
      getProfitLossReport(db, { startDate, endDate }),
      getTopSellingProducts(db, 15),
    ]).then(([pl, top]) => {
      if (!cancelled) {
        setPlReport(pl)
        setTopProducts(top)
      }
    })

    return () => {
      cancelled = true
    }
  }, [period, rawSalesCount, rawExpCount, rawWriteOffCount])

  // Load chart data by Period
  useEffect(() => {
    let cancelled = false
    const range = rangeForPeriod(period)
    const granularity = period === 'all' ? 'month' : 'day'

    Promise.all([
      getSalesTrend(db, range, granularity),
      getPurchasesBySupplier(db, range, granularity),
      getPurchasesByCustomer(db, range),
    ]).then(([trend, sup, cust]) => {
      if (!cancelled) {
        setSalesTrend(trend)
        setSupplierReport(sup)
        setCustomerReport(cust)
      }
    })

    return () => {
      cancelled = true
    }
  }, [period, rawSalesCount, rawPurchaseCount])

  const loading = plReport === null

  return (
    <div className="page">
      <PageHeader
        title="Laporan &amp; Analisis Toko"
        subtitle="Total nilai aset stok barang, kekayaan bersih toko, perhitungan laba kotor &amp; bersih, dan produk terlaris"
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setExportOpen(true)}
            id="btn-ekspor-laporan"
            title="Ekspor laporan transaksi dan rekap data toko ke Excel (.xlsx) atau CSV (.csv)"
          >
            <Icon name="download" size={16} /> Ekspor Data (.csv / .xlsx)
          </button>
        }
      />

      {/* Tab Navigation Bar */}
      <div className="card card-tabs" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="segmented" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className={activeTab === 'assets' ? 'active' : ''}
            onClick={() => setActiveTab('assets')}
          >
            <Icon name="stock" size={16} /> Total Aset &amp; Kekayaan Bersih
          </button>
          <button
            type="button"
            className={activeTab === 'profit_loss' ? 'active' : ''}
            onClick={() => setActiveTab('profit_loss')}
          >
            <Icon name="chart" size={16} /> Laporan Laba Rugi (P&amp;L)
          </button>
          <button
            type="button"
            className={activeTab === 'top_products' ? 'active' : ''}
            onClick={() => setActiveTab('top_products')}
          >
            <Icon name="tag" size={16} /> Produk Terlaris &amp; Terfavorit
          </button>
          <button
            type="button"
            className={activeTab === 'sales_chart' ? 'active' : ''}
            onClick={() => setActiveTab('sales_chart')}
          >
            <Icon name="chart" size={16} /> Grafik Penjualan
          </button>
          <button
            type="button"
            className={activeTab === 'supplier_purchases' ? 'active' : ''}
            onClick={() => setActiveTab('supplier_purchases')}
          >
            <Icon name="truck" size={16} /> Pembelian Supplier
          </button>
          <button
            type="button"
            className={activeTab === 'member_purchases' ? 'active' : ''}
            onClick={() => setActiveTab('member_purchases')}
          >
            <Icon name="users" size={16} /> Pembelian Pelanggan
          </button>
        </div>
      </div>

      {/* TAB 1: TOTAL ASET & KEKAYAAN BERSIH */}
      {activeTab === 'assets' && (
        <div className="stack" style={{ gap: '20px' }}>
          {assetReport ? (
            <>
              {/* Hero Net Worth Card */}
              <div
                className="card card-pad"
                style={{
                  background: 'linear-gradient(135deg, var(--primary-soft) 0%, #f0fdfa 100%)',
                  borderColor: 'rgba(13, 148, 136, 0.35)',
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '20px',
                  }}
                >
                  <div>
                    <div className="stat-label">TOTAL ASET TOKO KELONTONG</div>
                    <div
                      className="num"
                      style={{ fontSize: '1.625rem', fontWeight: 800, color: 'var(--primary-ink)', marginTop: '4px' }}
                    >
                      {formatRupiah(assetReport.assets.totalAssets)}
                    </div>
                    <div className="stat-hint" style={{ marginTop: '4px' }}>
                      Nilai Stok Modal + Kas Laci + Piutang Bon
                    </div>
                  </div>

                  <div>
                    <div className="stat-label">TOTAL HUTANG KE SUPPLIER</div>
                    <div
                      className="num"
                      style={{ fontSize: '1.625rem', fontWeight: 800, color: 'var(--danger)', marginTop: '4px' }}
                    >
                      {formatRupiah(assetReport.assets.payables)}
                    </div>
                    <div className="stat-hint" style={{ marginTop: '4px' }}>
                      Kewajiban bayar faktur tempo supplier
                    </div>
                  </div>

                  <div>
                    <div className="stat-label">KEKAYAAN BERSIH (NET WORTH)</div>
                    <div
                      className="num"
                      style={{ fontSize: '1.625rem', fontWeight: 800, color: 'var(--text)', marginTop: '4px' }}
                    >
                      {formatRupiah(assetReport.assets.netWorth)}
                    </div>
                    <div className="stat-hint" style={{ marginTop: '4px' }}>
                      Total Aset dikurangi Total Hutang
                    </div>
                  </div>
                </div>
              </div>

              {/* Komponen Rincian Aset */}
              <div className="card card-flush">
                <div className="card-head">
                  <div className="card-title">
                    <Icon name="stock" size={18} />
                    <span>Rincian Komponen Aset &amp; Valuasi Stok Toko</span>
                  </div>
                </div>

                <div className="card-pad">
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                      gap: '16px',
                    }}
                  >
                    <div className="card" style={{ background: 'var(--surface-2)', padding: '16px' }}>
                      <div className="row" style={{ color: 'var(--primary)' }}>
                        <Icon name="stock" size={20} />
                        <span style={{ fontWeight: 700 }}>Nilai Modal Stok (HPP)</span>
                      </div>
                      <div className="num" style={{ fontSize: '1.375rem', fontWeight: 800, margin: '8px 0 4px' }}>
                        {formatRupiah(assetReport.stock.cost)}
                      </div>
                      <div className="cell-sub">
                        Total modal harga beli yang tertanam pada seluruh stok ({assetReport.totalStockQuantity} unit dari{' '}
                        {assetReport.activeProductCount} produk aktif).
                      </div>
                    </div>

                    <div className="card" style={{ background: 'var(--surface-2)', padding: '16px' }}>
                      <div className="row" style={{ color: 'var(--success)' }}>
                        <Icon name="tag" size={20} />
                        <span style={{ fontWeight: 700 }}>Nilai Jual Eceran Stok</span>
                      </div>
                      <div
                        className="num"
                        style={{ fontSize: '1.375rem', fontWeight: 800, margin: '8px 0 4px', color: 'var(--success)' }}
                      >
                        {formatRupiah(assetReport.stock.retail)}
                      </div>
                      <div className="cell-sub">
                        Perkiraan omzet bila seluruh stok barang terjual habis pada harga satuan eceran.
                      </div>
                    </div>

                    <div className="card" style={{ background: 'var(--surface-2)', padding: '16px' }}>
                      <div className="row" style={{ color: 'var(--warning)' }}>
                        <Icon name="chart" size={20} />
                        <span style={{ fontWeight: 700 }}>Potensi Laba di Stok</span>
                      </div>
                      <div
                        className="num"
                        style={{ fontSize: '1.375rem', fontWeight: 800, margin: '8px 0 4px', color: 'var(--warning)' }}
                      >
                        +{formatRupiah(assetReport.stock.potentialProfit)}
                      </div>
                      <div className="cell-sub">
                        Selisih antara nilai jual retail dan modal HPP seluruh stok barang saat ini.
                      </div>
                    </div>

                    <div className="card" style={{ background: 'var(--surface-2)', padding: '16px' }}>
                      <div className="row" style={{ color: 'var(--primary)' }}>
                        <Icon name="wallet" size={20} />
                        <span style={{ fontWeight: 700 }}>Kas Fisik di Laci Register</span>
                      </div>
                      <div className="num" style={{ fontSize: '1.375rem', fontWeight: 800, margin: '8px 0 4px' }}>
                        {formatRupiah(assetReport.cashInDrawer)}
                      </div>
                      <div className="cell-sub">
                        Saldo uang tunai yang tersedia di buku kas toko saat ini.
                      </div>
                    </div>

                    <div className="card" style={{ background: 'var(--surface-2)', padding: '16px' }}>
                      <div className="row" style={{ color: 'var(--warning)' }}>
                        <Icon name="users" size={20} />
                        <span style={{ fontWeight: 700 }}>Piutang Bon Pelanggan</span>
                      </div>
                      <div
                        className="num"
                        style={{ fontSize: '1.375rem', fontWeight: 800, margin: '8px 0 4px', color: 'var(--warning)' }}
                      >
                        {formatRupiah(assetReport.receivables)}
                      </div>
                      <div className="cell-sub">
                        Total uang toko yang masih tertahan di bon hutang pelanggan belum lunas.
                      </div>
                    </div>

                    <div className="card" style={{ background: 'var(--surface-2)', padding: '16px' }}>
                      <div className="row" style={{ color: 'var(--danger)' }}>
                        <Icon name="truck" size={20} />
                        <span style={{ fontWeight: 700 }}>Hutang Dagang Supplier</span>
                      </div>
                      <div
                        className="num"
                        style={{ fontSize: '1.375rem', fontWeight: 800, margin: '8px 0 4px', color: 'var(--danger)' }}
                      >
                        {formatRupiah(assetReport.payables)}
                      </div>
                      <div className="cell-sub">
                        Total tagihan belanja tempo ke supplier yang belum dilunasi toko.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="empty">
              <p>Memuat laporan aset…</p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LAPORAN LABA RUGI */}
      {activeTab === 'profit_loss' && (
        <div className="stack" style={{ gap: '20px' }}>
          <PeriodBar period={period} onChange={setPeriod} />

          {loading || !plReport ? (
            <div className="empty">
              <p>Memuat perhitungan laba rugi…</p>
            </div>
          ) : (
            <>
              {/* 4 Stat Cards */}
              <div className="grid grid-4">
                <div className="card stat">
                  <span className="stat-label">Laba Bersih Toko (Net Profit)</span>
                  <span
                    className="stat-value num"
                    style={{
                      color: plReport.netProfit >= 0 ? 'var(--success)' : 'var(--danger)',
                    }}
                  >
                    {formatRupiah(plReport.netProfit)}
                  </span>
                  <span className="stat-hint">Margin Bersih: {plReport.netMarginPercent}%</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Laba Kotor (Gross Profit)</span>
                  <span className="stat-value num" style={{ color: 'var(--primary)' }}>
                    {formatRupiah(plReport.grossProfit)}
                  </span>
                  <span className="stat-hint">Margin Kotor: {plReport.grossMarginPercent}%</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Penjualan Bersih (Omzet)</span>
                  <span className="stat-value num">{formatRupiah(plReport.revenueNet)}</span>
                  <span className="stat-hint">{plReport.transactionCount} Transaksi Selesai</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Biaya Operasional Toko</span>
                  <span className="stat-value num" style={{ color: 'var(--danger)' }}>
                    {formatRupiah(plReport.expenses)}
                  </span>
                  <span className="stat-hint">Pengeluaran beban toko</span>
                </div>
              </div>

              {/* Tabel Laporan Laba Rugi Komprehensif */}
              <div className="card card-flush">
                <div className="card-head">
                  <div className="card-title">
                    <Icon name="chart" size={18} />
                    <span>Laporan Perhitungan Laba Rugi</span>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="table">
                    <tbody>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Penjualan Kotor (Gross Revenue)</td>
                        <td className="right num">{formatRupiah(plReport.revenueGross)}</td>
                      </tr>
                      {plReport.discounts > 0 && (
                        <tr>
                          <td className="muted" style={{ paddingInlineStart: '36px' }}>
                            Potongan / Diskon Penjualan
                          </td>
                          <td className="right num" style={{ color: 'var(--danger)' }}>
                            -{formatRupiah(plReport.discounts)}
                          </td>
                        </tr>
                      )}
                      <tr style={{ background: 'var(--surface-2)', fontWeight: 700 }}>
                        <td>Penjualan Bersih (Net Revenue)</td>
                        <td className="right num">{formatRupiah(plReport.revenueNet)}</td>
                      </tr>
                      <tr>
                        <td style={{ paddingInlineStart: '36px', color: 'var(--danger)' }}>
                          Harga Pokok Penjualan (HPP / Modal Barang Terjual)
                        </td>
                        <td className="right num" style={{ color: 'var(--danger)' }}>
                          -{formatRupiah(plReport.cogs)}
                        </td>
                      </tr>
                      <tr style={{ background: 'var(--surface-2)', fontWeight: 700 }}>
                        <td>Laba Kotor (Gross Profit)</td>
                        <td className="right num" style={{ color: 'var(--primary)' }}>
                          {formatRupiah(plReport.grossProfit)}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ paddingInlineStart: '36px', color: 'var(--danger)' }}>
                          Beban Biaya Operasional (Listrik, Kemasan, Gaji, dll)
                        </td>
                        <td className="right num" style={{ color: 'var(--danger)' }}>
                          -{formatRupiah(plReport.expenses)}
                        </td>
                      </tr>
                      {plReport.writeOffLoss > 0 && (
                        <tr>
                          <td style={{ paddingInlineStart: '36px', color: 'var(--danger)' }}>
                            Kerugian Barang Kadaluarsa / Rusak / Hilang (HPP, tanpa pendapatan)
                          </td>
                          <td className="right num" style={{ color: 'var(--danger)' }}>
                            -{formatRupiah(plReport.writeOffLoss)}
                          </td>
                        </tr>
                      )}
                      <tr
                        style={{
                          background:
                            plReport.netProfit >= 0 ? 'var(--success-soft)' : 'var(--danger-soft)',
                          fontWeight: 800,
                          fontSize: '1rem',
                        }}
                      >
                        <td>LABA BERSIH (NET PROFIT)</td>
                        <td
                          className="right num"
                          style={{
                            color: plReport.netProfit >= 0 ? 'var(--success)' : 'var(--danger)',
                          }}
                        >
                          {formatRupiah(plReport.netProfit)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: PRODUK TERLARIS */}
      {activeTab === 'top_products' && (
        <div className="card card-flush">
          <div className="card-head">
            <div className="card-title">
              <Icon name="tag" size={18} />
              <span>Peringkat Produk Terlaris &amp; Kontribusi Laba Kotor</span>
            </div>
          </div>

          {topProducts.length === 0 ? (
            <EmptyState
              icon="tag"
              title="Belum ada data penjualan tercatat"
              text="Produk terlaris akan dihitung otomatis setelah transaksi penjualan selesai di kasir."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '64px' }}>
                      Rank
                    </th>
                    <th scope="col">Nama Produk</th>
                    <th scope="col" className="right">
                      Kuantitas Terjual
                    </th>
                    <th scope="col" className="right">
                      Total Omzet Penjualan
                    </th>
                    <th scope="col" className="right">
                      Kontribusi Laba Kotor
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((p, idx) => (
                    <tr key={p.productId}>
                      <td className="num font-bold">#{idx + 1}</td>
                      <td className="cell-main">{p.productName}</td>
                      <td className="right num">{p.qtySold} unit</td>
                      <td className="right num">{formatRupiah(p.revenue)}</td>
                      <td
                        className="right num"
                        style={{ fontWeight: 700, color: 'var(--success)' }}
                      >
                        +{formatRupiah(p.grossProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {/* TAB 4: GRAFIK PENJUALAN */}
      {activeTab === 'sales_chart' && (
        <div className="stack" style={{ gap: '20px' }}>
          <PeriodBar period={period} onChange={setPeriod} />
          {salesTrend === null ? (
            <div className="empty">
              <p>Memuat grafik penjualan…</p>
            </div>
          ) : salesTrend.length === 0 ? (
            <div className="card">
              <EmptyState
                icon="chart"
                title="Belum ada penjualan pada periode ini"
                text="Grafik akan muncul setelah ada transaksi penjualan yang selesai."
              />
            </div>
          ) : (
            <>
              <div className="grid grid-4">
                <div className="card stat">
                  <span className="stat-label">Total Omzet</span>
                  <span className="stat-value num" style={{ color: 'var(--primary)' }}>
                    {formatRupiah(salesTrend.reduce((a, p) => a + p.value, 0))}
                  </span>
                  <span className="stat-hint">Periode terpilih</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Total Laba Kotor</span>
                  <span className="stat-value num" style={{ color: 'var(--success)' }}>
                    {formatRupiah(salesTrend.reduce((a, p) => a + p.secondary, 0))}
                  </span>
                  <span className="stat-hint">Sebelum biaya &amp; kerugian</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Jumlah Transaksi</span>
                  <span className="stat-value num">{salesTrend.reduce((a, p) => a + p.count, 0)}</span>
                  <span className="stat-hint">Penjualan selesai</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Hari/Bulan Terbaik</span>
                  <span className="stat-value num">
                    {salesTrend.reduce((best, p) => (p.value > best.value ? p : best)).label}
                  </span>
                  <span className="stat-hint">
                    {formatRupiah(salesTrend.reduce((best, p) => (p.value > best.value ? p : best)).value)}
                  </span>
                </div>
              </div>

              <div className="card card-flush">
                <div className="card-head">
                  <div className="card-title">
                    <Icon name="chart" size={18} />
                    <span>Tren Penjualan {period === 'all' ? 'per Bulan' : 'per Hari'}</span>
                  </div>
                </div>
                <TrendChart
                  points={salesTrend}
                  valueLabel="Omzet"
                  secondaryLabel="Laba Kotor"
                  ariaLabel="Grafik batang tren omzet penjualan"
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: PEMBELIAN DARI SUPPLIER */}
      {activeTab === 'supplier_purchases' && (
        <div className="stack" style={{ gap: '20px' }}>
          <PeriodBar period={period} onChange={setPeriod} />
          {supplierReport === null ? (
            <div className="empty">
              <p>Memuat data pembelian…</p>
            </div>
          ) : supplierReport.count === 0 ? (
            <div className="card">
              <EmptyState
                icon="truck"
                title="Belum ada pembelian dari supplier"
                text="Catat barang masuk di menu Stok untuk melihat total pembelian per supplier."
              />
            </div>
          ) : (
            <>
              <div className="grid grid-4">
                <div className="card stat">
                  <span className="stat-label">Total Pembelian Barang</span>
                  <span className="stat-value num" style={{ color: 'var(--primary)' }}>
                    {formatRupiah(supplierReport.totalPurchases)}
                  </span>
                  <span className="stat-hint">{supplierReport.count} faktur</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Sudah Dibayar</span>
                  <span className="stat-value num">
                    {formatRupiah(supplierReport.bySupplier.reduce((a, r) => a + r.paid, 0))}
                  </span>
                  <span className="stat-hint">Dari faktur periode ini</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Sisa Hutang Tempo</span>
                  <span className="stat-value num" style={{ color: 'var(--danger)' }}>
                    {formatRupiah(supplierReport.bySupplier.reduce((a, r) => a + r.debtRemaining, 0))}
                  </span>
                  <span className="stat-hint">Belum lunas</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Supplier Terbesar</span>
                  <span className="stat-value num" style={{ fontSize: '1.1rem' }}>
                    {supplierReport.bySupplier[0].supplierName}
                  </span>
                  <span className="stat-hint">{formatRupiah(supplierReport.bySupplier[0].total)}</span>
                </div>
              </div>

              <div className="card card-flush">
                <div className="card-head">
                  <div className="card-title">
                    <Icon name="chart" size={18} />
                    <span>Tren Total Pembelian {period === 'all' ? 'per Bulan' : 'per Hari'}</span>
                  </div>
                </div>
                <TrendChart
                  points={supplierReport.trend}
                  valueLabel="Total Pembelian"
                  ariaLabel="Grafik batang total pembelian barang dari supplier"
                />
              </div>

              <div className="card card-flush">
                <div className="card-head">
                  <div className="card-title">
                    <Icon name="truck" size={18} />
                    <span>Total Pembelian per Supplier</span>
                  </div>
                </div>
                <RankBars
                  ariaLabel="Peringkat supplier berdasarkan total pembelian"
                  items={supplierReport.bySupplier.map((r) => ({
                    id: r.supplierId ?? 'cash',
                    label: r.supplierName,
                    value: r.total,
                    hint: `${r.count} faktur · dibayar ${formatRupiah(r.paid)} · sisa ${formatRupiah(r.debtRemaining)}`,
                  }))}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 6: PEMBELIAN OLEH PELANGGAN TERDAFTAR */}
      {activeTab === 'member_purchases' && (
        <div className="stack" style={{ gap: '20px' }}>
          <PeriodBar period={period} onChange={setPeriod} />
          {customerReport === null ? (
            <div className="empty">
              <p>Memuat data pembelian pelanggan…</p>
            </div>
          ) : customerReport.count === 0 ? (
            <div className="card">
              <EmptyState
                icon="users"
                title="Belum ada pembelian pelanggan terdaftar"
                text="Pilih pelanggan saat transaksi di kasir agar total belanjanya tercatat di sini. Penjualan tanpa pelanggan tidak dihitung."
              />
            </div>
          ) : (
            <>
              <div className="grid grid-4">
                <div className="card stat">
                  <span className="stat-label">Total Belanja Pelanggan</span>
                  <span className="stat-value num" style={{ color: 'var(--primary)' }}>
                    {formatRupiah(customerReport.totalMemberSales)}
                  </span>
                  <span className="stat-hint">Hanya pelanggan terdaftar</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Pelanggan Aktif Belanja</span>
                  <span className="stat-value num">{customerReport.byCustomer.length}</span>
                  <span className="stat-hint">{customerReport.count} transaksi</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Rata-rata Keranjang</span>
                  <span className="stat-value num">
                    {formatRupiah(Math.round(customerReport.totalMemberSales / customerReport.count))}
                  </span>
                  <span className="stat-hint">Per transaksi</span>
                </div>
                <div className="card stat">
                  <span className="stat-label">Pelanggan Teratas</span>
                  <span className="stat-value num" style={{ fontSize: '1.1rem' }}>
                    {customerReport.byCustomer[0].customerName}
                  </span>
                  <span className="stat-hint">{formatRupiah(customerReport.byCustomer[0].total)}</span>
                </div>
              </div>

              <div className="card card-flush">
                <div className="card-head">
                  <div className="card-title">
                    <Icon name="users" size={18} />
                    <span>Peringkat Total Pembelian Pelanggan</span>
                  </div>
                </div>
                <RankBars
                  ariaLabel="Peringkat pelanggan berdasarkan total nominal pembelian"
                  items={customerReport.byCustomer.slice(0, 10).map((r) => ({
                    id: r.customerId,
                    label: r.customerName,
                    value: r.total,
                    hint: `${r.count} transaksi · rata-rata ${formatRupiah(r.averageBasket)}`,
                  }))}
                />
              </div>

              <div className="card card-flush">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Pelanggan</th>
                        <th scope="col" className="right">
                          Transaksi
                        </th>
                        <th scope="col" className="right">
                          Rata-rata
                        </th>
                        <th scope="col" className="right">
                          Total Pembelian
                        </th>
                        <th scope="col">Terakhir Belanja</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerReport.byCustomer.map((r) => (
                        <tr key={r.customerId}>
                          <td className="cell-main">{r.customerName}</td>
                          <td className="right num">{r.count}</td>
                          <td className="right num">{formatRupiah(r.averageBasket)}</td>
                          <td className="right num" style={{ fontWeight: 800 }}>
                            {formatRupiah(r.total)}
                          </td>
                          <td>{formatDateShort(r.lastPurchaseAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialDataset={
          activeTab === 'supplier_purchases'
            ? 'purchases'
            : activeTab === 'member_purchases'
              ? 'customers'
              : 'sales'
        }
      />
    </div>
  )
}
