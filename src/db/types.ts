/** Tipe data sesuai rencana implementasi (skema v1). Semua uang = integer rupiah. */

export type Rupiah = number
export type ISODate = string
/** satuan | semi grosir | grosir */
export type PriceTier = 'retail' | 'semi' | 'wholesale'
export type PaymentMethod = 'cash' | 'qris' | 'transfer'

export interface Category {
  id?: number
  name: string
}

export interface ProductGroup {
  id?: number
  name: string
  categoryId?: number
  note?: string
  active: boolean
  createdAt: ISODate
  updatedAt: ISODate
}

export interface Product {
  id?: number
  name: string
  /** ID grup jika produk ini merupakan salah satu varian (mis. NutriSari) */
  groupId?: number
  /** Nama varian rasa atau tipe (mis. "Jeruk Manis", "Jeruk Peras") */
  variantName?: string
  categoryId?: number
  /** Satuan dasar, mis. "pcs", "kg" */
  baseUnit: string
  /** true untuk barang curah (qty boleh pecahan) */
  allowDecimal: boolean
  /** HPP per satuan dasar (moving average). Boleh desimal. */
  costPrice: number
  /** Stok dalam satuan dasar. Boleh negatif jika stok belum dicatat. */
  stock: number
  minStock: number
  note?: string
  active: boolean
  createdAt: ISODate
  updatedAt: ISODate
}

/** Satuan jual. Tiap satuan punya 3 tingkat harga sendiri. */
export interface ProductUnit {
  id?: number
  productId: number
  name: string
  /** 1 satuan ini = n satuan dasar */
  conversion: number
  isBase: boolean
  priceRetail: Rupiah
  priceSemi?: Rupiah
  priceWholesale?: Rupiah
}

export interface Barcode {
  code: string
  productUnitId: number
  productId: number
}

export interface Customer {
  id?: number
  name: string
  phone?: string
  address?: string
  /** undefined = tanpa batas */
  debtLimit?: Rupiah
  /** Total bon yang belum lunas */
  balance: Rupiah
  note?: string
  active: boolean
}

export interface Supplier {
  id?: number
  name: string
  phone?: string
  address?: string
  /** Total hutang ke supplier */
  balance: Rupiah
  active: boolean
}

export type SaleStatus = 'completed' | 'void'

export interface Sale {
  id?: number
  invoiceNo: string
  date: ISODate
  customerId?: number
  priceTier: PriceTier
  subtotal: Rupiah
  discount: Rupiah
  total: Rupiah
  paidAmount: Rupiah
  cashReceived: Rupiah
  changeGiven: Rupiah
  debtAmount: Rupiah
  debtRemaining: Rupiah
  paymentMethod: PaymentMethod
  cogs: Rupiah
  profit: Rupiah
  note?: string
  status: SaleStatus
  voidAt?: ISODate
  voidReason?: string
  sessionId?: number
}

export interface SaleItem {
  id?: number
  saleId: number
  productId: number
  productUnitId: number
  productName: string
  unitName: string
  conversion: number
  qty: number
  qtyBase: number
  listPrice: Rupiah
  price: Rupiah
  isCustomPrice: boolean
  costPerBase: number
  subtotal: Rupiah
  profit: Rupiah
}

export interface DebtPayment {
  id?: number
  groupId: string
  customerId: number
  saleId: number
  amount: Rupiah
  date: ISODate
  method: PaymentMethod
  note?: string
}

export interface Purchase {
  id?: number
  refNo: string
  date: ISODate
  supplierId?: number
  total: Rupiah
  paidAmount: Rupiah
  debtRemaining: Rupiah
  note?: string
  status: 'completed' | 'void'
}

export interface PurchaseItem {
  id?: number
  purchaseId: number
  productId: number
  productUnitId: number
  productName: string
  unitName: string
  conversion: number
  qty: number
  qtyBase: number
  unitCost: Rupiah
  costPerBase: number
  subtotal: Rupiah
}

export interface SupplierPayment {
  id?: number
  groupId: string
  supplierId: number
  purchaseId: number
  amount: Rupiah
  date: ISODate
  method: 'cash' | 'transfer'
  note?: string
}

export type StockMovementType =
  | 'sale'
  | 'sale_void'
  | 'purchase'
  | 'purchase_void'
  | 'opname'
  | 'adjustment'
  | 'write_off'
  | 'write_off_void'
  | 'initial'

export interface StockMovement {
  id?: number
  productId: number
  date: ISODate
  type: StockMovementType
  /** Bertanda: + masuk, - keluar */
  qtyBase: number
  stockAfter: number
  costPerBase: number
  refType?: 'sale' | 'purchase' | 'opname' | 'write_off'
  refId?: number
  note?: string
}

export interface StockOpname {
  id?: number
  date: ISODate
  note?: string
}

export interface StockOpnameItem {
  id?: number
  opnameId: number
  productId: number
  systemQty: number
  actualQty: number
  diff: number
  costPerBase: number
}

export type WriteOffReason = 'expired' | 'damaged' | 'lost' | 'other'

/** Barang dikeluarkan dari toko tanpa pendapatan (kadaluarsa/rusak/hilang). */
export interface StockWriteOff {
  id?: number
  docNo: string
  date: ISODate
  reason: WriteOffReason
  note?: string
  /** Total kerugian = sum(qtyBase x costPerBase), integer rupiah */
  totalLoss: Rupiah
  status: 'completed' | 'void'
  voidAt?: ISODate
}

export interface StockWriteOffItem {
  id?: number
  writeOffId: number
  productId: number
  productName: string
  baseUnit: string
  qtyBase: number
  costPerBase: number
  loss: Rupiah
}

export interface Expense {
  id?: number
  date: ISODate
  category: string
  amount: Rupiah
  note?: string
}

export type CashLedgerType =
  | 'sale'
  | 'debt_payment'
  | 'sale_void'
  | 'purchase'
  | 'supplier_payment'
  | 'purchase_void'
  | 'expense'
  | 'manual_in'
  | 'manual_out'
  | 'opening'

export interface CashLedger {
  id?: number
  date: ISODate
  type: CashLedgerType
  /** Bertanda: + masuk, - keluar */
  amount: Rupiah
  refType?: string
  refId?: number
  sessionId?: number
  note?: string
}

export interface CashSession {
  id?: number
  openedAt: ISODate
  openingCash: Rupiah
  closedAt?: ISODate
  expectedCash?: Rupiah
  countedCash?: Rupiah
  difference?: Rupiah
  note?: string
  status: 'open' | 'closed'
}

export interface HeldCart {
  id?: number
  label: string
  createdAt: ISODate
  customerId?: number
  priceTier: PriceTier
  items: unknown[]
}

export interface Setting {
  key: string
  value: unknown
}

export interface Counter {
  key: string
  value: number
}
