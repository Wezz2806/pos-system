import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Customer, HeldCart, PriceTier, Product, ProductUnit, Rupiah, Sale, SaleItem } from '../../db/types'
import { EmptyState, PageHeader } from '../../components/PageParts'
import { Icon } from '../../components/Icon'
import { InputRupiah } from '../../components/InputRupiah'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/toastContext'
import { formatQty, formatRupiah } from '../../domain/money'
import { isBelowCost, resolveListPrice, TIER_LABELS } from '../../domain/pricing'
import { roundQty } from '../../domain/costing'
import { computeSaleTotals } from '../../domain/sales'
import { findByBarcode } from '../../services/products'
import { saveHeldCart, saveSale, type CartItemDraft } from '../../services/sales'
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner'
import { useProductData, type ProductRow } from '../products/useProductData'
import { CustomerSelectModal } from './CustomerSelectModal'
import { CustomPriceModal } from './CustomPriceModal'
import { PayModal } from './PayModal'
import { ReceiptModal } from './ReceiptModal'
import { HeldCartsModal } from './HeldCartsModal'
import { RecentSalesModal } from './RecentSalesModal'
import { DemoCheatsheetModal } from './DemoCheatsheetModal'
import { VariantSelectModal } from './VariantSelectModal'
import { seedDemoData } from '../../db/seed'

export function PosPage() {
  const toast = useToast()
  const productData = useProductData()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const heldCount = useLiveQuery(() => db.heldCarts.count()) ?? 0

  // Keranjang & Transaksi State
  const [tier, setTier] = useState<PriceTier>('retail')
  const [customer, setCustomer] = useState<Customer>()
  const [cart, setCart] = useState<CartItemDraft[]>([])
  const [discount, setDiscount] = useState<Rupiah>(0)
  const [selectedCartIdx, setSelectedCartIdx] = useState<number>(-1)

  // Filter & Search Katalog
  const [searchQuery, setSearchQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(-1)
  const [selectedCatId, setSelectedCatId] = useState<string>('')

  // Modals State
  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [customPriceItem, setCustomPriceItem] = useState<{ index: number; item: CartItemDraft }>()
  const [payModalOpen, setPayModalOpen] = useState(false)
  const [heldCartsModalOpen, setHeldCartsModalOpen] = useState(false)
  const [holdPromptOpen, setHoldPromptOpen] = useState(false)
  const [holdLabel, setHoldLabel] = useState('')
  const [recentSalesModalOpen, setRecentSalesModalOpen] = useState(false)
  const [demoModalOpen, setDemoModalOpen] = useState(false)
  const [isSeeding, setIsSeeding] = useState(false)
  const [variantModalData, setVariantModalData] = useState<{
    groupName: string
    variants: ProductRow[]
  }>()

  // Receipt Modal State after successful sale
  const [lastSaleResult, setLastSaleResult] = useState<{
    sale: Sale
    items: SaleItem[]
    customer?: Customer
  }>()

  // Muat data contoh cepat langsung dari kasir
  const handleQuickSeedDemo = async () => {
    setIsSeeding(true)
    try {
      const count = await db.products.count()
      const force = count > 0
      const ok = await seedDemoData(db, force)
      if (ok) {
        toast.show('Data contoh kasir berhasil dimuat')
      }
    } catch {
      toast.show('Gagal memuat data contoh kasir', 'warning')
    } finally {
      setIsSeeding(false)
    }
  }

  // Reset keranjang
  const resetCart = useCallback(() => {
    setCart([])
    setDiscount(0)
    setCustomer(undefined)
    setSelectedCartIdx(-1)
  }, [])

  // Ganti tier harga: hitung ulang harga item yang BUKAN custom price
  const handleTierChange = useCallback((newTier: PriceTier) => {
    setTier(newTier)
    setCart((prev) =>
      prev.map((item) => {
        if (item.isCustomPrice) return item
        const row = productData?.rows.find((r) => r.product.id === item.productId)
        const unit = row?.units.find((u) => u.id === item.productUnitId)
        if (!unit) return item
        const newPrice = resolveListPrice(unit, newTier)
        return {
          ...item,
          listPrice: newPrice,
          price: newPrice,
        }
      }),
    )
  }, [productData])

  // Tambah produk ke keranjang
  const addToCart = useCallback(
    (product: Product, unit: ProductUnit) => {
      const listPrice = resolveListPrice(unit, tier)
      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (i) => i.productId === product.id && i.productUnitId === unit.id,
        )

        if (existingIdx >= 0) {
          const current = prev[existingIdx]
          const updated = [...prev]
          updated[existingIdx] = {
            ...current,
            qty: roundQty(current.qty + 1),
          }
          setSelectedCartIdx(existingIdx)
          return updated
        }

        const newItem: CartItemDraft = {
          productId: product.id!,
          productUnitId: unit.id!,
          productName: product.name,
          unitName: unit.name,
          conversion: unit.conversion,
          qty: 1,
          listPrice,
          price: listPrice,
          isCustomPrice: false,
          costPerBase: product.costPrice,
        }
        setSelectedCartIdx(prev.length)
        return [...prev, newItem]
      })
    },
    [tier],
  )

  // Tambah beberapa produk/varian sekaligus ke keranjang dari VariantSelectModal
  const addToCartBatch = useCallback(
    (items: { product: Product; unit: ProductUnit; qty: number }[]) => {
      setCart((prev) => {
        const currentCart = [...prev]
        for (const item of items) {
          const listPrice = resolveListPrice(item.unit, tier)
          const existingIdx = currentCart.findIndex(
            (i) => i.productId === item.product.id && i.productUnitId === item.unit.id,
          )
          if (existingIdx >= 0) {
            const existing = currentCart[existingIdx]
            currentCart[existingIdx] = {
              ...existing,
              qty: roundQty(existing.qty + item.qty),
            }
          } else {
            currentCart.push({
              productId: item.product.id!,
              productUnitId: item.unit.id!,
              productName: item.product.name,
              unitName: item.unit.name,
              conversion: item.unit.conversion,
              qty: item.qty,
              listPrice,
              price: listPrice,
              isCustomPrice: false,
              costPerBase: item.product.costPrice,
            })
          }
        }
        setSelectedCartIdx(currentCart.length - 1)
        return currentCart
      })
      toast.show(`${items.reduce((acc, i) => acc + i.qty, 0)} item varian ditambahkan`)
    },
    [tier, toast],
  )

  const removeFromCart = useCallback((index: number) => {
    setCart((prev) => {
      const next = prev.filter((_, idx) => idx !== index)
      setSelectedCartIdx(next.length === 0 ? -1 : Math.min(index, next.length - 1))
      return next
    })
  }, [])

  const updateQty = useCallback((index: number, newQty: number) => {
    if (newQty <= 0) {
      removeFromCart(index)
      return
    }
    setCart((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, qty: roundQty(newQty) } : item)),
    )
  }, [removeFromCart])

  const changeUnit = (index: number, newUnit: ProductUnit) => {
    setCart((prev) => {
      const item = prev[index]
      const newListPrice = resolveListPrice(newUnit, tier)
      const updated = [...prev]
      updated[index] = {
        ...item,
        productUnitId: newUnit.id!,
        unitName: newUnit.name,
        conversion: newUnit.conversion,
        listPrice: newListPrice,
        price: item.isCustomPrice ? item.price : newListPrice,
      }
      return updated
    })
  }

  const handleSaveCustomPrice = (newPrice: number, isCustom: boolean) => {
    if (!customPriceItem) return
    const idx = customPriceItem.index
    setCart((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              price: newPrice,
              isCustomPrice: isCustom,
            }
          : item,
      ),
    )
  }

  // Integrasi Barcode Scanner USB
  const handleBarcodeScanned = useCallback(
    async (code: string) => {
      // Karakter scanner bisa ikut masuk ke kolom cari; bersihkan agar katalog tidak terfilter
      setSearchQuery('')
      setActiveIdx(-1)
      try {
        const match = await findByBarcode(db, code)
        if (match) {
          addToCart(match.product, match.unit)
          toast.show(`Ditambahkan: ${match.product.name} (${match.unit.name})`)
        } else {
          toast.show(`Barcode "${code}" tidak ditemukan dalam daftar produk`, 'warning')
        }
      } catch {
        toast.show('Gagal memproses barcode', 'error')
      }
    },
    [addToCart, toast],
  )

  useBarcodeScanner({
    onScan: handleBarcodeScanned,
    disabled:
      payModalOpen ||
      customerModalOpen ||
      heldCartsModalOpen ||
      holdPromptOpen ||
      recentSalesModalOpen ||
      demoModalOpen ||
      Boolean(customPriceItem) ||
      Boolean(variantModalData),
  })

  // Auto-add ke keranjang jika barcode di-scan oleh scanner tanpa akhiran Enter (atau di-paste ke kolom cari)
  useEffect(() => {
    const q = searchQuery.trim().toUpperCase()
    if (q.length < 4 || q.includes(' ')) return
    const hasExactBarcode = productData?.rows.some((r) =>
      r.product.active && r.barcodes.some((b) => b.toUpperCase() === q),
    )
    if (!hasExactBarcode) return

    const timer = window.setTimeout(() => {
      void handleBarcodeScanned(q)
    }, 90)
    return () => window.clearTimeout(timer)
  }, [searchQuery, productData, handleBarcodeScanned])

  // Peta kuantitas per produk di keranjang untuk indikator di katalog
  const cartQtyByProduct = useMemo(() => {
    const map = new Map<number, number>()
    for (const item of cart) {
      map.set(item.productId, roundQty((map.get(item.productId) ?? 0) + item.qty))
    }
    return map
  }, [cart])

  // Hitung total belanja
  const totals = useMemo(() => {
    return computeSaleTotals({
      lines: cart.map((i) => ({
        qty: i.qty,
        conversion: i.conversion,
        price: i.price,
        costPerBase: i.costPerBase,
      })),
      discount,
      cashReceived: 0,
    })
  }, [cart, discount])

  const openHoldModal = useCallback(() => {
    if (cart.length === 0) return
    const defaultLabel = customer
      ? `Pesanan ${customer.name}`
      : `Antrean #${Date.now().toString().slice(-4)}`
    setHoldLabel(defaultLabel)
    setHoldPromptOpen(true)
  }, [cart, customer])

  const handleConfirmHoldCart = async () => {
    if (cart.length === 0) return
    const clean = holdLabel.trim() || `Antrean #${Date.now().toString().slice(-4)}`
    try {
      await saveHeldCart(db, clean, tier, cart, customer?.id)
      toast.show(`Transaksi "${clean}" ditahan sementara`)
      setHoldPromptOpen(false)
      resetCart()
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Gagal menahan transaksi', 'error')
    }
  }

  const handleRestoreHeldCart = async (held: HeldCart) => {
    if (cart.length > 0) {
      const ok = window.confirm('Keranjang saat ini tidak kosong. Ganti dengan transaksi yang ditahan?')
      if (!ok) return
    }
    setTier(held.priceTier)
    setCart(held.items as CartItemDraft[])
    if (held.customerId) {
      const c = await db.customers.get(held.customerId)
      setCustomer(c)
    } else {
      setCustomer(undefined)
    }
    toast.show(`Transaksi "${held.label}" dibuka kembali`)
  }

  const handleConfirmSale = async (payload: {
    cashReceived: Rupiah
    paymentMethod: 'cash' | 'qris' | 'transfer'
    note?: string
  }) => {
    try {
      const sale = await saveSale(db, {
        items: cart,
        priceTier: tier,
        discount,
        cashReceived: payload.cashReceived,
        paymentMethod: payload.paymentMethod,
        customerId: customer?.id,
        note: payload.note,
      })

      const items = await db.saleItems.where('saleId').equals(sale.id!).toArray()
      setLastSaleResult({
        sale,
        items,
        customer,
      })

      toast.show(`Transaksi berhasil! No Nota: ${sale.invoiceNo}`)
      setPayModalOpen(false)
      resetCart()
    } catch (err) {
      console.error('Error saat menyimpan transaksi:', err)
      const msg = err instanceof Error ? err.message : 'Gagal menyelesaikan transaksi.'
      toast.show(msg, 'error')
      throw err
    }
  }

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return (productData?.rows ?? []).filter((r) => {
      if (!r.product.active) return false
      if (selectedCatId && String(r.product.categoryId ?? '') !== selectedCatId) return false
      if (!q) return true
      return (
        r.product.name.toLowerCase().includes(q) ||
        (r.group?.name && r.group.name.toLowerCase().includes(q)) ||
        (r.product.variantName && r.product.variantName.toLowerCase().includes(q)) ||
        r.barcodes.some((b) => b.includes(q))
      )
    })
  }, [productData, searchQuery, selectedCatId])

  type CatalogItem =
    | { type: 'single'; row: ProductRow }
    | {
        type: 'group'
        groupName: string
        variants: ProductRow[]
        totalStock: number
        baseUnit: string
        minPrice: number
        maxPrice: number
      }

  const catalogItems = useMemo<CatalogItem[]>(() => {
    const singleItems: ProductRow[] = []
    const groupMap = new Map<number, ProductRow[]>()

    for (const r of filteredProducts) {
      if (r.product.groupId !== undefined && r.group) {
        const list = groupMap.get(r.product.groupId)
        if (list) list.push(r)
        else groupMap.set(r.product.groupId, [r])
      } else {
        singleItems.push(r)
      }
    }

    const items: CatalogItem[] = []

    for (const [groupId, variants] of groupMap.entries()) {
      const group = productData?.groups.find((g) => g.id === groupId) ?? variants[0].group!
      const totalStock = variants.reduce((acc, v) => acc + v.product.stock, 0)
      const baseUnit = variants[0].product.baseUnit
      const prices = variants.map((v) => resolveListPrice(v.base, tier))
      const minPrice = Math.min(...prices)
      const maxPrice = Math.max(...prices)

      items.push({
        type: 'group',
        groupName: group.name,
        variants,
        totalStock,
        baseUnit,
        minPrice,
        maxPrice,
      })
    }

    for (const row of singleItems) {
      items.push({ type: 'single', row })
    }

    items.sort((a, b) => {
      const nameA = a.type === 'group' ? a.groupName : a.row.product.name
      const nameB = b.type === 'group' ? b.groupName : b.row.product.name
      return nameA.localeCompare(nameB, 'id')
    })

    return items
  }, [filteredProducts, productData?.groups, tier])

  const categories = productData?.categories ?? []

  const anyModalOpen =
    payModalOpen ||
    customerModalOpen ||
    heldCartsModalOpen ||
    holdPromptOpen ||
    recentSalesModalOpen ||
    demoModalOpen ||
    Boolean(customPriceItem) ||
    Boolean(variantModalData) ||
    Boolean(lastSaleResult)

  // Indeks baris keranjang yang sedang terpilih
  const activeCartIndex =
    selectedCartIdx >= 0 && selectedCartIdx < cart.length
      ? selectedCartIdx
      : cart.length > 0
        ? cart.length - 1
        : -1

  useEffect(() => {
    if (activeCartIndex < 0) return
    document
      .querySelector<HTMLElement>('.pos-cart-item.is-selected')
      ?.scrollIntoView({ block: 'nearest' })
  }, [activeCartIndex])

  // Fokus otomatis ke kolom cari saat halaman dibuka & setiap modal ditutup
  useEffect(() => {
    if (!anyModalOpen) searchInputRef.current?.focus()
  }, [anyModalOpen])

  // Global shortcut keyboard saat kasir beroperasi (hanya aktif ketika modal tidak terbuka)
  useEffect(() => {
    if (anyModalOpen) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return

      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el?.isContentEditable)
      const isSearchInput = el === searchInputRef.current

      // --- 1. Fungsi F-Keys Kasir (F1 - F12) ---
      if (e.key === 'F1') {
        e.preventDefault()
        setDemoModalOpen(true)
        return
      }

      if (e.key === 'F2') {
        e.preventDefault()
        searchInputRef.current?.focus()
        return
      }

      if (e.key === 'F3') {
        e.preventDefault()
        setCustomerModalOpen(true)
        return
      }

      if (e.key === 'F4') {
        e.preventDefault()
        const tiers: PriceTier[] = ['retail', 'semi', 'wholesale']
        const nextTier = tiers[(tiers.indexOf(tier) + 1) % tiers.length]
        handleTierChange(nextTier)
        toast.show(`Tingkat harga: ${TIER_LABELS[nextTier]}`)
        return
      }

      if (e.key === 'F5') {
        // Cegah reload browser F5!
        e.preventDefault()
        openHoldModal()
        return
      }

      if (e.key === 'F6') {
        e.preventDefault()
        setHeldCartsModalOpen(true)
        return
      }

      if (e.key === 'F7') {
        e.preventDefault()
        setRecentSalesModalOpen(true)
        return
      }

      if (e.key === 'F8') {
        e.preventDefault()
        const discInput = document.getElementById('pos-discount-input') as HTMLInputElement | null
        discInput?.focus()
        discInput?.select()
        return
      }

      if (e.key === 'F9' || e.key === 'F12') {
        e.preventDefault()
        if (cart.length > 0) {
          setPayModalOpen(true)
        } else {
          toast.show('Keranjang belanja masih kosong', 'warning')
        }
        return
      }

      if (e.key === 'F10') {
        e.preventDefault()
        if (activeCartIndex >= 0 && cart[activeCartIndex]) {
          setCustomPriceItem({ index: activeCartIndex, item: cart[activeCartIndex] })
        }
        return
      }

      // --- 2. Navigasi Baris Keranjang (Alt + ↑ / ↓ atau Ctrl + ↑ / ↓) ---
      if ((e.altKey || e.ctrlKey) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        if (cart.length > 0) {
          e.preventDefault()
          if (e.key === 'ArrowDown') {
            setSelectedCartIdx((prev) => (prev + 1) % cart.length)
          } else {
            setSelectedCartIdx((prev) => (prev <= 0 ? cart.length - 1 : prev - 1))
          }
        }
        return
      }

      // --- 3. Perubahan Qty / Hapus Item Keranjang ---
      // Tambah Qty: '+' atau '=' atau 'NumpadAdd'
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        if (!isInput || (isSearchInput && searchQuery === '')) {
          if (activeCartIndex >= 0 && cart[activeCartIndex]) {
            e.preventDefault()
            const item = cart[activeCartIndex]
            const row = productData?.rows.find((r) => r.product.id === item.productId)
            const step = row?.product.allowDecimal ? 0.5 : 1
            updateQty(activeCartIndex, item.qty + step)
          }
          return
        }
      }

      // Kurangi Qty: '-' atau '_' atau 'NumpadSubtract'
      if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        if (!isInput || (isSearchInput && searchQuery === '')) {
          if (activeCartIndex >= 0 && cart[activeCartIndex]) {
            e.preventDefault()
            const item = cart[activeCartIndex]
            const row = productData?.rows.find((r) => r.product.id === item.productId)
            const step = row?.product.allowDecimal ? 0.5 : 1
            updateQty(activeCartIndex, item.qty - step)
          }
          return
        }
      }

      // Hapus Item: 'Delete'
      if (e.key === 'Delete') {
        if (!isInput || (isSearchInput && searchQuery === '')) {
          if (e.ctrlKey || e.shiftKey) {
            e.preventDefault()
            if (cart.length > 0) {
              resetCart()
              toast.show('Keranjang dikosongkan')
            }
          } else if (activeCartIndex >= 0 && cart[activeCartIndex]) {
            e.preventDefault()
            removeFromCart(activeCartIndex)
            toast.show('Item dihapus dari keranjang')
          }
          return
        }
      }

      // Bintang '*' untuk input kuantitas angka langsung
      if ((e.key === '*' || e.code === 'NumpadMultiply') && (!isInput || (isSearchInput && searchQuery === ''))) {
        if (activeCartIndex >= 0 && cart[activeCartIndex]) {
          e.preventDefault()
          const item = cart[activeCartIndex]
          const val = window.prompt(`Ubah jumlah untuk "${item.productName}":`, String(item.qty))
          if (val !== null) {
            const parsed = parseFloat(val.replace(',', '.'))
            if (!isNaN(parsed) && parsed > 0) {
              updateQty(activeCartIndex, parsed)
            } else if (parsed === 0) {
              removeFromCart(activeCartIndex)
            }
          }
          searchInputRef.current?.focus()
          return
        }
      }

      // --- 4. Ketik langsung ke kolom pencarian dari mana saja ---
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key.length !== 1) return
      if (isInput) return
      // Spasi pada tombol tetap berfungsi sebagai klik
      if (e.key === ' ' && el && el !== document.body) return
      const input = searchInputRef.current
      if (!input) return
      input.focus()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    anyModalOpen,
    tier,
    cart,
    activeCartIndex,
    productData,
    searchQuery,
    handleTierChange,
    openHoldModal,
    updateQty,
    removeFromCart,
    resetCart,
    toast,
  ])

  const activeCard = activeIdx >= 0 && activeIdx < catalogItems.length ? activeIdx : -1

  useEffect(() => {
    if (activeCard < 0) return
    document
      .querySelector<HTMLElement>(`[data-catalog-idx="${activeCard}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [activeCard])

  const pickCatalogItem = (item: CatalogItem) => {
    if (item.type === 'group') {
      const allGroupVariants = productData?.rows.filter(
        (r) => r.product.groupId === item.variants[0]?.product.groupId,
      )
      setVariantModalData({
        groupName: item.groupName,
        variants:
          allGroupVariants && allGroupVariants.length > 0 ? allGroupVariants : item.variants,
      })
      setSearchQuery('')
      setActiveIdx(-1)
      return
    }

    // Jika produk bertipe single tapi punya groupId (produk varian)
    if (item.row.product.groupId !== undefined) {
      const allGroupVariants = productData?.rows.filter(
        (r) => r.product.groupId === item.row.product.groupId,
      )
      const groupName = item.row.group?.name || item.row.product.name
      setVariantModalData({
        groupName,
        variants: allGroupVariants && allGroupVariants.length > 0 ? allGroupVariants : [item.row],
      })
      setSearchQuery('')
      setActiveIdx(-1)
      return
    }

    // Produk tunggal murni tanpa varian
    addToCart(item.row.product, item.row.base)
    toast.show(`Ditambahkan: ${item.row.product.name} (${item.row.base.name})`)
    setSearchQuery('')
    setActiveIdx(-1)
    searchInputRef.current?.focus()
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const count = catalogItems.length
    if (e.key === 'ArrowDown' && count > 0) {
      e.preventDefault()
      setActiveIdx((activeCard + 1) % count)
    } else if (e.key === 'ArrowUp' && count > 0) {
      e.preventDefault()
      setActiveIdx(activeCard <= 0 ? count - 1 : activeCard - 1)
    } else if (e.key === 'Enter') {
      const q = searchQuery.trim()
      if (q && activeCard <= 0) {
        e.preventDefault()
        void (async () => {
          const match = await findByBarcode(db, q)
          if (match) {
            addToCart(match.product, match.unit)
            toast.show(`Ditambahkan: ${match.product.name} (${match.unit.name})`)
            setSearchQuery('')
            setActiveIdx(-1)
            return
          }
          const item = catalogItems[0]
          if (item) {
            pickCatalogItem(item)
          } else {
            toast.show(`Produk atau barcode "${q}" tidak ditemukan`, 'warning')
          }
        })()
        return
      }
      const item =
        activeCard >= 0
          ? catalogItems[activeCard]
          : q
            ? catalogItems[0]
            : undefined
      if (item) {
        e.preventDefault()
        pickCatalogItem(item)
      }
    } else if (e.key === 'Escape') {
      if (searchQuery) {
        e.preventDefault()
        setSearchQuery('')
        setActiveIdx(-1)
      }
    }
  }

  return (
    <div className="page" style={{ maxWidth: '100%' }}>
      <PageHeader
        title="Kasir Penjualan"
        subtitle="Pilih produk dari katalog atau scan barcode USB untuk transaksi cepat"
        actions={
          <div className="btn-group">
            <button
              type="button"
              className="btn btn-subtle"
              onClick={() => setDemoModalOpen(true)}
              id="btn-panduan-demo"
            >
              <Icon name="barcode" size={16} /> Panduan &amp; Barcode
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setRecentSalesModalOpen(true)}
              id="btn-riwayat-kasir"
            >
              <Icon name="receipt" size={16} /> Riwayat &amp; Void
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setHeldCartsModalOpen(true)}
              id="btn-hold-kasir"
            >
              <Icon name="clock" size={16} />
              <span>Ditahan</span>
              {heldCount > 0 && <span className="badge badge-warning num">{heldCount}</span>}
            </button>
          </div>
        }
      />

      {/* POS 2-Column Workspace */}
      <div className="pos-container">
        {/* Kolom Kiri: Katalog Produk */}
        <section className="pos-catalog" aria-label="Katalog Produk">
          <div className="pos-catalog-head">
            <div className="row">
              <div className="search flex-1">
                <Icon name="search" size={18} />
                <input
                  ref={searchInputRef}
                  id="pos-search"
                  className="input"
                  placeholder="Scan barcode (otomatis masuk keranjang) atau ketik nama produk…"
                  aria-label="Cari produk atau scan barcode"
                  value={searchQuery}
                  autoComplete="off"
                  autoFocus
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setActiveIdx(e.target.value.trim() ? 0 : -1)
                  }}
                  onKeyDown={handleSearchKeyDown}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => {
                      setSearchQuery('')
                      setActiveIdx(-1)
                      searchInputRef.current?.focus()
                    }}
                    aria-label="Bersihkan pencarian"
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </div>
            </div>

            {categories.length > 0 && (
              <div className="pos-cat-pills" role="group" aria-label="Filter kategori produk">
                <button
                  type="button"
                  className={`pos-cat-pill${selectedCatId === '' ? ' active' : ''}`}
                  onClick={() => setSelectedCatId('')}
                >
                  Semua Produk
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`pos-cat-pill${selectedCatId === String(c.id) ? ' active' : ''}`}
                    onClick={() =>
                      setSelectedCatId(selectedCatId === String(c.id) ? '' : String(c.id))
                    }
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pos-catalog-grid">
            {productData && productData.rows.length === 0 ? (
              <div style={{ gridColumn: '1 / -1' }}>
                <EmptyState
                  icon="box"
                  title="Katalog Kasir Masih Kosong"
                  text="Muat data contoh lengkap untuk langsung mencoba simulasi kasir, multi-satuan (pcs/dus/renteng), harga bertingkat, bon pelanggan, dan cetak struk."
                  action={
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleQuickSeedDemo}
                      disabled={isSeeding}
                      id="btn-quick-seed-pos"
                    >
                      <Icon name="plus" size={16} />
                      {isSeeding
                        ? 'Memuat data contoh…'
                        : 'Muat Data Contoh Kasir (24 Produk + Pelanggan)'}
                    </button>
                  }
                />
              </div>
            ) : catalogItems.length === 0 ? (
              <div style={{ gridColumn: '1 / -1' }}>
                <EmptyState
                  icon="search"
                  title="Produk tidak ditemukan"
                  text={
                    searchQuery
                      ? `Tidak ada produk aktif yang cocok dengan "${searchQuery}".`
                      : 'Tidak ada produk pada kategori ini.'
                  }
                  action={
                    (searchQuery || selectedCatId) && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => {
                          setSearchQuery('')
                          setSelectedCatId('')
                        }}
                      >
                        Reset Filter
                      </button>
                    )
                  }
                />
              </div>
            ) : (
              catalogItems.map((item, idx) => {
                if (item.type === 'group') {
                  const isOutOfStock = item.totalStock <= 0
                  const inCartQty = item.variants.reduce(
                    (sum, v) => sum + (cartQtyByProduct.get(v.product.id!) ?? 0),
                    0,
                  )
                  const priceText =
                    item.minPrice === item.maxPrice
                      ? formatRupiah(item.minPrice)
                      : `${formatRupiah(item.minPrice)} – ${formatRupiah(item.maxPrice)}`

                  return (
                    <button
                      type="button"
                      key={`group-${item.groupName}`}
                      data-catalog-idx={idx}
                      className={`pos-product-card is-group${idx === activeCard ? ' is-active' : ''}${inCartQty > 0 ? ' in-cart' : ''}${isOutOfStock ? ' out-of-stock' : ''}`}
                      onClick={() => {
                        const allGroupVariants = productData?.rows.filter(
                          (r) => r.product.groupId === item.variants[0]?.product.groupId,
                        )
                        setVariantModalData({
                          groupName: item.groupName,
                          variants:
                            allGroupVariants && allGroupVariants.length > 0
                              ? allGroupVariants
                              : item.variants,
                        })
                      }}
                    >
                      <div className="pos-card-top-badges">
                        <span className="badge badge-primary">{item.variants.length} Rasa</span>
                        {inCartQty > 0 && (
                          <span className="pos-in-cart-badge num">{formatQty(inCartQty)}</span>
                        )}
                      </div>
                      <div className="pos-product-name">{item.groupName}</div>
                      <div className="pos-product-cat">
                        {item.variants[0]?.category?.name ?? 'Umum'} · Pilih Varian
                      </div>
                      <div className="pos-product-foot">
                        <div className="pos-product-price num">{priceText}</div>
                        <div
                          className="pos-product-stock num"
                          style={{ color: isOutOfStock ? 'var(--danger)' : 'var(--primary-ink)' }}
                        >
                          Total stok: {formatQty(item.totalStock)} {item.baseUnit}
                        </div>
                      </div>
                    </button>
                  )
                }

                const row = item.row
                const currentPrice = resolveListPrice(row.base, tier)
                const isOutOfStock = row.product.stock <= 0
                const inCartQty = cartQtyByProduct.get(row.product.id!) ?? 0

                return (
                  <button
                    type="button"
                    key={row.product.id}
                    data-catalog-idx={idx}
                    className={`pos-product-card${idx === activeCard ? ' is-active' : ''}${inCartQty > 0 ? ' in-cart' : ''}${isOutOfStock ? ' out-of-stock' : ''}`}
                    onClick={() => {
                      if (row.product.groupId !== undefined) {
                        const allGroupVariants = productData?.rows.filter(
                          (r) => r.product.groupId === row.product.groupId,
                        )
                        setVariantModalData({
                          groupName: row.group?.name || row.product.name,
                          variants:
                            allGroupVariants && allGroupVariants.length > 0
                              ? allGroupVariants
                              : [row],
                        })
                        return
                      }
                      addToCart(row.product, row.base)
                    }}
                  >
                    <div className="pos-card-top-badges">
                      <span className="pos-product-cat">
                        {row.category?.name ?? 'Umum'}
                        {row.units.length > 1 ? ` · ${row.units.length} satuan` : ''}
                      </span>
                      {inCartQty > 0 && (
                        <span className="pos-in-cart-badge num">{formatQty(inCartQty)}</span>
                      )}
                    </div>
                    <div className="pos-product-name">{row.product.name}</div>
                    <div className="pos-product-foot">
                      <div className="pos-product-price num">
                        {formatRupiah(currentPrice)}
                        <span
                          style={{
                            fontWeight: 500,
                            fontSize: '0.72rem',
                            color: 'var(--text-faint)',
                          }}
                        >
                          {' '}
                          /{row.base.name}
                        </span>
                      </div>
                      <div
                        className="pos-product-stock num"
                        style={{ color: isOutOfStock ? 'var(--danger)' : undefined }}
                      >
                        {isOutOfStock
                          ? `Stok habis (${formatQty(row.product.stock)})`
                          : `Stok: ${formatQty(row.product.stock)} ${row.product.baseUnit}`}
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </section>

        {/* Kolom Kanan: Keranjang Kasir */}
        <section className="pos-cart" aria-label="Keranjang Belanja">
          <div className="pos-cart-head">
            <div className="pos-customer-bar">
              <button
                type="button"
                className={`pos-customer-btn${customer ? ' has-customer' : ''}`}
                onClick={() => setCustomerModalOpen(true)}
                id="btn-pilih-pelanggan"
              >
                {customer ? (
                  <>
                    <span className="pos-customer-avatar" aria-hidden="true">
                      {customer.name.slice(0, 2).toUpperCase()}
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {customer.name}
                      {customer.balance > 0 && ` · Bon ${formatRupiah(customer.balance)}`}
                    </span>
                  </>
                ) : (
                  <>
                    <Icon name="users" size={16} />
                    <span>Pelanggan Umum</span>
                  </>
                )}
                <Icon name="chevron-down" size={14} style={{ opacity: 0.65 }} />
              </button>

              <div className="segmented" role="group" aria-label="Tingkat harga transaksi">
                <button
                  type="button"
                  className={tier === 'retail' ? 'active' : ''}
                  onClick={() => handleTierChange('retail')}
                  title="Harga Satuan Eceran"
                >
                  {TIER_LABELS.retail}
                </button>
                <button
                  type="button"
                  className={tier === 'semi' ? 'active' : ''}
                  onClick={() => handleTierChange('semi')}
                  title="Harga Semi Grosir"
                >
                  {TIER_LABELS.semi}
                </button>
                <button
                  type="button"
                  className={tier === 'wholesale' ? 'active' : ''}
                  onClick={() => handleTierChange('wholesale')}
                  title="Harga Grosir Besar"
                >
                  {TIER_LABELS.wholesale}
                </button>
              </div>
            </div>
          </div>

          {/* Daftar Item Keranjang */}
          <div className="pos-cart-items">
            {cart.length === 0 ? (
              <div className="pos-cart-empty">
                <div className="pos-cart-empty-icon">
                  <Icon name="cart" size={26} />
                </div>
                <strong style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  Keranjang Belanja Kosong
                </strong>
                <span style={{ fontSize: '0.78125rem' }}>
                  Klik produk di katalog sebelah kiri atau scan barcode untuk memulai transaksi.
                </span>
              </div>
            ) : (
              cart.map((item, idx) => {
                const row = productData?.rows.find((r) => r.product.id === item.productId)
                const units = row?.units ?? []
                const belowCost = isBelowCost(item.price, item.costPerBase, item.conversion)
                const lineTotal = Math.round(item.qty * item.price)
                const step = row?.product.allowDecimal ? 0.5 : 1

                const isSelectedCart = idx === activeCartIndex

                return (
                  <div
                    key={`${item.productId}-${item.productUnitId}-${idx}`}
                    className={`pos-cart-item${isSelectedCart ? ' is-selected' : ''}`}
                    onClick={() => setSelectedCartIdx(idx)}
                  >
                    <div className="pos-cart-item-header">
                      <div className="pos-cart-item-name">{item.productName}</div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs btn-icon"
                        onClick={() => removeFromCart(idx)}
                        aria-label={`Hapus ${item.productName} dari keranjang`}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>

                    <div className="pos-cart-item-controls">
                      {units.length > 1 ? (
                        <select
                          className="select select-sm"
                          style={{ width: 'auto' }}
                          aria-label={`Satuan ${item.productName}`}
                          value={item.productUnitId}
                          onChange={(e) => {
                            const u = units.find((x) => x.id === Number(e.target.value))
                            if (u) changeUnit(idx, u)
                          }}
                        >
                          {units.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} (×{u.conversion})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="badge">{item.unitName}</span>
                      )}

                      <div className="qty-stepper">
                        <button
                          type="button"
                          onClick={() => updateQty(idx, item.qty - step)}
                          aria-label={`Kurangi jumlah ${item.productName}`}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          step={row?.product.allowDecimal ? 0.001 : 1}
                          min={0.001}
                          aria-label={`Jumlah ${item.productName}`}
                          value={item.qty}
                          onChange={(e) => updateQty(idx, Number(e.target.value) || 0)}
                        />
                        <button
                          type="button"
                          onClick={() => updateQty(idx, item.qty + step)}
                          aria-label={`Tambah jumlah ${item.productName}`}
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        className="price-tag-clickable num"
                        onClick={() => setCustomPriceItem({ index: idx, item })}
                        title="Klik untuk atur harga khusus"
                      >
                        <span>@{formatRupiah(item.price)}</span>
                        <Icon name="edit" size={12} />
                        {item.isCustomPrice && (
                          <span className="badge badge-primary" style={{ fontSize: '0.625rem', padding: '1px 5px' }}>
                            Khusus
                          </span>
                        )}
                        {belowCost && (
                          <span title="Harga di bawah modal HPP" style={{ color: 'var(--danger)' }}>
                            <Icon name="alert" size={13} />
                          </span>
                        )}
                      </button>

                      <div className="pos-cart-item-price num">{formatRupiah(lineTotal)}</div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Footer Keranjang & Checkout */}
          <div className="pos-cart-footer">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="cell-sub">
                Subtotal ({cart.length} baris · {formatQty(cart.reduce((s, i) => s + i.qty, 0))} item)
              </span>
              <span className="cell-main num">{formatRupiah(totals.subtotal)}</span>
            </div>

            <div className="row" style={{ justifyContent: 'space-between' }}>
              <label htmlFor="pos-discount-input" className="cell-sub">
                Potongan / Diskon Nota
              </label>
              <div style={{ width: 148 }}>
                <InputRupiah id="pos-discount-input" value={discount} onChange={setDiscount} />
              </div>
            </div>

            <div className="pos-total-row">
              <div>
                <div className="cell-sub" style={{ marginTop: 0 }}>
                  Total Tagihan · {TIER_LABELS[tier]}
                </div>
                <div className="pos-total-value num">{formatRupiah(totals.total)}</div>
              </div>

              <div className="row" style={{ flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={openHoldModal}
                  disabled={cart.length === 0}
                  title="Simpan antrean keranjang sementara untuk melayani pembeli lain"
                >
                  <Icon name="clock" size={14} /> Tahan
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  style={{ color: 'var(--danger)' }}
                  onClick={resetCart}
                  disabled={cart.length === 0}
                >
                  Kosongkan
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={() => setPayModalOpen(true)}
                  disabled={cart.length === 0}
                  id="btn-bayar-f9"
                >
                  <Icon name="cash" size={18} /> Bayar
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Modal Tahan Transaksi (Pengganti window.prompt) */}
      <Modal
        open={holdPromptOpen}
        title="Tahan Transaksi Sementara"
        onClose={() => setHoldPromptOpen(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setHoldPromptOpen(false)}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={handleConfirmHoldCart}>
              <Icon name="clock" size={16} /> Simpan Antrean
            </button>
          </>
        }
      >
        <div className="stack">
          <p className="muted" style={{ fontSize: '0.84375rem' }}>
            Keranjang saat ini akan disimpan sementara agar Anda dapat melayani pembeli berikutnya.
          </p>
          <div className="field">
            <label htmlFor="input-hold-label" className="field-label">
              Nama / Label Antrean
            </label>
            <input
              id="input-hold-label"
              className="input"
              value={holdLabel}
              onChange={(e) => setHoldLabel(e.target.value)}
              placeholder="mis. Ibu berbaju biru / Pesanan telepon"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmHoldCart()
              }}
            />
          </div>
        </div>
      </Modal>

      {/* Modal Dialog Ubah Harga Khusus */}
      <CustomPriceModal
        item={customPriceItem?.item}
        onSave={handleSaveCustomPrice}
        onClose={() => setCustomPriceItem(undefined)}
      />

      {/* Modal Dialog Pembayaran */}
      <PayModal
        open={payModalOpen}
        total={totals.total}
        subtotal={totals.subtotal}
        discount={totals.discount}
        customer={customer}
        isActive={!customerModalOpen}
        onSelectCustomer={() => setCustomerModalOpen(true)}
        onConfirm={handleConfirmSale}
        onClose={() => setPayModalOpen(false)}
      />

      {/* Modal Dialog Pelanggan */}
      <CustomerSelectModal
        open={customerModalOpen}
        selectedCustomerId={customer?.id}
        onSelect={setCustomer}
        onClose={() => setCustomerModalOpen(false)}
      />

      {/* Modal Transaksi Ditahan (Held Carts) */}
      <HeldCartsModal
        open={heldCartsModalOpen}
        onRestore={handleRestoreHeldCart}
        onClose={() => setHeldCartsModalOpen(false)}
      />

      {/* Modal Riwayat & Void */}
      <RecentSalesModal
        open={recentSalesModalOpen}
        onClose={() => setRecentSalesModalOpen(false)}
      />

      {/* Modal Panduan & Barcode Demo */}
      <DemoCheatsheetModal
        open={demoModalOpen}
        initialTab="shortcuts"
        onClose={() => setDemoModalOpen(false)}
        onSelectBarcode={(code) => {
          setSearchQuery(code)
          searchInputRef.current?.focus()
        }}
      />

      {/* Modal Cetak Struk Setelah Selesai Bayar */}
      {lastSaleResult && (
        <ReceiptModal
          open
          sale={lastSaleResult.sale}
          items={lastSaleResult.items}
          customer={lastSaleResult.customer}
          onNewTransaction={() => setLastSaleResult(undefined)}
          onClose={() => setLastSaleResult(undefined)}
        />
      )}

      {/* Modal Pemilih Varian Rasa di Kasir */}
      {variantModalData && (
        <VariantSelectModal
          open
          groupName={variantModalData.groupName}
          variants={variantModalData.variants}
          tier={tier}
          onAddToCartBatch={addToCartBatch}
          onClose={() => setVariantModalData(undefined)}
        />
      )}
    </div>
  )
}
