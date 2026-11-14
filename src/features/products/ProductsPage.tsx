import { useMemo, useState } from 'react'
import { db } from '../../db/db'
import type { ProductGroup } from '../../db/types'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { formatQty, formatRupiah } from '../../domain/money'
import { TIER_LABELS } from '../../domain/pricing'
import { computeStockValue } from '../../domain/reports'
import { seedDemoData } from '../../db/seed'
import { deleteProductGroup, removeProductFromGroup, setProductActive } from '../../services/products'
import { CategoryModal } from './CategoryModal'
import { ImportModal } from './ImportModal'
import { LabelModal } from './LabelModal'
import { ExportModal } from '../../components/ExportModal'
import { ProductFormModal } from './ProductFormModal'
import { ProductGroupFormModal } from './ProductGroupFormModal'
import { AssignToGroupModal } from './AssignToGroupModal'
import { AddVariantModal } from './AddVariantModal'
import { EditProductGroupModal } from './EditProductGroupModal'
import { isLowStock, useProductData, type ProductRow } from './useProductData'

type StockFilter = 'all' | 'low' | 'inactive'
type ProductTypeTab = 'regular' | 'variants' | 'all'
const PAGE_SIZE = 100

export function ProductsPage() {
  const toast = useToast()
  const data = useProductData()

  // Tab & Filter State
  const [activeTab, setActiveTab] = useState<ProductTypeTab>('regular')
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [filter, setFilter] = useState<StockFilter>('all')
  const [limit, setLimit] = useState(PAGE_SIZE)

  // Expand state for product groups in variants tab
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<number>>(new Set())

  // Modals state
  const [formOpen, setFormOpen] = useState(false)
  const [groupFormOpen, setGroupFormOpen] = useState(false)
  const [addVariantGroup, setAddVariantGroup] = useState<ProductGroup>()
  const [editGroup, setEditGroup] = useState<ProductGroup>()
  const [assignRow, setAssignRow] = useState<ProductRow>()
  const [editId, setEditId] = useState<number>()
  const [labelRow, setLabelRow] = useState<ProductRow>()
  const [catOpen, setCatOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)

  const rows = data?.rows
  const categories = useMemo(() => data?.categories ?? [], [data?.categories])
  const groups = useMemo(() => data?.groups ?? [], [data?.groups])

  // Klasifikasi data produk
  const regularRows = useMemo(() => (rows ?? []).filter((r) => r.product.groupId === undefined), [rows])
  const variantRows = useMemo(() => (rows ?? []).filter((r) => r.product.groupId !== undefined), [rows])

  // Hitung statistik
  const stats = useMemo(() => {
    const active = (rows ?? []).filter((r) => r.product.active)
    const regularActive = active.filter((r) => r.product.groupId === undefined)
    const variantActive = active.filter((r) => r.product.groupId !== undefined)
    const value = computeStockValue(
      active.map((r) => ({ stock: r.product.stock, costPrice: r.product.costPrice, retailPrice: r.base.priceRetail })),
    )
    return {
      count: active.length,
      regularCount: regularActive.length,
      variantCount: variantActive.length,
      low: active.filter((r) => isLowStock(r.product)).length,
      value,
    }
  }, [rows])

  const counts = useMemo(() => {
    const m = new Map<number, number>()
    for (const r of rows ?? []) {
      if (r.product.categoryId !== undefined) m.set(r.product.categoryId, (m.get(r.product.categoryId) ?? 0) + 1)
    }
    return m
  }, [rows])

  // Filter untuk Produk Biasa
  const filteredRegular = useMemo(() => {
    const q = query.trim().toLowerCase()
    return regularRows.filter((r) => {
      if (filter === 'inactive' ? r.product.active : !r.product.active) return false
      if (filter === 'low' && !isLowStock(r.product)) return false
      if (categoryId && String(r.product.categoryId ?? '') !== categoryId) return false
      if (!q) return true
      return r.product.name.toLowerCase().includes(q) || r.barcodes.some((b) => b.includes(q))
    })
  }, [regularRows, query, categoryId, filter])

  // Filter untuk Semua Produk
  const filteredAll = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter((r) => {
      if (filter === 'inactive' ? r.product.active : !r.product.active) return false
      if (filter === 'low' && !isLowStock(r.product)) return false
      if (categoryId && String(r.product.categoryId ?? '') !== categoryId) return false
      if (!q) return true
      return (
        r.product.name.toLowerCase().includes(q) ||
        (r.product.variantName && r.product.variantName.toLowerCase().includes(q)) ||
        (r.group && r.group.name.toLowerCase().includes(q)) ||
        r.barcodes.some((b) => b.includes(q))
      )
    })
  }, [rows, query, categoryId, filter])

  // Data & Filter untuk Grup Varian
  const groupCardsData = useMemo(() => {
    const q = query.trim().toLowerCase()
    return groups
      .map((g) => {
        const variants = (rows ?? []).filter((r) => r.product.groupId === g.id)
        const totalStock = variants.reduce((acc, v) => acc + v.product.stock, 0)
        const baseUnit = variants[0]?.product.baseUnit ?? 'pcs'
        const prices = variants.map((v) => v.base.priceRetail)
        const minPrice = prices.length > 0 ? Math.min(...prices) : 0
        const maxPrice = prices.length > 0 ? Math.max(...prices) : 0
        const lowVariants = variants.filter((v) => isLowStock(v.product))
        const category = g.categoryId ? categories.find((c) => c.id === g.categoryId) : undefined

        return {
          group: g,
          variants,
          category,
          totalStock,
          baseUnit,
          minPrice,
          maxPrice,
          lowVariantsCount: lowVariants.length,
        }
      })
      .filter((item) => {
        // Filter status stok
        if (filter === 'low' && item.lowVariantsCount === 0) return false
        if (filter === 'inactive' ? item.group.active && item.variants.every((v) => v.product.active) : false) {
          return false
        }
        // Filter kategori
        if (categoryId) {
          const matchCat =
            String(item.group.categoryId ?? '') === categoryId ||
            item.variants.some((v) => String(v.product.categoryId ?? '') === categoryId)
          if (!matchCat) return false
        }
        // Filter teks pencarian
        if (!q) return true
        const matchGroupName = item.group.name.toLowerCase().includes(q)
        const matchVariant = item.variants.some(
          (v) =>
            v.product.name.toLowerCase().includes(q) ||
            (v.product.variantName && v.product.variantName.toLowerCase().includes(q)) ||
            v.barcodes.some((b) => b.includes(q)),
        )
        return matchGroupName || matchVariant
      })
  }, [groups, rows, categories, query, categoryId, filter])

  // Toggle expand / collapse grup
  const toggleGroupExpand = (groupId: number) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev)
      if (next.has(groupId)) next.delete(groupId)
      else next.add(groupId)
      return next
    })
  }

  const isGroupExpanded = (groupId: number) => {
    // Jika sedang melakukan pencarian, otomatis expand agar hasil terlihat
    if (query.trim() !== '') return true
    return expandedGroupIds.has(groupId)
  }

  const openNew = () => {
    setEditId(undefined)
    setFormOpen(true)
  }

  const openEdit = (id: number) => {
    setEditId(id)
    setFormOpen(true)
  }

  const loadDemo = async () => {
    const ok = await seedDemoData(db)
    toast.show(
      ok ? 'Data contoh ditambahkan' : 'Data contoh hanya bisa diisi saat produk masih kosong',
      ok ? 'success' : 'warning',
    )
  }

  const visibleRegular = filteredRegular.slice(0, limit)
  const visibleAll = filteredAll.slice(0, limit)

  return (
    <div className="page">
      <PageHeader
        title="Kelola Produk"
        subtitle="Daftar produk biasa & produk grup varian rasa, harga bertingkat, satuan, dan barcode"
        actions={
          <>
            <button type="button" className="btn" onClick={() => setCatOpen(true)} id="btn-kategori">
              <Icon name="tag" size={16} /> Kategori
            </button>
            <button type="button" className="btn" onClick={() => setImportOpen(true)} id="btn-impor">
              <Icon name="upload" size={16} /> Impor CSV
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setExportOpen(true)}
              id="btn-ekspor-produk"
              title="Ekspor daftar produk ke format Excel (.xlsx) atau CSV (.csv)"
            >
              <Icon name="download" size={16} /> Ekspor (.csv / .xlsx)
            </button>
            <button
              type="button"
              className={`btn ${activeTab === 'variants' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setGroupFormOpen(true)}
              id="btn-tambah-grup-varian"
              title="Tambah produk dengan banyak varian rasa (mis. NutriSari, Pop Ice)"
            >
              <Icon name="box" size={16} /> + Grup Varian
            </button>
            <button
              type="button"
              className={`btn ${activeTab === 'regular' || activeTab === 'all' ? 'btn-primary' : 'btn-outline'}`}
              onClick={openNew}
              id="btn-tambah-produk"
            >
              <Icon name="plus" size={16} /> + Produk Biasa
            </button>
          </>
        }
      />

      {/* 4 Kartu Statistik */}
      <div className="grid grid-4">
        <button
          type="button"
          className={`card stat stat-interactive ${activeTab === 'regular' ? 'is-selected' : ''}`}
          onClick={() => setActiveTab('regular')}
          title="Klik untuk melihat Produk Biasa"
        >
          <span className="stat-label">Produk Biasa</span>
          <span className="stat-value num" style={{ color: 'var(--primary-ink)' }}>
            {stats.regularCount}
          </span>
          <span className="stat-hint">Barang satuan tanpa grup varian</span>
        </button>

        <button
          type="button"
          className={`card stat stat-interactive ${activeTab === 'variants' ? 'is-selected' : ''}`}
          onClick={() => setActiveTab('variants')}
          title="Klik untuk melihat Produk Grup Varian"
        >
          <span className="stat-label">Produk Grup Varian</span>
          <span className="stat-value num" style={{ color: 'var(--primary)' }}>
            {groups.length} Grup
          </span>
          <span className="stat-hint">{stats.variantCount} total varian rasa</span>
        </button>

        <button
          type="button"
          className={`card stat stat-interactive ${filter === 'low' ? 'is-selected' : ''}`}
          onClick={() => {
            const next = filter === 'low' ? 'all' : 'low'
            setFilter(next)
            if (next === 'low') setActiveTab('all')
          }}
          title="Klik untuk filter stok menipis"
        >
          <span className="stat-label">Stok Menipis</span>
          <span className="stat-value num" style={{ color: stats.low > 0 ? 'var(--warning)' : undefined }}>
            {stats.low}
          </span>
          <span className="stat-hint">Perlu restock segera</span>
        </button>

        <div className="card stat">
          <span className="stat-label">Nilai Stok (Modal)</span>
          <span className="stat-value num">{formatRupiah(stats.value.cost)}</span>
          <span className="stat-hint">Potensi jual {formatRupiah(stats.value.retail)}</span>
        </div>
      </div>

      <div className="card card-flush">
        {/* TAB SWITCHER: 2 Tipe Produk Utama + Semua Produk */}
        <div className="product-tabs-bar">
          <div className="segmented">
            <button
              type="button"
              className={activeTab === 'regular' ? 'active' : ''}
              onClick={() => {
                setActiveTab('regular')
                setLimit(PAGE_SIZE)
              }}
              id="tab-produk-biasa"
            >
              <Icon name="box" size={16} /> Produk Biasa ({regularRows.length})
            </button>
            <button
              type="button"
              className={activeTab === 'variants' ? 'active' : ''}
              onClick={() => {
                setActiveTab('variants')
                setLimit(PAGE_SIZE)
              }}
              id="tab-grup-varian"
            >
              <Icon name="tag" size={16} /> Produk Grup Varian ({groups.length} Grup · {variantRows.length} Varian)
            </button>
            <button
              type="button"
              className={activeTab === 'all' ? 'active' : ''}
              onClick={() => {
                setActiveTab('all')
                setLimit(PAGE_SIZE)
              }}
              id="tab-semua-produk"
            >
              <Icon name="receipt" size={16} /> Semua Produk ({rows?.length ?? 0})
            </button>
          </div>
        </div>

        {/* Toolbar Pencarian & Filter */}
        <div className="toolbar">
          <div className="search">
            <Icon name="search" size={18} />
            <input
              id="cari-produk"
              className="input"
              placeholder={
                activeTab === 'variants'
                  ? 'Cari nama grup, rasa varian, atau barcode…'
                  : 'Cari nama produk atau barcode…'
              }
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setLimit(PAGE_SIZE)
              }}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                aria-label="Bersihkan pencarian"
                onClick={() => {
                  setQuery('')
                  setLimit(PAGE_SIZE)
                }}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
          <select
            className="select"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Filter kategori"
          >
            <option value="">Semua kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={filter}
            onChange={(e) => setFilter(e.target.value as StockFilter)}
            aria-label="Filter stok"
          >
            <option value="all">Produk aktif</option>
            <option value="low">Stok menipis</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </div>

        {/* ======================================================== */}
        {/* TAMPILAN TAB 1: PRODUK BIASA                             */}
        {/* ======================================================== */}
        {activeTab === 'regular' && (
          <>
            {rows === undefined ? (
              <div className="empty">
                <p>Memuat…</p>
              </div>
            ) : filteredRegular.length === 0 ? (
              <EmptyState
                icon="box"
                title="Tidak ada produk biasa"
                text={
                  query || categoryId || filter !== 'all'
                    ? 'Tidak ada produk biasa yang sesuai dengan filter pencarian.'
                    : 'Belum ada produk biasa. Tambahkan produk tunggal seperti beras, minyak, rokok, dll.'
                }
                action={
                  <div className="row">
                    <button className="btn btn-primary" onClick={openNew}>
                      <Icon name="plus" size={16} /> Tambah Produk Biasa
                    </button>
                    {rows.length === 0 && (
                      <button className="btn" onClick={loadDemo} id="btn-data-contoh">
                        Isi data contoh
                      </button>
                    )}
                  </div>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Produk Biasa</th>
                      <th>Satuan</th>
                      <th>Harga ({TIER_LABELS.retail} / Semi / Grosir)</th>
                      <th className="right">Modal</th>
                      <th className="right">Stok</th>
                      <th className="right" style={{ width: '190px' }}>
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRegular.map((r) => {
                      const low = isLowStock(r.product)
                      return (
                        <tr key={r.product.id} className={r.product.active ? '' : 'dim'}>
                          <td>
                            <div className="cell-main">
                              {r.product.name}
                              {r.product.allowDecimal && (
                                <span className="badge" style={{ marginLeft: 6, fontSize: '10px' }} title="Barang curah / timbangan (bisa pecahan)">
                                  Curah
                                </span>
                              )}
                            </div>
                            <div className="cell-sub">
                              {r.category?.name ?? 'Tanpa kategori'}
                              {r.barcodes.length > 0 && (
                                <>
                                  {' '}
                                  · {r.barcodes[0]}
                                  {r.barcodes.length > 1 && ` +${r.barcodes.length - 1}`}
                                </>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                              {r.units.map((u) => (
                                <span key={u.id} className={`badge ${u.isBase ? 'badge-primary' : ''}`}>
                                  {u.name}
                                  {!u.isBase && ` ×${formatQty(u.conversion)}`}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <div className="price-stack">
                              <span>
                                <span className="tier">Sat</span>
                                {formatRupiah(r.base.priceRetail)}
                              </span>
                              <span className="muted">
                                <span className="tier">Semi</span>
                                {r.base.priceSemi ? formatRupiah(r.base.priceSemi) : '–'}
                              </span>
                              <span className="muted">
                                <span className="tier">Gros</span>
                                {r.base.priceWholesale ? formatRupiah(r.base.priceWholesale) : '–'}
                              </span>
                            </div>
                          </td>
                          <td className="right num">{formatRupiah(r.product.costPrice)}</td>
                          <td className="right">
                            <span
                              className={`badge ${r.product.stock < 0 ? 'badge-danger' : low ? 'badge-warning' : 'badge-success'} num`}
                            >
                              {formatQty(r.product.stock)} {r.product.baseUnit}
                            </span>
                          </td>
                          <td className="right">
                            <div className="cell-actions">
                              <button
                                className="btn btn-ghost btn-sm"
                                title="Jadikan produk ini bagian dari grup varian rasa"
                                onClick={() => setAssignRow(r)}
                                style={{ color: 'var(--primary)', fontSize: '11px' }}
                              >
                                + Grup
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                aria-label={`Cetak label ${r.product.name}`}
                                onClick={() => setLabelRow(r)}
                              >
                                <Icon name="barcode" size={17} />
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                aria-label={`Ubah ${r.product.name}`}
                                onClick={() => openEdit(r.product.id!)}
                              >
                                <Icon name="edit" size={17} />
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                aria-label={
                                  r.product.active ? `Nonaktifkan ${r.product.name}` : `Aktifkan ${r.product.name}`
                                }
                                onClick={() => setProductActive(db, r.product.id!, !r.product.active)}
                              >
                                {r.product.active ? 'Nonaktifkan' : 'Aktifkan'}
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

            {filteredRegular.length > limit && (
              <div
                className="toolbar"
                style={{ justifyContent: 'center', borderTop: '1px solid var(--border)', borderBottom: 0 }}
              >
                <button className="btn" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                  Tampilkan lebih banyak ({filteredRegular.length - limit} lagi)
                </button>
              </div>
            )}
          </>
        )}

        {/* ======================================================== */}
        {/* TAMPILAN TAB 2: PRODUK GRUP VARIAN                      */}
        {/* ======================================================== */}
        {activeTab === 'variants' && (
          <div>
            {groupCardsData.length === 0 ? (
              <EmptyState
                icon="box"
                title="Belum ada produk grup varian"
                text={
                  query || categoryId || filter !== 'all'
                    ? 'Tidak ada produk grup varian yang sesuai dengan filter.'
                    : 'Grup varian memudahkan mengelola produk bermerek sama dengan banyak varian rasa/tipe (seperti NutriSari, Pop Ice, Marimas, Indomie).'
                }
                action={
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setGroupFormOpen(true)}
                  >
                    <Icon name="box" size={16} /> + Buat Grup Varian Baru
                  </button>
                }
              />
            ) : (
              <div className="product-group-list">
                {groupCardsData.map((item) => {
                  const expanded = isGroupExpanded(item.group.id!)
                  return (
                    <div key={item.group.id} className="product-group-card">
                      {/* Header Grup */}
                      <div className="product-group-header">
                        <div className="product-group-title-wrap">
                          <div className="product-group-icon">
                            <Icon name="box" size={18} />
                          </div>
                          <div>
                            <div className="row" style={{ alignItems: 'center', gap: 8 }}>
                              <span className="product-group-name">{item.group.name}</span>
                              {item.category && (
                                <span className="badge" style={{ fontSize: '11px' }}>
                                  {item.category.name}
                                </span>
                              )}
                              <span className="badge badge-primary" style={{ fontSize: '11px' }}>
                                {item.variants.length} Varian Rasa
                              </span>
                              {item.lowVariantsCount > 0 && (
                                <span className="badge badge-warning" style={{ fontSize: '11px' }}>
                                  {item.lowVariantsCount} stok menipis
                                </span>
                              )}
                            </div>
                            <div className="cell-sub" style={{ marginTop: 2 }}>
                              Total Stok:{' '}
                              <strong>
                                {formatQty(item.totalStock)} {item.baseUnit}
                              </strong>{' '}
                              · Rentang Harga: <strong>{formatRupiah(item.minPrice)}</strong>
                              {item.minPrice !== item.maxPrice && (
                                <>
                                  {' '}
                                  – <strong>{formatRupiah(item.maxPrice)}</strong>
                                </>
                              )}
                              {item.group.note && ` · ${item.group.note}`}
                            </div>
                          </div>
                        </div>

                        <div className="product-group-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => setAddVariantGroup(item.group)}
                            title={`Tambah varian rasa baru ke grup "${item.group.name}"`}
                          >
                            <Icon name="plus" size={14} /> Tambah Varian
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => setEditGroup(item.group)}
                            title="Ubah informasi grup"
                          >
                            <Icon name="edit" size={14} /> Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            style={{ color: 'var(--danger)' }}
                            onClick={async () => {
                              if (
                                confirm(
                                  `Hapus grup "${item.group.name}"? Varian rasa di dalamnya akan tetap disimpan sebagai produk biasa.`,
                                )
                              ) {
                                await deleteProductGroup(db, item.group.id!, false)
                                toast.show(`Grup "${item.group.name}" berhasil dihapus`)
                              }
                            }}
                            title="Hapus grup (produk di dalamnya dilepas)"
                          >
                            <Icon name="trash" size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => toggleGroupExpand(item.group.id!)}
                            title={expanded ? 'Sembunyikan daftar varian' : 'Lihat daftar varian'}
                          >
                            <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={14} />
                            {expanded ? 'Sembunyikan' : `Lihat Varian (${item.variants.length})`}
                          </button>
                        </div>
                      </div>

                      {/* Tabel Varian di dalam Grup (Expanded) */}
                      {expanded && (
                        <div className="product-group-table-wrap">
                          <table className="table" style={{ margin: 0 }}>
                            <thead>
                              <tr style={{ background: 'var(--surface-2)' }}>
                                <th style={{ width: '40px' }}>#</th>
                                <th>Varian / Rasa</th>
                                <th>Barcode</th>
                                <th>Satuan Jual</th>
                                <th>Harga Jual</th>
                                <th className="right">Modal (HPP)</th>
                                <th className="right">Stok Varian</th>
                                <th className="right" style={{ width: '180px' }}>
                                  Aksi Varian
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.variants.length === 0 ? (
                                <tr>
                                  <td colSpan={8} className="text-center muted" style={{ padding: '16px' }}>
                                    Belum ada varian rasa dalam grup ini. Klik "+ Tambah Varian" untuk menambahkan.
                                  </td>
                                </tr>
                              ) : (
                                item.variants.map((v, idx) => {
                                  const low = isLowStock(v.product)
                                  return (
                                    <tr key={v.product.id} className={v.product.active ? '' : 'dim'}>
                                      <td className="muted cell-sub text-center">{idx + 1}</td>
                                      <td>
                                        <div className="cell-main">
                                          {v.product.variantName || v.product.name}
                                          {v.product.allowDecimal && (
                                            <span className="badge" style={{ marginLeft: 6, fontSize: '10px' }} title="Barang curah / timbangan (bisa pecahan)">
                                              Curah
                                            </span>
                                          )}
                                        </div>
                                        <div className="cell-sub">{v.product.name}</div>
                                      </td>
                                      <td>
                                        <span className="num cell-sub" style={{ fontSize: '12px' }}>
                                          {v.barcodes[0] ?? '–'}
                                          {v.barcodes.length > 1 && ` (+${v.barcodes.length - 1})`}
                                        </span>
                                      </td>
                                      <td>
                                        <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                                          {v.units.map((u) => (
                                            <span key={u.id} className={`badge ${u.isBase ? 'badge-primary' : ''}`}>
                                              {u.name}
                                              {!u.isBase && ` ×${formatQty(u.conversion)}`}
                                            </span>
                                          ))}
                                        </div>
                                      </td>
                                      <td>
                                        <div className="price-stack">
                                          <span>
                                            <span className="tier">Sat</span>
                                            {formatRupiah(v.base.priceRetail)}
                                          </span>
                                          {v.base.priceSemi ? (
                                            <span className="muted">
                                              <span className="tier">Semi</span>
                                              {formatRupiah(v.base.priceSemi)}
                                            </span>
                                          ) : null}
                                        </div>
                                      </td>
                                      <td className="right num">{formatRupiah(v.product.costPrice)}</td>
                                      <td className="right">
                                        <span
                                          className={`badge ${v.product.stock < 0 ? 'badge-danger' : low ? 'badge-warning' : 'badge-success'} num`}
                                        >
                                          {formatQty(v.product.stock)} {v.product.baseUnit}
                                        </span>
                                      </td>
                                      <td className="right">
                                        <div className="cell-actions">
                                          <button
                                            className="btn btn-ghost btn-sm"
                                            title="Lepaskan dari grup varian (jadikan produk biasa)"
                                            onClick={async () => {
                                              if (
                                                confirm(
                                                  `Lepaskan "${v.product.name}" dari grup "${item.group.name}"? Produk akan menjadi produk biasa.`,
                                                )
                                              ) {
                                                await removeProductFromGroup(db, v.product.id!)
                                                toast.show('Produk berhasil dilepas dari grup')
                                              }
                                            }}
                                            style={{ color: 'var(--text-faint)', fontSize: '11px' }}
                                          >
                                            Lepas
                                          </button>
                                          <button
                                            className="btn btn-ghost btn-sm"
                                            aria-label={`Cetak label ${v.product.name}`}
                                            onClick={() => setLabelRow(v)}
                                          >
                                            <Icon name="barcode" size={17} />
                                          </button>
                                          <button
                                            className="btn btn-ghost btn-sm"
                                            aria-label={`Ubah ${v.product.name}`}
                                            onClick={() => openEdit(v.product.id!) }
                                          >
                                            <Icon name="edit" size={17} />
                                          </button>
                                          <button
                                            className="btn btn-ghost btn-sm"
                                            aria-label={
                                              v.product.active
                                                ? `Nonaktifkan ${v.product.name}`
                                                : `Aktifkan ${v.product.name}`
                                            }
                                            onClick={() => setProductActive(db, v.product.id!, !v.product.active)}
                                          >
                                            {v.product.active ? 'Nonaktif' : 'Aktif'}
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  )
                                })
                              )}
                            </tbody>
                          </table>
                          <div className="product-group-footer">
                            <span className="cell-sub">
                              Total {item.variants.length} rasa/varian dalam grup {item.group.name}
                            </span>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => setAddVariantGroup(item.group)}
                              style={{ color: 'var(--primary-ink)', fontWeight: 600 }}
                            >
                              <Icon name="plus" size={14} /> Tambah Rasa Lain
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAMPILAN TAB 3: SEMUA PRODUK GABUNGAN                    */}
        {/* ======================================================== */}
        {activeTab === 'all' && (
          <>
            {rows === undefined ? (
              <div className="empty">
                <p>Memuat…</p>
              </div>
            ) : filteredAll.length === 0 ? (
              <EmptyState icon="search" title="Tidak ada produk yang cocok" text="Coba kata kunci atau filter lain." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Produk</th>
                      <th>Tipe</th>
                      <th>Satuan</th>
                      <th>Harga ({TIER_LABELS.retail} / Semi / Grosir)</th>
                      <th className="right">Modal</th>
                      <th className="right">Stok</th>
                      <th className="right" style={{ width: '190px' }}>
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAll.map((r) => {
                      const low = isLowStock(r.product)
                      return (
                        <tr key={r.product.id} className={r.product.active ? '' : 'dim'}>
                          <td>
                            <div className="cell-main">
                              {r.product.name}
                              {r.product.allowDecimal && (
                                <span className="badge" style={{ marginLeft: 6, fontSize: '10px' }} title="Barang curah / timbangan (bisa pecahan)">
                                  Curah
                                </span>
                              )}
                            </div>
                            <div className="cell-sub">
                              {r.category?.name ?? 'Tanpa kategori'}
                              {r.product.variantName && <> · Varian: <strong>{r.product.variantName}</strong></>}
                              {r.barcodes.length > 0 && (
                                <>
                                  {' '}
                                  · {r.barcodes[0]}
                                  {r.barcodes.length > 1 && ` +${r.barcodes.length - 1}`}
                                </>
                              )}
                            </div>
                          </td>
                          <td>
                            {r.group ? (
                              <span className="badge badge-primary">
                                Grup: {r.group.name}
                              </span>
                            ) : (
                              <span className="badge">
                                Produk Biasa
                              </span>
                            )}
                          </td>
                          <td>
                            <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                              {r.units.map((u) => (
                                <span key={u.id} className={`badge ${u.isBase ? 'badge-primary' : ''}`}>
                                  {u.name}
                                  {!u.isBase && ` ×${formatQty(u.conversion)}`}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <div className="price-stack">
                              <span>
                                <span className="tier">Sat</span>
                                {formatRupiah(r.base.priceRetail)}
                              </span>
                              <span className="muted">
                                <span className="tier">Semi</span>
                                {r.base.priceSemi ? formatRupiah(r.base.priceSemi) : '–'}
                              </span>
                              <span className="muted">
                                <span className="tier">Gros</span>
                                {r.base.priceWholesale ? formatRupiah(r.base.priceWholesale) : '–'}
                              </span>
                            </div>
                          </td>
                          <td className="right num">{formatRupiah(r.product.costPrice)}</td>
                          <td className="right">
                            <span
                              className={`badge ${r.product.stock < 0 ? 'badge-danger' : low ? 'badge-warning' : 'badge-success'} num`}
                            >
                              {formatQty(r.product.stock)} {r.product.baseUnit}
                            </span>
                          </td>
                          <td className="right">
                            <div className="cell-actions">
                              {!r.product.groupId ? (
                                <button
                                  className="btn btn-ghost btn-sm"
                                  title="Masukkan produk ini ke dalam grup varian"
                                  onClick={() => setAssignRow(r)}
                                  style={{ color: 'var(--primary)', fontSize: '11px' }}
                                >
                                  + Grup
                                </button>
                              ) : (
                                <button
                                  className="btn btn-ghost btn-sm"
                                  title="Lepaskan dari grup varian"
                                  onClick={async () => {
                                    if (confirm(`Lepaskan "${r.product.name}" dari grup "${r.group?.name}"?`)) {
                                      await removeProductFromGroup(db, r.product.id!)
                                      toast.show('Produk berhasil dilepas dari grup')
                                    }
                                  }}
                                  style={{ color: 'var(--text-faint)', fontSize: '11px' }}
                                >
                                  Lepas
                                </button>
                              )}
                              <button
                                className="btn btn-ghost btn-sm"
                                aria-label={`Cetak label ${r.product.name}`}
                                onClick={() => setLabelRow(r)}
                              >
                                <Icon name="barcode" size={17} />
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                aria-label={`Ubah ${r.product.name}`}
                                onClick={() => openEdit(r.product.id!)}
                              >
                                <Icon name="edit" size={17} />
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                aria-label={
                                  r.product.active ? `Nonaktifkan ${r.product.name}` : `Aktifkan ${r.product.name}`
                                }
                                onClick={() => setProductActive(db, r.product.id!, !r.product.active)}
                              >
                                {r.product.active ? 'Nonaktifkan' : 'Aktifkan'}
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

            {filteredAll.length > limit && (
              <div
                className="toolbar"
                style={{ justifyContent: 'center', borderTop: '1px solid var(--border)', borderBottom: 0 }}
              >
                <button className="btn" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                  Tampilkan lebih banyak ({filteredAll.length - limit} lagi)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* MODALS */}
      <ProductFormModal
        open={formOpen}
        productId={editId}
        categories={categories}
        onClose={() => setFormOpen(false)}
      />

      <ProductGroupFormModal
        open={groupFormOpen}
        categories={categories}
        onClose={() => setGroupFormOpen(false)}
      />

      <AddVariantModal
        open={Boolean(addVariantGroup)}
        group={addVariantGroup}
        existingVariants={variantRows.filter((r) => r.product.groupId === addVariantGroup?.id)}
        onClose={() => setAddVariantGroup(undefined)}
      />

      <EditProductGroupModal
        open={Boolean(editGroup)}
        group={editGroup}
        categories={categories}
        onClose={() => setEditGroup(undefined)}
      />

      <AssignToGroupModal
        open={Boolean(assignRow)}
        row={assignRow}
        groups={groups}
        onClose={() => setAssignRow(undefined)}
      />

      <LabelModal row={labelRow} onClose={() => setLabelRow(undefined)} />
      <CategoryModal open={catOpen} categories={categories} counts={counts} onClose={() => setCatOpen(false)} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} initialDataset="products" />
    </div>
  )
}
