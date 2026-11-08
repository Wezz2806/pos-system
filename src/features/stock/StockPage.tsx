import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Product, StockMovementType } from '../../db/types'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { formatDateShort } from '../../domain/date'
import { PurchaseFormModal } from './PurchaseFormModal'
import { PurchaseDetailModal } from './PurchaseDetailModal'
import { StockOpnameModal } from './StockOpnameModal'
import { StockOpnameDetailModal } from './StockOpnameDetailModal'
import { QuickAdjustModal } from './QuickAdjustModal'
import { WriteOffFormModal } from './WriteOffFormModal'
import { WriteOffDetailModal } from './WriteOffDetailModal'
import { ExportModal } from '../../components/ExportModal'
import { isLowStock } from '../products/useProductData'
import { getStockMovements } from '../../services/stockOpname'
import { WRITE_OFF_REASON_LABELS } from '../../services/writeOffs'

type StockTab = 'purchases' | 'opname' | 'movements' | 'low_stock' | 'writeoffs'

export function StockPage() {
  const [activeTab, setActiveTab] = useState<StockTab>('purchases')

  // Live queries
  const rawProducts = useLiveQuery(() => db.products.filter((p) => Boolean(p.active)).toArray())
  const rawPurchases = useLiveQuery(() => db.purchases.orderBy('id').reverse().limit(50).toArray())
  const rawOpnames = useLiveQuery(() => db.stockOpnames.orderBy('id').reverse().limit(50).toArray())
  const rawSuppliers = useLiveQuery(() => db.suppliers.toArray())
  const rawWriteOffs = useLiveQuery(() => db.stockWriteOffs.orderBy('id').reverse().limit(50).toArray())

  const products = useMemo(() => rawProducts ?? [], [rawProducts])
  const purchases = useMemo(() => rawPurchases ?? [], [rawPurchases])
  const opnames = useMemo(() => rawOpnames ?? [], [rawOpnames])
  const suppliers = useMemo(() => rawSuppliers ?? [], [rawSuppliers])
  const writeOffs = useMemo(() => rawWriteOffs ?? [], [rawWriteOffs])

  // Modals state
  const [purchaseFormOpen, setPurchaseFormOpen] = useState(false)
  const [detailPurchaseId, setDetailPurchaseId] = useState<number>()
  const [opnameModalOpen, setOpnameModalOpen] = useState(false)
  const [detailOpnameId, setDetailOpnameId] = useState<number>()
  const [adjustProduct, setAdjustProduct] = useState<Product>()
  const [writeOffFormOpen, setWriteOffFormOpen] = useState(false)
  const [writeOffInitialProduct, setWriteOffInitialProduct] = useState<Product>()
  const [detailWriteOffId, setDetailWriteOffId] = useState<number>()
  const [exportOpen, setExportOpen] = useState(false)

  // Filter state
  const [searchPurchase, setSearchPurchase] = useState('')
  const [selectedProductFilter, setSelectedProductFilter] = useState<number | undefined>(undefined)

  // Movements query
  const rawMovements = useLiveQuery(
    () =>
      getStockMovements(db, {
        productId: selectedProductFilter,
        limit: 100,
      }),
    [selectedProductFilter],
  )
  const movements = useMemo(() => rawMovements ?? [], [rawMovements])
  const loadingMovements = rawMovements === undefined

  // Ringkasan Statistik Stok
  const stats = useMemo(() => {
    let totalStockAsset = 0
    let lowStockCount = 0

    for (const p of products) {
      if (p.stock > 0) {
        totalStockAsset += Math.round(p.stock * p.costPrice)
      }
      if (isLowStock(p)) {
        lowStockCount++
      }
    }

    const completedPurchases = purchases.filter((p) => p.status === 'completed')
    const totalPurchasesAmount = completedPurchases.reduce((acc, p) => acc + p.total, 0)

    return {
      totalProducts: products.length,
      totalStockAsset,
      lowStockCount,
      totalPurchasesAmount,
    }
  }, [products, purchases])

  // Filter Purchases
  const filteredPurchases = useMemo(() => {
    const q = searchPurchase.trim().toLowerCase()
    return purchases.filter((p) => {
      if (!q) return true
      const s = suppliers.find((sup) => sup.id === p.supplierId)
      return p.refNo.toLowerCase().includes(q) || (s && s.name.toLowerCase().includes(q))
    })
  }, [purchases, suppliers, searchPurchase])

  // Low Stock list
  const lowStockProducts = useMemo(() => {
    return products
      .filter((p) => isLowStock(p))
      .sort((a, b) => a.stock - a.minStock - (b.stock - b.minStock))
  }, [products])

  const getMovementBadge = (type: StockMovementType) => {
    switch (type) {
      case 'purchase':
        return <span className="badge badge-success">Barang Masuk</span>
      case 'sale':
        return <span className="badge badge-info">Penjualan</span>
      case 'opname':
        return <span className="badge badge-warning">Stok Opname</span>
      case 'adjustment':
        return <span className="badge badge-neutral">Penyesuaian</span>
      case 'purchase_void':
        return <span className="badge badge-danger">Batal Beli</span>
      case 'sale_void':
        return <span className="badge badge-danger">Batal Jual</span>
      case 'write_off':
        return <span className="badge badge-danger">Retur / Dibuang</span>
      case 'write_off_void':
        return <span className="badge badge-neutral">Batal Retur</span>
      default:
        return <span className="badge">{type}</span>
    }
  }

  return (
    <div className="page">
      <PageHeader
        title="Manajemen Stok &amp; Pembelian"
        subtitle="Penerimaan barang dari supplier, stok opname fisik, kartu mutasi stok, dan peringatan limit"
        actions={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setWriteOffInitialProduct(undefined)
                setWriteOffFormOpen(true)
              }}
              id="btn-header-retur-barang"
            >
              <Icon name="trash" size={16} /> Retur / Kadaluarsa
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setOpnameModalOpen(true)}
              id="btn-mulai-opname"
            >
              <Icon name="check" size={16} /> Stok Opname
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setExportOpen(true)}
              id="btn-ekspor-stok"
              title="Ekspor data stok, pembelian, dan kartu mutasi ke Excel atau CSV"
            >
              <Icon name="download" size={16} /> Ekspor (.csv / .xlsx)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setPurchaseFormOpen(true)}
              id="btn-catat-barang-masuk"
            >
              <Icon name="plus" size={16} /> Catat Barang Masuk
            </button>
          </>
        }
      />

      {/* 4 Stat Cards */}
      <div className="grid grid-4">
        <div className="card stat">
          <span className="stat-label">Total Nilai Aset Stok (HPP)</span>
          <span className="stat-value num" style={{ color: 'var(--primary)' }}>
            {formatRupiah(stats.totalStockAsset)}
          </span>
          <span className="stat-hint">Modal tertanam pada stok barang</span>
        </div>
        <button
          type="button"
          className={`card stat stat-interactive ${activeTab === 'low_stock' ? 'is-selected' : ''}`}
          onClick={() => setActiveTab('low_stock')}
        >
          <span className="stat-label">Peringatan Stok Menipis</span>
          <span
            className="stat-value num"
            style={{ color: stats.lowStockCount > 0 ? 'var(--danger)' : undefined }}
          >
            {stats.lowStockCount}
          </span>
          <span className="stat-hint">Klik untuk melihat stok di bawah minimum</span>
        </button>
        <div className="card stat">
          <span className="stat-label">Total Item Produk Aktif</span>
          <span className="stat-value num">{stats.totalProducts}</span>
          <span className="stat-hint">Barang siap jual di toko</span>
        </div>
        <button
          type="button"
          className={`card stat stat-interactive ${activeTab === 'purchases' ? 'is-selected' : ''}`}
          onClick={() => setActiveTab('purchases')}
        >
          <span className="stat-label">Pengadaan Terakhir</span>
          <span className="stat-value num">{purchases.length} Faktur</span>
          <span className="stat-hint">Riwayat faktur masuk</span>
        </button>
      </div>

      {/* Tab Navigation Card */}
      <div className="card card-flush">
        <div className="card-tabs">
          <div className="segmented" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className={activeTab === 'purchases' ? 'active' : ''}
              onClick={() => setActiveTab('purchases')}
            >
              <Icon name="truck" size={16} /> Barang Masuk ({purchases.length})
            </button>
            <button
              type="button"
              className={activeTab === 'opname' ? 'active' : ''}
              onClick={() => setActiveTab('opname')}
            >
              <Icon name="check" size={16} /> Stok Opname ({opnames.length})
            </button>
            <button
              type="button"
              className={activeTab === 'movements' ? 'active' : ''}
              onClick={() => setActiveTab('movements')}
            >
              <Icon name="receipt" size={16} /> Kartu Stok / Mutasi
            </button>
            <button
              type="button"
              className={activeTab === 'low_stock' ? 'active' : ''}
              style={{
                color: stats.lowStockCount > 0 && activeTab !== 'low_stock' ? 'var(--danger)' : undefined,
              }}
              onClick={() => setActiveTab('low_stock')}
            >
              <Icon name="alert" size={16} /> Stok Menipis ({stats.lowStockCount})
            </button>
            <button
              type="button"
              className={activeTab === 'writeoffs' ? 'active' : ''}
              onClick={() => setActiveTab('writeoffs')}
            >
              <Icon name="trash" size={16} /> Retur / Kadaluarsa ({writeOffs.length})
            </button>
          </div>
        </div>

        {/* TAB 1: Barang Masuk / Pembelian */}
        {activeTab === 'purchases' && (
          <>
            <div className="toolbar">
              <div className="search">
                <Icon name="search" size={18} />
                <input
                  className="input"
                  placeholder="Cari no. faktur atau nama supplier…"
                  value={searchPurchase}
                  onChange={(e) => setSearchPurchase(e.target.value)}
                />
                {searchPurchase && (
                  <button
                    type="button"
                    className="search-clear"
                    aria-label="Bersihkan pencarian"
                    onClick={() => setSearchPurchase('')}
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </div>
            </div>

            {filteredPurchases.length === 0 ? (
              <EmptyState
                icon="truck"
                title="Belum Ada Pembelian / Barang Masuk"
                text="Catat penerimaan barang dari supplier untuk menambah stok dan menghitung HPP otomatis."
                action={
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setPurchaseFormOpen(true)}
                  >
                    <Icon name="plus" size={16} /> Catat Barang Masuk Sekarang
                  </button>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">No. Faktur</th>
                      <th scope="col">Tanggal</th>
                      <th scope="col">Supplier</th>
                      <th scope="col" className="right">
                        Total Belanja
                      </th>
                      <th scope="col" className="right">
                        Dibayar
                      </th>
                      <th scope="col" className="right">
                        Sisa Tempo
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col" className="right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPurchases.map((p) => {
                      const sup = suppliers.find((s) => s.id === p.supplierId)
                      return (
                        <tr key={p.id} className={p.status === 'void' ? 'dim' : ''}>
                          <td className="num font-bold">{p.refNo}</td>
                          <td>{formatDateShort(p.date)}</td>
                          <td>{sup ? sup.name : <span className="muted">Tunai</span>}</td>
                          <td className="right num">{formatRupiah(p.total)}</td>
                          <td className="right num">{formatRupiah(p.paidAmount)}</td>
                          <td
                            className="right num"
                            style={{
                              fontWeight: 600,
                              color: p.debtRemaining > 0 ? 'var(--danger)' : 'var(--text-muted)',
                            }}
                          >
                            {p.debtRemaining > 0 ? formatRupiah(p.debtRemaining) : '–'}
                          </td>
                          <td>
                            {p.status === 'void' ? (
                              <span className="badge badge-danger">Batal (Void)</span>
                            ) : p.debtRemaining === 0 ? (
                              <span className="badge badge-success">Lunas</span>
                            ) : (
                              <span className="badge badge-warning">Tempo</span>
                            )}
                          </td>
                          <td className="right">
                            <button
                              type="button"
                              className="btn btn-sm btn-subtle"
                              onClick={() => setDetailPurchaseId(p.id)}
                            >
                              <Icon name="search" size={14} /> Detail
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

        {/* TAB 2: Stok Opname */}
        {activeTab === 'opname' && (
          <>
            <div className="toolbar" style={{ justifyContent: 'space-between' }}>
              <span className="muted">
                Riwayat sesi pencocokan stok fisik toko vs stok komputer.
              </span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setOpnameModalOpen(true)}
              >
                <Icon name="plus" size={14} /> Mulai Sesi Opname Baru
              </button>
            </div>

            {opnames.length === 0 ? (
              <EmptyState
                icon="check"
                title="Belum Ada Riwayat Stok Opname"
                text="Lakukan stok opname berkala untuk menyesuaikan stok fisik di toko Anda."
                action={
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setOpnameModalOpen(true)}
                  >
                    <Icon name="check" size={16} /> Mulai Stok Opname Pertama
                  </button>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Sesi #</th>
                      <th scope="col">Tanggal &amp; Waktu</th>
                      <th scope="col">Keterangan / Catatan</th>
                      <th scope="col" className="right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {opnames.map((op) => (
                      <tr key={op.id}>
                        <td className="num font-bold">Opname #{op.id}</td>
                        <td>{formatDateShort(op.date)}</td>
                        <td>{op.note || <span className="muted">–</span>}</td>
                        <td className="right">
                          <button
                            type="button"
                            className="btn btn-sm btn-subtle"
                            onClick={() => setDetailOpnameId(op.id)}
                          >
                            <Icon name="search" size={14} /> Lihat Hasil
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

        {/* TAB 3: Kartu Stok / Mutasi */}
        {activeTab === 'movements' && (
          <>
            <div className="toolbar">
              <label htmlFor="filter-mutasi-produk" style={{ fontWeight: 600 }}>
                Filter Produk:
              </label>
              <select
                id="filter-mutasi-produk"
                className="select"
                style={{ minWidth: '280px' }}
                value={selectedProductFilter ?? ''}
                onChange={(e) =>
                  setSelectedProductFilter(e.target.value ? Number(e.target.value) : undefined)
                }
              >
                <option value="">Semua Produk (100 Mutasi Terakhir)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Stok: {p.stock} {p.baseUnit})
                  </option>
                ))}
              </select>
            </div>

            {loadingMovements ? (
              <div className="empty">
                <p>Memuat riwayat mutasi kartu stok…</p>
              </div>
            ) : movements.length === 0 ? (
              <EmptyState
                icon="receipt"
                title="Belum Ada Riwayat Mutasi Stok"
                text="Mutasi akan tercatat otomatis saat terjadi transaksi penjualan, pembelian, atau opname."
              />
            ) : (
              <div className="table-wrap" style={{ maxHeight: '460px', overflowY: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Waktu</th>
                      <th scope="col">Produk</th>
                      <th scope="col">Jenis Transaksi</th>
                      <th scope="col" className="right">
                        Perubahan
                      </th>
                      <th scope="col" className="right">
                        Stok Akhir
                      </th>
                      <th scope="col">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((m) => {
                      const isPositive = m.qtyBase > 0
                      return (
                        <tr key={m.id}>
                          <td>{formatDateShort(m.date)}</td>
                          <td className="cell-main">{m.productName}</td>
                          <td>{getMovementBadge(m.type)}</td>
                          <td
                            className="right num"
                            style={{
                              fontWeight: 700,
                              color: isPositive ? 'var(--success)' : 'var(--danger)',
                            }}
                          >
                            {isPositive ? `+${m.qtyBase}` : m.qtyBase} {m.baseUnit}
                          </td>
                          <td className="right num" style={{ fontWeight: 600 }}>
                            {m.stockAfter} {m.baseUnit}
                          </td>
                          <td className="muted">{m.note || '–'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* TAB 4: Peringatan Stok Menipis */}
        {activeTab === 'low_stock' && (
          <>
            <div className="toolbar">
              <span className="muted">
                Produk dengan kuantitas stok di bawah atau sama dengan batas minimum toko. Segera lakukan
                order ke supplier.
              </span>
            </div>

            {lowStockProducts.length === 0 ? (
              <EmptyState
                icon="check"
                title="Semua Stok Aman!"
                text="Tidak ada barang yang berada di bawah batas stok minimum."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Nama Produk</th>
                      <th scope="col" className="right">
                        Stok Saat Ini
                      </th>
                      <th scope="col" className="right">
                        Batas Minimum
                      </th>
                      <th scope="col" className="right">
                        Defisit / Kekurangan
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col" className="right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStockProducts.map((p) => {
                      const deficit = p.minStock - p.stock
                      const isOutOfStock = p.stock <= 0
                      return (
                        <tr key={p.id}>
                          <td>
                            <div className="cell-main">{p.name}</div>
                            <div className="cell-sub">Satuan dasar: {p.baseUnit}</div>
                          </td>
                          <td
                            className="right num"
                            style={{
                              fontWeight: 700,
                              color: isOutOfStock ? 'var(--danger)' : 'var(--warning)',
                            }}
                          >
                            {p.stock} {p.baseUnit}
                          </td>
                          <td className="right num">
                            {p.minStock} {p.baseUnit}
                          </td>
                          <td
                            className="right num"
                            style={{ fontWeight: 700, color: 'var(--danger)' }}
                          >
                            {deficit > 0 ? `Kurang ${deficit} ${p.baseUnit}` : 'Mencapai Batas'}
                          </td>
                          <td>
                            {isOutOfStock ? (
                              <span className="badge badge-danger">Habis (0)</span>
                            ) : (
                              <span className="badge badge-warning">Menipis</span>
                            )}
                          </td>
                          <td className="right">
                            <div className="cell-actions">
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => setPurchaseFormOpen(true)}
                              >
                                <Icon name="plus" size={14} /> Kulak / Beli
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-subtle"
                                onClick={() => setAdjustProduct(p)}
                              >
                                <Icon name="edit" size={14} /> Koreksi
                              </button>
                              {p.stock > 0 && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-subtle"
                                  onClick={() => {
                                    setWriteOffInitialProduct(p)
                                    setWriteOffFormOpen(true)
                                  }}
                                >
                                  <Icon name="trash" size={14} /> Buang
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
          </>
        )}

        {/* TAB 5: Retur / Barang Kadaluarsa */}
        {activeTab === 'writeoffs' && (
          <>
            <div className="toolbar" style={{ justifyContent: 'space-between' }}>
              <span className="muted">
                Barang kadaluarsa/rusak/hilang dikeluarkan dari stok tanpa pendapatan. Nilai modal dicatat
                sebagai kerugian.
              </span>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => {
                  setWriteOffInitialProduct(undefined)
                  setWriteOffFormOpen(true)
                }}
                id="btn-keluarkan-barang"
              >
                <Icon name="plus" size={14} /> Keluarkan Barang
              </button>
            </div>

            {writeOffs.length === 0 ? (
              <EmptyState
                icon="trash"
                title="Belum Ada Retur Barang"
                text="Catat barang kadaluarsa atau rusak agar stok akurat dan kerugian tercatat di laporan laba."
                action={
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => {
                      setWriteOffInitialProduct(undefined)
                      setWriteOffFormOpen(true)
                    }}
                  >
                    <Icon name="plus" size={16} /> Keluarkan Barang Pertama
                  </button>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">No. Dokumen</th>
                      <th scope="col">Tanggal</th>
                      <th scope="col">Alasan</th>
                      <th scope="col">Catatan</th>
                      <th scope="col" className="right">
                        Kerugian (HPP)
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col" className="right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {writeOffs.map((w) => (
                      <tr key={w.id} className={w.status === 'void' ? 'dim' : ''}>
                        <td className="num font-bold">{w.docNo}</td>
                        <td>{formatDateShort(w.date)}</td>
                        <td>
                          <span className="badge badge-warning">{WRITE_OFF_REASON_LABELS[w.reason]}</span>
                        </td>
                        <td>{w.note || <span className="muted">–</span>}</td>
                        <td className="right num" style={{ fontWeight: 700, color: 'var(--danger)' }}>
                          {formatRupiah(w.totalLoss)}
                        </td>
                        <td>
                          {w.status === 'void' ? (
                            <span className="badge badge-danger">Dibatalkan</span>
                          ) : (
                            <span className="badge badge-success">Tercatat</span>
                          )}
                        </td>
                        <td className="right">
                          <button
                            type="button"
                            className="btn btn-sm btn-subtle"
                            onClick={() => setDetailWriteOffId(w.id)}
                          >
                            <Icon name="search" size={14} /> Detail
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
      </div>

      {/* Modals */}
      <PurchaseFormModal
        open={purchaseFormOpen}
        onClose={() => setPurchaseFormOpen(false)}
      />

      <PurchaseDetailModal
        open={detailPurchaseId !== undefined}
        purchaseId={detailPurchaseId}
        onClose={() => setDetailPurchaseId(undefined)}
      />

      <StockOpnameModal
        open={opnameModalOpen}
        onClose={() => setOpnameModalOpen(false)}
      />

      <StockOpnameDetailModal
        open={detailOpnameId !== undefined}
        opnameId={detailOpnameId}
        onClose={() => setDetailOpnameId(undefined)}
      />

      <WriteOffFormModal
        open={writeOffFormOpen}
        initialProduct={writeOffInitialProduct}
        onClose={() => {
          setWriteOffFormOpen(false)
          setWriteOffInitialProduct(undefined)
        }}
      />

      <WriteOffDetailModal
        open={detailWriteOffId !== undefined}
        writeOffId={detailWriteOffId}
        onClose={() => setDetailWriteOffId(undefined)}
      />

      <QuickAdjustModal
        open={adjustProduct !== undefined}
        product={adjustProduct}
        onClose={() => setAdjustProduct(undefined)}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialDataset={activeTab === 'purchases' ? 'purchases' : activeTab === 'writeoffs' ? 'write_offs' : 'movements'}
      />
    </div>
  )
}
