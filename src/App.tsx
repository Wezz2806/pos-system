import { Route, Routes } from 'react-router-dom'
import { Layout } from './app/Layout'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { PosPage } from './features/pos/PosPage'
import { ProductsPage } from './features/products/ProductsPage'
import { CustomersPage } from './features/customers/CustomersPage'
import { StockPage } from './features/stock/StockPage'
import { SuppliersPage } from './features/suppliers/SuppliersPage'
import { FinancesPage } from './features/finances/FinancesPage'
import { ReportsPage } from './features/reports/ReportsPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { ComingSoonPage } from './features/shared/ComingSoonPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="kasir" element={<PosPage />} />
        <Route path="produk" element={<ProductsPage />} />
        <Route path="stok" element={<StockPage />} />
        <Route path="pelanggan" element={<CustomersPage />} />
        <Route path="supplier" element={<SuppliersPage />} />
        <Route path="keuangan" element={<FinancesPage />} />
        <Route path="laporan" element={<ReportsPage />} />
        <Route path="pengaturan" element={<SettingsPage />} />
        <Route
          path="*"
          element={<ComingSoonPage title="Tidak ditemukan" subtitle="Halaman tidak tersedia" icon="search" phase="-" />}
        />
      </Route>
    </Routes>
  )
}
