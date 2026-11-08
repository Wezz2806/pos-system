import Dexie, { type EntityTable } from 'dexie'
import type {
  Barcode,
  CashLedger,
  CashSession,
  Category,
  Counter,
  Customer,
  DebtPayment,
  Expense,
  HeldCart,
  Product,
  ProductGroup,
  ProductUnit,
  Purchase,
  PurchaseItem,
  Sale,
  SaleItem,
  Setting,
  StockMovement,
  StockOpname,
  StockOpnameItem,
  StockWriteOff,
  StockWriteOffItem,
  Supplier,
  SupplierPayment,
} from './types'

export class PosDB extends Dexie {
  categories!: EntityTable<Category, 'id'>
  productGroups!: EntityTable<ProductGroup, 'id'>
  products!: EntityTable<Product, 'id'>
  productUnits!: EntityTable<ProductUnit, 'id'>
  barcodes!: EntityTable<Barcode, 'code'>
  customers!: EntityTable<Customer, 'id'>
  suppliers!: EntityTable<Supplier, 'id'>
  sales!: EntityTable<Sale, 'id'>
  saleItems!: EntityTable<SaleItem, 'id'>
  debtPayments!: EntityTable<DebtPayment, 'id'>
  purchases!: EntityTable<Purchase, 'id'>
  purchaseItems!: EntityTable<PurchaseItem, 'id'>
  supplierPayments!: EntityTable<SupplierPayment, 'id'>
  stockMovements!: EntityTable<StockMovement, 'id'>
  stockOpnames!: EntityTable<StockOpname, 'id'>
  stockOpnameItems!: EntityTable<StockOpnameItem, 'id'>
  stockWriteOffs!: EntityTable<StockWriteOff, 'id'>
  stockWriteOffItems!: EntityTable<StockWriteOffItem, 'id'>
  expenses!: EntityTable<Expense, 'id'>
  cashLedger!: EntityTable<CashLedger, 'id'>
  cashSessions!: EntityTable<CashSession, 'id'>
  heldCarts!: EntityTable<HeldCart, 'id'>
  settings!: EntityTable<Setting, 'key'>
  counters!: EntityTable<Counter, 'key'>

  constructor(name = 'pos-kelontong') {
    super(name)
    this.version(1).stores({
      categories: '++id, name',
      products: '++id, name, categoryId, active, stock',
      productUnits: '++id, productId, isBase',
      barcodes: 'code, productUnitId, productId',
      customers: '++id, name, phone, active',
      suppliers: '++id, name, active',
      sales: '++id, &invoiceNo, date, customerId, status, sessionId, debtRemaining',
      saleItems: '++id, saleId, productId',
      debtPayments: '++id, groupId, customerId, saleId, date',
      purchases: '++id, refNo, date, supplierId, status, debtRemaining',
      purchaseItems: '++id, purchaseId, productId',
      supplierPayments: '++id, groupId, supplierId, purchaseId, date',
      stockMovements: '++id, productId, date, type, [refType+refId]',
      stockOpnames: '++id, date',
      stockOpnameItems: '++id, opnameId, productId',
      expenses: '++id, date, category',
      cashLedger: '++id, date, type, sessionId, refId',
      cashSessions: '++id, status, openedAt',
      heldCarts: '++id, createdAt',
      settings: 'key',
      counters: 'key',
    })

    this.version(2).stores({
      productGroups: '++id, name, categoryId, active',
      products: '++id, name, categoryId, active, stock, groupId',
    })

    this.version(3).stores({
      stockWriteOffs: '++id, &docNo, date, reason, status',
      stockWriteOffItems: '++id, writeOffId, productId',
    })
  }
}

export const db = new PosDB()
