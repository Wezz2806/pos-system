import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { ensureSimulationData } from '../db/seed'
import { Icon, type IconName } from '../components/Icon'
import { isLowStock } from '../features/products/useProductData'
import { DEFAULT_STORE_SETTINGS, getStoreSettings } from '../services/backup'

interface NavItem {
  to: string
  label: string
  icon: IconName
  badge?: number
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/kasir': 'Kasir Penjualan',
  '/produk': 'Kelola Produk',
  '/stok': 'Stok & Pembelian',
  '/pelanggan': 'Pelanggan & Bon',
  '/supplier': 'Supplier & Hutang',
  '/keuangan': 'Keuangan & Kas',
  '/laporan': 'Laporan & Analisis',
  '/pengaturan': 'Pengaturan Toko',
}

function NavGroup({
  label,
  items,
  onNavigate,
}: {
  label?: string
  items: NavItem[]
  onNavigate?: () => void
}) {
  return (
    <div className="nav-section">
      {label && <div className="nav-label">{label}</div>}
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          onClick={onNavigate}
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <Icon name={item.icon} className="nav-icon" />
          <span className="nav-text">{item.label}</span>
          {item.badge !== undefined && item.badge > 0 && (
            <span className="nav-badge num" title={`${item.badge} transaksi ditahan`}>
              {item.badge}
            </span>
          )}
        </NavLink>
      ))}
    </div>
  )
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function Layout() {
  const online = useOnline()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawerRef = useRef<HTMLDialogElement>(null)

  const storeSettings = useLiveQuery(() => getStoreSettings(db)) ?? DEFAULT_STORE_SETTINGS
  const activeCashSession = useLiveQuery(() =>
    db.cashSessions.where('status').equals('open').first(),
  )
  const heldCount = useLiveQuery(() => db.heldCarts.count()) ?? 0
  const lowStockCount =
    useLiveQuery(async () => {
      const prods = await db.products.filter((p) => Boolean(p.active)).toArray()
      return prods.filter((p) => isLowStock(p)).length
    }) ?? 0

  const storeName = storeSettings.storeName?.trim() || 'Kasir Toko'
  const currentSectionTitle = ROUTE_TITLES[location.pathname] ?? 'Halaman'

  useEffect(() => {
    void ensureSimulationData(db)
  }, [])

  useEffect(() => {
    document.title = `${currentSectionTitle} | ${storeName}`
  }, [currentSectionTitle, storeName])

  useEffect(() => {
    const dialog = drawerRef.current
    if (!dialog) return
    if (drawerOpen) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [drawerOpen])

  useEffect(() => {
    const dialog = drawerRef.current
    if (!dialog || !drawerOpen) return
    const handleClose = () => setDrawerOpen(false)
    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [drawerOpen])

  const mainNav: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: 'dashboard' },
    { to: '/kasir', label: 'Kasir', icon: 'cart', badge: heldCount },
    { to: '/produk', label: 'Produk', icon: 'box' },
    { to: '/stok', label: 'Stok', icon: 'stock', badge: lowStockCount },
  ]

  const partnerNav: NavItem[] = [
    { to: '/pelanggan', label: 'Pelanggan & Bon', icon: 'users' },
    { to: '/supplier', label: 'Supplier & Hutang', icon: 'truck' },
  ]

  const financeNav: NavItem[] = [
    { to: '/keuangan', label: 'Keuangan', icon: 'wallet' },
    { to: '/laporan', label: 'Laporan', icon: 'chart' },
    { to: '/pengaturan', label: 'Pengaturan', icon: 'settings' },
  ]

  const sidebarContent = (onNavigate?: () => void) => (
    <>
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          {storeName.slice(0, 1).toUpperCase()}
        </div>
        <div className="brand-meta">
          <div className="brand-name" title={storeName}>
            {storeName}
          </div>
          <div className="brand-sub">POS Kelontong UMKM</div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Menu Utama">
        <NavGroup items={mainNav} onNavigate={onNavigate} />
        <NavGroup label="Relasi" items={partnerNav} onNavigate={onNavigate} />
        <NavGroup label="Bisnis" items={financeNav} onNavigate={onNavigate} />
      </nav>

      <div className="sidebar-foot">
        <span className={`status-dot${online ? '' : ' offline'}`} aria-hidden="true" />
        <span>{online ? 'Penyimpanan Lokal Aktif' : 'Mode Offline (Data Aman)'}</span>
      </div>
    </>
  )

  return (
    <div className="app">
      <a href="#main-content" className="skip-link visually-hidden">
        Lewati ke konten utama
      </a>

      <aside className="sidebar">{sidebarContent()}</aside>

      {/* Mobile / Tablet Navigation Drawer */}
      <dialog
        ref={drawerRef}
        className="nav-drawer"
        aria-label="Menu Navigasi"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClick={(e) => {
          if (e.target === drawerRef.current) setDrawerOpen(false)
        }}
      >
        <div className="nav-drawer-panel">
          <div className="nav-drawer-close-row">
            <span className="nav-label" style={{ padding: 0 }}>
              Navigasi Aplikasi
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu navigasi"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
          {sidebarContent(() => setDrawerOpen(false))}
        </div>
      </dialog>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="topbar-breadcrumb">
              <strong className="topbar-store">{storeName}</strong>
              <span className="topbar-sep" aria-hidden="true">
                /
              </span>
              <span className="topbar-section">{currentSectionTitle}</span>
            </div>
          </div>

          <div className="topbar-right">
            <Link
              to="/keuangan"
              className={`cash-pill${activeCashSession ? ' open' : ''}`}
              title={
                activeCashSession
                  ? 'Sesi kasir sedang dibuka — klik untuk kelola kas'
                  : 'Sesi kasir belum dibuka — klik untuk buka kasir'
              }
            >
              <span className="cash-pill-dot" aria-hidden="true" />
              {activeCashSession ? 'Kasir Buka' : 'Kasir Tutup'}
            </Link>
            <span className="topbar-date">{dateFormatter.format(new Date())}</span>
          </div>
        </header>

        <main id="main-content" className="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
