import type { PosDB } from './db'
import type { PaymentMethod, PriceTier, WriteOffReason } from './types'
import { dayKey, nowISO } from '../domain/date'
import { roundQty } from '../domain/costing'
import { resetAllData } from '../services/backup'
import { WRITE_OFF_REASON_LABELS } from '../services/writeOffs'

export const SEED_VERSION = 'sim-2026-v2'

interface DemoUnit {
  name: string
  conversion: number
  isBase?: boolean
  retail: number
  semi?: number
  wholesale?: number
  barcode?: string
}

interface DemoProduct {
  name: string
  category: string
  groupName?: string
  variantName?: string
  baseUnit: string
  cost: number
  initialStock: number
  minStock: number
  allowDecimal?: boolean
  units: DemoUnit[]
}

const DEMO: DemoProduct[] = [
  // --- MIE INSTAN & MAKANAN RINGAN ---
  {
    name: 'Indomie Goreng Spesial 85g',
    category: 'Mie & Makanan Ringan',
    baseUnit: 'pcs',
    cost: 2900,
    initialStock: 240,
    minStock: 40,
    units: [
      { name: 'pcs', conversion: 1, isBase: true, retail: 3500, semi: 3300, wholesale: 3150, barcode: '089686010947' },
      { name: 'dus (40)', conversion: 40, retail: 135000, semi: 129000, wholesale: 124000, barcode: '089686010954' },
    ],
  },
  {
    name: 'Indomie Kuah Kari Ayam 72g',
    category: 'Mie & Makanan Ringan',
    baseUnit: 'pcs',
    cost: 2850,
    initialStock: 160,
    minStock: 40,
    units: [
      { name: 'pcs', conversion: 1, isBase: true, retail: 3500, semi: 3300, wholesale: 3150, barcode: '089686010114' },
      { name: 'dus (40)', conversion: 40, retail: 135000, semi: 129000, wholesale: 124000, barcode: '089686010145' },
    ],
  },
  {
    name: 'Mie Sedaap Goreng 90g',
    category: 'Mie & Makanan Ringan',
    baseUnit: 'pcs',
    cost: 2850,
    initialStock: 120,
    minStock: 30,
    units: [
      { name: 'pcs', conversion: 1, isBase: true, retail: 3500, semi: 3300, wholesale: 3100, barcode: '8998866200215' },
      { name: 'dus (40)', conversion: 40, retail: 134000, semi: 128000, wholesale: 123000, barcode: '8998866200246' },
    ],
  },
  {
    name: 'Biskuit Roma Kelapa 300g',
    category: 'Mie & Makanan Ringan',
    baseUnit: 'bks',
    cost: 8800,
    initialStock: 30,
    minStock: 8,
    units: [
      { name: 'bks', conversion: 1, isBase: true, retail: 11000, semi: 10300, wholesale: 9800, barcode: '8996001301012' },
    ],
  },

  // --- SEMBAKO ---
  {
    name: 'Beras Rojolele Super 5 kg',
    category: 'Sembako',
    baseUnit: 'karung',
    cost: 65000,
    initialStock: 35,
    minStock: 6,
    units: [
      { name: 'karung', conversion: 1, isBase: true, retail: 75000, semi: 72000, wholesale: 69500, barcode: '8991001100011' },
    ],
  },
  {
    name: 'Beras Ramos Setra 10 kg',
    category: 'Sembako',
    baseUnit: 'karung',
    cost: 128000,
    initialStock: 22,
    minStock: 4,
    units: [
      { name: 'karung', conversion: 1, isBase: true, retail: 145000, semi: 140000, wholesale: 136000, barcode: '8991001100028' },
    ],
  },
  {
    name: 'Gula Pasir Kristal Putih (Gulaku)',
    category: 'Sembako',
    baseUnit: 'kg',
    cost: 15000,
    initialStock: 80,
    minStock: 15,
    allowDecimal: true,
    units: [
      { name: 'kg', conversion: 1, isBase: true, retail: 18000, semi: 17000, wholesale: 16500, barcode: '8992741911116' },
      { name: 'karung 50 kg', conversion: 50, retail: 880000, semi: 840000, wholesale: 810000, barcode: '8992741911154' },
    ],
  },
  {
    name: 'Minyak Goreng Bimoli 1 L',
    category: 'Sembako',
    baseUnit: 'pouch',
    cost: 16000,
    initialStock: 72,
    minStock: 12,
    units: [
      { name: 'pouch', conversion: 1, isBase: true, retail: 19000, semi: 18000, wholesale: 17200, barcode: '8999999030101' },
      { name: 'dus (12)', conversion: 12, retail: 222000, semi: 212000, wholesale: 204000, barcode: '8999999030125' },
    ],
  },
  {
    name: 'Minyak Goreng Filma 2 L',
    category: 'Sembako',
    baseUnit: 'pouch',
    cost: 31000,
    initialStock: 18,
    minStock: 10,
    units: [
      { name: 'pouch', conversion: 1, isBase: true, retail: 37000, semi: 35500, wholesale: 34000, barcode: '8999999030200' },
      { name: 'dus (6)', conversion: 6, retail: 216000, semi: 208000, wholesale: 200000, barcode: '8999999030262' },
    ],
  },
  {
    name: 'Telur Ayam Negeri Fresh',
    category: 'Sembako',
    baseUnit: 'kg',
    cost: 24000,
    initialStock: 32,
    minStock: 12,
    allowDecimal: true,
    units: [
      { name: 'kg', conversion: 1, isBase: true, retail: 28000, semi: 27000, wholesale: 26000, barcode: '8990001000015' },
      { name: 'tray (15 kg)', conversion: 15, retail: 405000, semi: 395000, wholesale: 385000, barcode: '8990001000152' },
    ],
  },
  {
    name: 'Tepung Terigu Segitiga Biru 1 kg',
    category: 'Sembako',
    baseUnit: 'kg',
    cost: 10800,
    initialStock: 48,
    minStock: 10,
    units: [
      { name: 'kg', conversion: 1, isBase: true, retail: 13500, semi: 12500, wholesale: 11800, barcode: '8992775211012' },
      { name: 'dus (12 kg)', conversion: 12, retail: 156000, semi: 147000, wholesale: 140000, barcode: '8992775211128' },
    ],
  },

  // --- SUSU & ROTI ---
  {
    name: 'Roti Tawar Sari Roti Kupas',
    category: 'Susu & Roti',
    baseUnit: 'bks',
    cost: 12500,
    initialStock: 14,
    minStock: 8,
    units: [
      { name: 'bks', conversion: 1, isBase: true, retail: 15500, semi: 14800, wholesale: 14000, barcode: '8992775701018' },
    ],
  },
  {
    name: 'Susu UHT Ultra Milk Coklat 250 ml',
    category: 'Susu & Roti',
    baseUnit: 'kotak',
    cost: 5600,
    initialStock: 48,
    minStock: 12,
    units: [
      { name: 'kotak', conversion: 1, isBase: true, retail: 7000, semi: 6600, wholesale: 6200, barcode: '8998009010217' },
      { name: 'dus (24)', conversion: 24, retail: 162000, semi: 155000, wholesale: 148000, barcode: '8998009010248' },
    ],
  },
  {
    name: 'Susu Kental Manis Frisian Flag Putih 370g',
    category: 'Susu & Roti',
    baseUnit: 'kaleng',
    cost: 10500,
    initialStock: 14,
    minStock: 10,
    units: [
      { name: 'kaleng', conversion: 1, isBase: true, retail: 12500, semi: 12000, wholesale: 11400, barcode: '8992753101109' },
    ],
  },

  // --- MINUMAN ---
  {
    name: 'Kopi Kapal Api Special Mix',
    category: 'Minuman',
    baseUnit: 'sachet',
    cost: 1250,
    initialStock: 300,
    minStock: 50,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 1500, semi: 1400, wholesale: 1300, barcode: '8991111020030' },
      { name: 'renteng (10)', conversion: 10, retail: 14000, semi: 13200, wholesale: 12500, barcode: '8991111020108' },
    ],
  },
  {
    name: 'Luwak White Koffie Original',
    category: 'Minuman',
    baseUnit: 'sachet',
    cost: 1250,
    initialStock: 200,
    minStock: 30,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 1500, semi: 1400, wholesale: 1300, barcode: '8992753211440' },
      { name: 'renteng (10)', conversion: 10, retail: 14000, semi: 13200, wholesale: 12500, barcode: '8992753211105' },
    ],
  },
  {
    name: 'Teh Botol Sosro 450 ml',
    category: 'Minuman',
    baseUnit: 'btl',
    cost: 3800,
    initialStock: 72,
    minStock: 12,
    units: [
      { name: 'btl', conversion: 1, isBase: true, retail: 5000, semi: 4600, wholesale: 4300, barcode: '8999777010019' },
      { name: 'krat (24)', conversion: 24, retail: 114000, semi: 108000, wholesale: 102000, barcode: '8999777010248' },
    ],
  },
  {
    name: 'Le Minerale 600 ml',
    category: 'Minuman',
    baseUnit: 'btl',
    cost: 2500,
    initialStock: 96,
    minStock: 24,
    units: [
      { name: 'btl', conversion: 1, isBase: true, retail: 3500, semi: 3200, wholesale: 3000, barcode: '8996001600269' },
      { name: 'dus (24)', conversion: 24, retail: 78000, semi: 74000, wholesale: 70000, barcode: '8996001600245' },
    ],
  },
  {
    name: 'Teh Pucuk Harum 350 ml',
    category: 'Minuman',
    baseUnit: 'btl',
    cost: 2600,
    initialStock: 96,
    minStock: 24,
    units: [
      { name: 'btl', conversion: 1, isBase: true, retail: 3500, semi: 3200, wholesale: 3000, barcode: '8991002101345' },
      { name: 'dus (24)', conversion: 24, retail: 76000, semi: 72000, wholesale: 68000, barcode: '8991002101246' },
    ],
  },
  // NutriSari (Grup Varian Rasa)
  {
    name: 'NutriSari Jeruk Manis',
    category: 'Minuman',
    groupName: 'NutriSari',
    variantName: 'Jeruk Manis',
    baseUnit: 'sachet',
    cost: 1100,
    initialStock: 100,
    minStock: 20,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 1500, semi: 1400, wholesale: 1300, barcode: '8992741980010' },
      { name: 'renteng (10)', conversion: 10, retail: 14000, semi: 13500, wholesale: 12500, barcode: '8992741980102' },
    ],
  },
  {
    name: 'NutriSari Jeruk Peras',
    category: 'Minuman',
    groupName: 'NutriSari',
    variantName: 'Jeruk Peras',
    baseUnit: 'sachet',
    cost: 1100,
    initialStock: 80,
    minStock: 20,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 1500, semi: 1400, wholesale: 1300, barcode: '8992741980027' },
      { name: 'renteng (10)', conversion: 10, retail: 14000, semi: 13500, wholesale: 12500, barcode: '8992741980201' },
    ],
  },
  {
    name: 'NutriSari Mangga',
    category: 'Minuman',
    groupName: 'NutriSari',
    variantName: 'Mangga',
    baseUnit: 'sachet',
    cost: 1100,
    initialStock: 60,
    minStock: 20,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 1500, semi: 1400, wholesale: 1300, barcode: '8992741980034' },
      { name: 'renteng (10)', conversion: 10, retail: 14000, semi: 13500, wholesale: 12500, barcode: '8992741980300' },
    ],
  },
  {
    name: 'NutriSari Jambu Biji',
    category: 'Minuman',
    groupName: 'NutriSari',
    variantName: 'Jambu Biji',
    baseUnit: 'sachet',
    cost: 1100,
    initialStock: 50,
    minStock: 20,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 1500, semi: 1400, wholesale: 1300, barcode: '8992741980041' },
      { name: 'renteng (10)', conversion: 10, retail: 14000, semi: 13500, wholesale: 12500, barcode: '8992741980409' },
    ],
  },
  {
    name: 'NutriSari Blewah',
    category: 'Minuman',
    groupName: 'NutriSari',
    variantName: 'Blewah',
    baseUnit: 'sachet',
    cost: 1100,
    initialStock: 40,
    minStock: 20,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 1500, semi: 1400, wholesale: 1300, barcode: '8992741980058' },
      { name: 'renteng (10)', conversion: 10, retail: 14000, semi: 13500, wholesale: 12500, barcode: '8992741980508' },
    ],
  },

  // --- KEBUTUHAN RUMAH TANGGA ---
  {
    name: 'Sunlight Jeruk Nipis 650 ml',
    category: 'Kebutuhan Rumah Tangga',
    baseUnit: 'pouch',
    cost: 12500,
    initialStock: 35,
    minStock: 10,
    units: [
      { name: 'pouch', conversion: 1, isBase: true, retail: 15000, semi: 14000, wholesale: 13200, barcode: '8999999052025' },
    ],
  },
  {
    name: 'Sabun Mandi Lifebuoy Total 10 85g',
    category: 'Kebutuhan Rumah Tangga',
    baseUnit: 'pcs',
    cost: 3400,
    initialStock: 45,
    minStock: 10,
    units: [
      { name: 'pcs', conversion: 1, isBase: true, retail: 4500, semi: 4200, wholesale: 4000, barcode: '8999999040404' },
    ],
  },
  {
    name: 'Pasta Gigi Pepsodent 190 g',
    category: 'Kebutuhan Rumah Tangga',
    baseUnit: 'pcs',
    cost: 11800,
    initialStock: 28,
    minStock: 5,
    units: [
      { name: 'pcs', conversion: 1, isBase: true, retail: 14500, semi: 13800, wholesale: 13000, barcode: '8999999014101' },
    ],
  },
  {
    name: 'Deterjen Rinso Anti Noda 770 g',
    category: 'Kebutuhan Rumah Tangga',
    baseUnit: 'bks',
    cost: 17500,
    initialStock: 25,
    minStock: 5,
    units: [
      { name: 'bks', conversion: 1, isBase: true, retail: 21000, semi: 20000, wholesale: 19000, barcode: '8999999021208' },
    ],
  },

  // --- BUMBU DAPUR ---
  {
    name: 'Kecap Manis Bango 520 ml Refill',
    category: 'Bumbu Dapur',
    baseUnit: 'pouch',
    cost: 20500,
    initialStock: 30,
    minStock: 5,
    units: [
      { name: 'pouch', conversion: 1, isBase: true, retail: 24000, semi: 23000, wholesale: 22000, barcode: '8999999055019' },
    ],
  },
  {
    name: 'Masako Rasa Ayam 100 g',
    category: 'Bumbu Dapur',
    baseUnit: 'sachet',
    cost: 4200,
    initialStock: 60,
    minStock: 15,
    units: [
      { name: 'sachet', conversion: 1, isBase: true, retail: 5000, semi: 4600, wholesale: 4200, barcode: '8992771001013' },
      { name: 'renteng (10)', conversion: 10, retail: 48000, semi: 45000, wholesale: 42000, barcode: '8992771001105' },
    ],
  },

  // --- ROKOK ---
  {
    name: 'Sampoerna A Mild 16',
    category: 'Rokok',
    baseUnit: 'bks',
    cost: 31800,
    initialStock: 60,
    minStock: 10,
    units: [
      { name: 'bks', conversion: 1, isBase: true, retail: 34000, semi: 33500, wholesale: 33000, barcode: '8999988001015' },
      { name: 'slop (10)', conversion: 10, retail: 335000, semi: 330000, wholesale: 326000, barcode: '8999988001107' },
    ],
  },
  {
    name: 'Djarum Super 12',
    category: 'Rokok',
    baseUnit: 'bks',
    cost: 22000,
    initialStock: 50,
    minStock: 10,
    units: [
      { name: 'bks', conversion: 1, isBase: true, retail: 24000, semi: 23500, wholesale: 23000, barcode: '8992761011117' },
      { name: 'slop (10)', conversion: 10, retail: 235000, semi: 230000, wholesale: 226000, barcode: '8992761011100' },
    ],
  },
]

interface RuntimeUnit {
  id: number
  name: string
  conversion: number
  retail: number
  semi?: number
  wholesale?: number
}

interface RuntimeProduct {
  id: number
  name: string
  baseUnit: string
  cost: number
  stock: number
  units: Map<string, RuntimeUnit>
}

function dateDaysAgo(days: number, hour = 10, minute = 0): Date {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(hour, minute, 0, 0)
  return d
}

/**
 * Pastikan database menggunakan data simulasi versi terbaru.
 * Jika database kosong atau masih memakai seed versi lama, otomatis reset & isi ulang.
 */
export async function ensureSimulationData(db: PosDB): Promise<boolean> {
  const setting = await db.settings.get('seedVersion')
  if (setting?.value === SEED_VERSION) {
    return false
  }
  if ((await db.products.count()) > 0) {
    await db.settings.put({ key: 'seedVersion', value: SEED_VERSION })
    return false
  }
  return seedDemoData(db, true)
}

/**
 * Isi data simulasi lengkap agar seluruh fitur POS (Kasir, Produk & Varian, Stok & Opname,
 * Retur Kadaluarsa/Rusak, Pelanggan & Bon, Supplier & Pembelian, Buku Kas, serta Grafik Laporan)
 * siap disimulasikan dengan data realistis.
 */
export async function seedDemoData(db: PosDB, force = false): Promise<boolean> {
  if (!force && (await db.products.count()) > 0) return false

  if (force) {
    await resetAllData(db)
  }

  await db.transaction(
    'rw',
    [
      db.categories,
      db.productGroups,
      db.products,
      db.productUnits,
      db.barcodes,
      db.stockMovements,
      db.stockOpnames,
      db.stockOpnameItems,
      db.stockWriteOffs,
      db.stockWriteOffItems,
      db.customers,
      db.suppliers,
      db.cashSessions,
      db.cashLedger,
      db.sales,
      db.saleItems,
      db.debtPayments,
      db.purchases,
      db.purchaseItems,
      db.supplierPayments,
      db.expenses,
      db.settings,
      db.counters,
    ],
    async () => {
      const initDate = nowISO(dateDaysAgo(14, 7, 30))

      // 1. Kategori & Grup Varian Produk
      const categoryIds = new Map<string, number>()
      for (const name of new Set(DEMO.map((p) => p.category))) {
        categoryIds.set(name, (await db.categories.add({ name })) as number)
      }

      const groupIds = new Map<string, number>()
      for (const p of DEMO) {
        if (p.groupName && !groupIds.has(p.groupName)) {
          const groupId = (await db.productGroups.add({
            name: p.groupName,
            categoryId: categoryIds.get(p.category),
            active: true,
            createdAt: initDate,
            updatedAt: initDate,
          })) as number
          groupIds.set(p.groupName, groupId)
        }
      }

      // 2. Produk, Satuan, Barcode & Stok Awal (14 hari lalu)
      const productMap = new Map<string, RuntimeProduct>()

      for (const p of DEMO) {
        const productId = (await db.products.add({
          name: p.name,
          categoryId: categoryIds.get(p.category),
          groupId: p.groupName ? groupIds.get(p.groupName) : undefined,
          variantName: p.variantName,
          baseUnit: p.baseUnit,
          allowDecimal: p.allowDecimal ?? false,
          costPrice: p.cost,
          stock: p.initialStock,
          minStock: p.minStock,
          active: true,
          createdAt: initDate,
          updatedAt: initDate,
        })) as number

        const unitMap = new Map<string, RuntimeUnit>()
        for (const u of p.units) {
          const unitId = (await db.productUnits.add({
            productId,
            name: u.name,
            conversion: u.conversion,
            isBase: u.isBase ?? false,
            priceRetail: u.retail,
            priceSemi: u.semi,
            priceWholesale: u.wholesale,
          })) as number
          unitMap.set(u.name, {
            id: unitId,
            name: u.name,
            conversion: u.conversion,
            retail: u.retail,
            semi: u.semi,
            wholesale: u.wholesale,
          })

          if (u.barcode) {
            await db.barcodes.add({ code: u.barcode, productUnitId: unitId, productId })
          }
        }

        productMap.set(p.name, {
          id: productId,
          name: p.name,
          baseUnit: p.baseUnit,
          cost: p.cost,
          stock: p.initialStock,
          units: unitMap,
        })

        await db.stockMovements.add({
          productId,
          date: initDate,
          type: 'initial',
          qtyBase: p.initialStock,
          stockAfter: p.initialStock,
          costPerBase: p.cost,
          note: 'Stok awal pembukaan toko',
        })
      }

      // 3. Pelanggan Terdaftar (Member) — saldo dihitung otomatis dari transaksi di bawah
      const custBuSri = (await db.customers.add({
        name: 'Bu Sri (Tetangga RT 03)',
        phone: '081234567890',
        address: 'Jl. Melati No. 4',
        debtLimit: 500000,
        balance: 0,
        active: true,
      })) as number

      const custPakJoko = (await db.customers.add({
        name: 'Pak Joko (Warung Kopi)',
        phone: '081388889999',
        address: 'Sebelah Toko',
        debtLimit: 2000000,
        balance: 0,
        active: true,
      })) as number

      const custBuRatna = (await db.customers.add({
        name: 'Bu Ratna (Katering Berkah)',
        phone: '081577776666',
        address: 'Gg. Cempaka No. 12',
        debtLimit: 1500000,
        balance: 0,
        active: true,
      })) as number

      const custPakBambang = (await db.customers.add({
        name: 'Pak Bambang (Bengkel Motor)',
        phone: '081812345678',
        address: 'Jl. Raya Barat No. 88',
        debtLimit: 300000,
        balance: 0,
        active: true,
      })) as number

      const custMbakDewi = (await db.customers.add({
        name: 'Mbak Dewi (Kos Flamboyan)',
        phone: '085699998888',
        address: 'Kos Bu Retno Kamar 2',
        debtLimit: 250000,
        balance: 0,
        active: true,
      })) as number

      const custMasHendra = (await db.customers.add({
        name: 'Mas Hendra (Angkringan Malam)',
        phone: '081700001122',
        address: 'Perempatan Pasar Lama',
        debtLimit: 1000000,
        balance: 0,
        active: true,
      })) as number

      const customerBalances = new Map<number, number>([
        [custBuSri, 0],
        [custPakJoko, 0],
        [custBuRatna, 0],
        [custPakBambang, 0],
        [custMbakDewi, 0],
        [custMasHendra, 0],
      ])

      // 4. Supplier — saldo hutang dihitung otomatis dari faktur pembelian di bawah
      const supMakmur = (await db.suppliers.add({
        name: 'Agen Sembako Makmur Jaya',
        phone: '081122334455',
        address: 'Pasar Induk Blok A No. 12',
        balance: 0,
        active: true,
      })) as number

      const supIndomarco = (await db.suppliers.add({
        name: 'PT Indomarco Adi Prima (Indofood)',
        phone: '02188881234',
        address: 'Kawasan Industri Pulogadung',
        balance: 0,
        active: true,
      })) as number

      const supMinuman = (await db.suppliers.add({
        name: 'Distributor Minuman & Susu Nusantara',
        phone: '081299990000',
        address: 'Jl. Gudang Peluru No. 9',
        balance: 0,
        active: true,
      })) as number

      const supSurya = (await db.suppliers.add({
        name: 'CV Surya Rokok & Kebutuhan Harian',
        phone: '081377774444',
        address: 'Ruko Niaga Sentosa Blok C3',
        balance: 0,
        active: true,
      })) as number

      const supplierBalances = new Map<number, number>([
        [supMakmur, 0],
        [supIndomarco, 0],
        [supMinuman, 0],
        [supSurya, 0],
      ])

      // 5. Profil Toko & Versi Seed
      await db.settings.bulkPut([
        { key: 'seedVersion', value: SEED_VERSION },
        { key: 'storeName', value: 'TOKO KELONTONG BAROKAH' },
        { key: 'storeAddress', value: 'Jl. Melati Raya No. 18, RT 02 / RW 05' },
        { key: 'storePhone', value: '0812-3456-7890' },
        { key: 'paperWidth', value: '58mm' },
        {
          key: 'receiptFooter',
          value: 'Terima kasih telah berbelanja di Toko Barokah!\nBarang yang sudah dibeli tidak dapat ditukar.',
        },
        { key: 'autoPrintReceipt', value: true },
      ])

      // 6. Sesi Kasir (Shift Kemarin Ditutup + Shift Hari Ini Aktif)
      const yesterdayOpen = nowISO(dateDaysAgo(1, 7, 30))
      const yesterdayClose = nowISO(dateDaysAgo(1, 21, 0))
      await db.cashSessions.add({
        openedAt: yesterdayOpen,
        openingCash: 250000,
        closedAt: yesterdayClose,
        expectedCash: 920000,
        countedCash: 920000,
        difference: 0,
        note: 'Shift Kemarin (Sesuai)',
        status: 'closed',
      })

      const todayOpen = nowISO(dateDaysAgo(0, 7, 30))
      const sessionId = (await db.cashSessions.add({
        openedAt: todayOpen,
        openingCash: 300000,
        note: 'Shift Pagi Kasir Utama',
        status: 'open',
      })) as number

      await db.cashLedger.add({
        date: todayOpen,
        type: 'opening',
        amount: 300000,
        sessionId,
        note: 'Modal kas awal laci kasir',
      })

      // Counter dokumen per tanggal
      const docSeq = new Map<string, number>()
      const nextNo = (prefix: string, when: Date) => {
        const key = `${prefix}-${dayKey(when)}`
        const seq = (docSeq.get(key) ?? 0) + 1
        docSeq.set(key, seq)
        return `${key}-${String(seq).padStart(4, '0')}`
      }

      // Helper: Catat Pembelian dari Supplier (menambah stok + mutasi + hutang supplier)
      const addPurchase = async (opts: {
        daysAgo: number
        hour?: number
        supplierId: number
        paidRatio?: number
        note?: string
        lines: { product: string; unit: string; qty: number; unitCost: number }[]
      }) => {
        const when = dateDaysAgo(opts.daysAgo, opts.hour ?? 9, 15)
        const iso = nowISO(when)
        const refNo = nextNo('PO', when)

        const builtLines = opts.lines.map((l) => {
          const prod = productMap.get(l.product)!
          const unit = prod.units.get(l.unit)!
          const qtyBase = roundQty(l.qty * unit.conversion)
          const subtotal = Math.round(l.qty * l.unitCost)
          return { prod, unit, qty: l.qty, qtyBase, unitCost: l.unitCost, subtotal }
        })

        const total = builtLines.reduce((s, l) => s + l.subtotal, 0)
        const ratio = opts.paidRatio ?? 1
        const paidAmount = Math.round((total * ratio) / 1000) * 1000
        const debtRemaining = Math.max(0, total - paidAmount)

        const purchaseId = (await db.purchases.add({
          refNo,
          date: iso,
          supplierId: opts.supplierId,
          total,
          paidAmount,
          debtRemaining,
          note: opts.note,
          status: 'completed',
        })) as number

        for (const l of builtLines) {
          await db.purchaseItems.add({
            purchaseId,
            productId: l.prod.id,
            productUnitId: l.unit.id,
            productName: l.prod.name,
            unitName: l.unit.name,
            conversion: l.unit.conversion,
            qty: l.qty,
            qtyBase: l.qtyBase,
            unitCost: l.unitCost,
            costPerBase: l.unitCost / l.unit.conversion,
            subtotal: l.subtotal,
          })

          l.prod.stock = roundQty(l.prod.stock + l.qtyBase)
          await db.products.update(l.prod.id, { stock: l.prod.stock, updatedAt: iso })
          await db.stockMovements.add({
            productId: l.prod.id,
            date: iso,
            type: 'purchase',
            qtyBase: l.qtyBase,
            stockAfter: l.prod.stock,
            costPerBase: l.prod.cost,
            refType: 'purchase',
            refId: purchaseId,
            note: `Pembelian ${refNo}`,
          })
        }

        if (debtRemaining > 0) {
          supplierBalances.set(
            opts.supplierId,
            (supplierBalances.get(opts.supplierId) ?? 0) + debtRemaining,
          )
        }
      }

      // Helper: Catat Penjualan (mengurangi stok + mutasi + kas/bon)
      const addSale = async (opts: {
        daysAgo: number
        hour?: number
        minute?: number
        customerId?: number
        tier?: PriceTier
        discount?: number
        paymentMethod?: PaymentMethod
        unpaidDebt?: number
        note?: string
        lines: { product: string; unit: string; qty: number }[]
      }) => {
        const when = dateDaysAgo(opts.daysAgo, opts.hour ?? 11, opts.minute ?? 20)
        const iso = nowISO(when)
        const invoiceNo = nextNo('INV', when)
        const tier = opts.tier ?? 'retail'

        const builtLines = opts.lines.map((l) => {
          const prod = productMap.get(l.product)!
          const unit = prod.units.get(l.unit)!
          const qtyBase = roundQty(l.qty * unit.conversion)
          const unitPrice =
            tier === 'wholesale'
              ? (unit.wholesale ?? unit.semi ?? unit.retail)
              : tier === 'semi'
                ? (unit.semi ?? unit.retail)
                : unit.retail
          const subtotal = Math.round(l.qty * unitPrice)
          const lineCogs = Math.round(qtyBase * prod.cost)
          const profit = subtotal - lineCogs
          return {
            prod,
            unit,
            qty: l.qty,
            qtyBase,
            listPrice: unitPrice,
            price: unitPrice,
            subtotal,
            lineCogs,
            profit,
          }
        })

        const subtotal = builtLines.reduce((s, l) => s + l.subtotal, 0)
        const discount = opts.discount ?? 0
        const total = Math.max(0, subtotal - discount)
        const cogs = builtLines.reduce((s, l) => s + l.lineCogs, 0)
        const profit = total - cogs

        const debtAmount = opts.unpaidDebt ?? 0
        const paidAmount = Math.max(0, total - debtAmount)
        const paymentMethod = opts.paymentMethod ?? 'cash'

        const saleId = (await db.sales.add({
          invoiceNo,
          date: iso,
          customerId: opts.customerId,
          priceTier: tier,
          subtotal,
          discount,
          total,
          paidAmount,
          cashReceived: paidAmount,
          changeGiven: 0,
          debtAmount,
          debtRemaining: debtAmount,
          paymentMethod,
          cogs,
          profit,
          note: opts.note,
          status: 'completed',
          sessionId: opts.daysAgo === 0 ? sessionId : undefined,
        })) as number

        for (const l of builtLines) {
          await db.saleItems.add({
            saleId,
            productId: l.prod.id,
            productUnitId: l.unit.id,
            productName: l.prod.name,
            unitName: l.unit.name,
            conversion: l.unit.conversion,
            qty: l.qty,
            qtyBase: l.qtyBase,
            listPrice: l.listPrice,
            price: l.price,
            isCustomPrice: false,
            costPerBase: l.prod.cost,
            subtotal: l.subtotal,
            profit: l.profit,
          })

          l.prod.stock = roundQty(l.prod.stock - l.qtyBase)
          await db.products.update(l.prod.id, { stock: l.prod.stock, updatedAt: iso })
          await db.stockMovements.add({
            productId: l.prod.id,
            date: iso,
            type: 'sale',
            qtyBase: -l.qtyBase,
            stockAfter: l.prod.stock,
            costPerBase: l.prod.cost,
            refType: 'sale',
            refId: saleId,
            note: `Penjualan ${invoiceNo}`,
          })
        }

        if (paidAmount > 0 && paymentMethod === 'cash') {
          await db.cashLedger.add({
            date: iso,
            type: 'sale',
            amount: paidAmount,
            refType: 'sale',
            refId: saleId,
            sessionId: opts.daysAgo === 0 ? sessionId : undefined,
            note: `Penjualan tunai ${invoiceNo}`,
          })
        }

        if (debtAmount > 0 && opts.customerId) {
          customerBalances.set(
            opts.customerId,
            (customerBalances.get(opts.customerId) ?? 0) + debtAmount,
          )
        }
      }

      // Helper: Catat Retur Barang Kadaluarsa / Rusak (tanpa kas masuk)
      const addWriteOff = async (opts: {
        daysAgo: number
        hour?: number
        reason: WriteOffReason
        note: string
        lines: { product: string; qtyBase: number }[]
      }) => {
        const when = dateDaysAgo(opts.daysAgo, opts.hour ?? 16, 0)
        const iso = nowISO(when)
        const docNo = nextNo('RTR', when)

        const built = opts.lines.map((l) => {
          const prod = productMap.get(l.product)!
          const loss = Math.round(l.qtyBase * prod.cost)
          return { prod, qtyBase: l.qtyBase, loss }
        })
        const totalLoss = built.reduce((s, l) => s + l.loss, 0)

        const writeOffId = (await db.stockWriteOffs.add({
          docNo,
          date: iso,
          reason: opts.reason,
          note: opts.note,
          totalLoss,
          status: 'completed',
        })) as number

        for (const l of built) {
          await db.stockWriteOffItems.add({
            writeOffId,
            productId: l.prod.id,
            productName: l.prod.name,
            baseUnit: l.prod.baseUnit,
            qtyBase: l.qtyBase,
            costPerBase: l.prod.cost,
            loss: l.loss,
          })

          l.prod.stock = roundQty(l.prod.stock - l.qtyBase)
          await db.products.update(l.prod.id, { stock: l.prod.stock, updatedAt: iso })
          await db.stockMovements.add({
            productId: l.prod.id,
            date: iso,
            type: 'write_off',
            qtyBase: -l.qtyBase,
            stockAfter: l.prod.stock,
            costPerBase: l.prod.cost,
            refType: 'write_off',
            refId: writeOffId,
            note: `Retur ${WRITE_OFF_REASON_LABELS[opts.reason]} (${docNo})`,
          })
        }
      }

      // =========================================================================
      // 7. SIMULASI 8 FAKTUR PEMBELIAN DARI 4 SUPPLIER (12 HARI TERAKHIR)
      // =========================================================================
      await addPurchase({
        daysAgo: 12,
        supplierId: supMakmur,
        paidRatio: 1,
        note: 'Kulakan awal sembako beras & gula',
        lines: [
          { product: 'Beras Rojolele Super 5 kg', unit: 'karung', qty: 10, unitCost: 65000 },
          { product: 'Gula Pasir Kristal Putih (Gulaku)', unit: 'karung 50 kg', qty: 1, unitCost: 750000 },
        ],
      })

      await addPurchase({
        daysAgo: 10,
        supplierId: supIndomarco,
        paidRatio: 1,
        note: 'Restock mie instan & bumbu',
        lines: [
          { product: 'Indomie Goreng Spesial 85g', unit: 'dus (40)', qty: 5, unitCost: 116000 },
          { product: 'Indomie Kuah Kari Ayam 72g', unit: 'dus (40)', qty: 3, unitCost: 114000 },
          { product: 'Kecap Manis Bango 520 ml Refill', unit: 'pouch', qty: 12, unitCost: 20500 },
        ],
      })

      await addPurchase({
        daysAgo: 8,
        supplierId: supMinuman,
        paidRatio: 1,
        note: 'Pengadaan kopi, teh & air mineral',
        lines: [
          { product: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', qty: 15, unitCost: 12500 },
          { product: 'Le Minerale 600 ml', unit: 'dus (24)', qty: 3, unitCost: 60000 },
          { product: 'Teh Pucuk Harum 350 ml', unit: 'dus (24)', qty: 2, unitCost: 62400 },
        ],
      })

      await addPurchase({
        daysAgo: 6,
        supplierId: supSurya,
        paidRatio: 1,
        note: 'Belanja rokok & sabun harian',
        lines: [
          { product: 'Sampoerna A Mild 16', unit: 'slop (10)', qty: 2, unitCost: 318000 },
          { product: 'Djarum Super 12', unit: 'slop (10)', qty: 2, unitCost: 220000 },
          { product: 'Sunlight Jeruk Nipis 650 ml', unit: 'pouch', qty: 10, unitCost: 12500 },
        ],
      })

      await addPurchase({
        daysAgo: 5,
        supplierId: supMakmur,
        paidRatio: 0.4, // Tempo sebagian (hutang aktif)
        note: 'Faktur tempo minyak goreng & beras',
        lines: [
          { product: 'Beras Ramos Setra 10 kg', unit: 'karung', qty: 8, unitCost: 128000 },
          { product: 'Minyak Goreng Bimoli 1 L', unit: 'dus (12)', qty: 3, unitCost: 192000 },
        ],
      })

      await addPurchase({
        daysAgo: 3,
        supplierId: supIndomarco,
        paidRatio: 1,
        note: 'Tambahan stok Indomie & Mie Sedaap',
        lines: [
          { product: 'Indomie Goreng Spesial 85g', unit: 'dus (40)', qty: 4, unitCost: 116000 },
          { product: 'Mie Sedaap Goreng 90g', unit: 'dus (40)', qty: 2, unitCost: 114000 },
        ],
      })

      await addPurchase({
        daysAgo: 2,
        supplierId: supMinuman,
        paidRatio: 0.35, // Tempo sebagian (hutang aktif)
        note: 'Order susu UHT, roti & minuman dingin',
        lines: [
          { product: 'Susu UHT Ultra Milk Coklat 250 ml', unit: 'dus (24)', qty: 2, unitCost: 134400 },
          { product: 'Teh Botol Sosro 450 ml', unit: 'krat (24)', qty: 2, unitCost: 91200 },
          { product: 'Luwak White Koffie Original', unit: 'renteng (10)', qty: 10, unitCost: 12500 },
        ],
      })

      await addPurchase({
        daysAgo: 1,
        supplierId: supSurya,
        paidRatio: 1,
        note: 'Restock deterjen & rokok cepat laku',
        lines: [
          { product: 'Deterjen Rinso Anti Noda 770 g', unit: 'bks', qty: 12, unitCost: 17500 },
          { product: 'Sampoerna A Mild 16', unit: 'slop (10)', qty: 1, unitCost: 318000 },
        ],
      })

      // =========================================================================
      // 8. SIMULASI PENJUALAN HARIAN (10 HARI TERAKHIR s.d. HARI INI)
      // =========================================================================
      // 9 hari lalu
      await addSale({
        daysAgo: 9,
        hour: 9,
        customerId: custBuRatna,
        tier: 'wholesale',
        paymentMethod: 'transfer',
        lines: [
          { product: 'Beras Rojolele Super 5 kg', unit: 'karung', qty: 3 },
          { product: 'Minyak Goreng Bimoli 1 L', unit: 'dus (12)', qty: 1 },
          { product: 'Gula Pasir Kristal Putih (Gulaku)', unit: 'kg', qty: 5 },
        ],
      })
      await addSale({
        daysAgo: 9,
        hour: 15,
        lines: [
          { product: 'Indomie Goreng Spesial 85g', unit: 'pcs', qty: 10 },
          { product: 'Telur Ayam Negeri Fresh', unit: 'kg', qty: 2 },
        ],
      })

      // 8 hari lalu
      await addSale({
        daysAgo: 8,
        hour: 10,
        customerId: custPakJoko,
        tier: 'wholesale',
        lines: [
          { product: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', qty: 8 },
          { product: 'Luwak White Koffie Original', unit: 'renteng (10)', qty: 6 },
          { product: 'Gula Pasir Kristal Putih (Gulaku)', unit: 'kg', qty: 6 },
          { product: 'Indomie Goreng Spesial 85g', unit: 'dus (40)', qty: 1 },
        ],
      })
      await addSale({
        daysAgo: 8,
        hour: 17,
        customerId: custMbakDewi,
        paymentMethod: 'qris',
        lines: [
          { product: 'Susu UHT Ultra Milk Coklat 250 ml', unit: 'kotak', qty: 4 },
          { product: 'Roti Tawar Sari Roti Kupas', unit: 'bks', qty: 2 },
          { product: 'Biskuit Roma Kelapa 300g', unit: 'bks', qty: 2 },
        ],
      })

      // 7 hari lalu
      await addSale({
        daysAgo: 7,
        hour: 11,
        customerId: custMasHendra,
        tier: 'semi',
        lines: [
          { product: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', qty: 5 },
          { product: 'Teh Pucuk Harum 350 ml', unit: 'dus (24)', qty: 1 },
          { product: 'Indomie Kuah Kari Ayam 72g', unit: 'pcs', qty: 20 },
          { product: 'Gula Pasir Kristal Putih (Gulaku)', unit: 'kg', qty: 4 },
        ],
      })

      // 6 hari lalu
      await addSale({
        daysAgo: 6,
        hour: 9,
        customerId: custBuRatna,
        tier: 'wholesale',
        paymentMethod: 'transfer',
        lines: [
          { product: 'Beras Ramos Setra 10 kg', unit: 'karung', qty: 2 },
          { product: 'Telur Ayam Negeri Fresh', unit: 'tray (15 kg)', qty: 1 },
          { product: 'Tepung Terigu Segitiga Biru 1 kg', unit: 'dus (12 kg)', qty: 1 },
          { product: 'Kecap Manis Bango 520 ml Refill', unit: 'pouch', qty: 4 },
        ],
      })
      await addSale({
        daysAgo: 6,
        hour: 14,
        customerId: custBuSri,
        lines: [
          { product: 'Minyak Goreng Filma 2 L', unit: 'pouch', qty: 2 },
          { product: 'Sabun Mandi Lifebuoy Total 10 85g', unit: 'pcs', qty: 5 },
          { product: 'Pasta Gigi Pepsodent 190 g', unit: 'pcs', qty: 2 },
        ],
      })

      // 5 hari lalu
      await addSale({
        daysAgo: 5,
        hour: 10,
        customerId: custPakJoko,
        tier: 'wholesale',
        lines: [
          { product: 'Indomie Goreng Spesial 85g', unit: 'dus (40)', qty: 1 },
          { product: 'NutriSari Jeruk Manis', unit: 'renteng (10)', qty: 3 },
          { product: 'NutriSari Mangga', unit: 'renteng (10)', qty: 2 },
          { product: 'Susu Kental Manis Frisian Flag Putih 370g', unit: 'kaleng', qty: 4 },
        ],
      })
      await addSale({
        daysAgo: 5,
        hour: 19,
        lines: [
          { product: 'Sampoerna A Mild 16', unit: 'bks', qty: 3 },
          { product: 'Le Minerale 600 ml', unit: 'btl', qty: 6 },
        ],
      })

      // 4 hari lalu
      await addSale({
        daysAgo: 4,
        hour: 9,
        customerId: custMasHendra,
        tier: 'semi',
        paymentMethod: 'qris',
        lines: [
          { product: 'Mie Sedaap Goreng 90g', unit: 'dus (40)', qty: 1 },
          { product: 'Gula Pasir Kristal Putih (Gulaku)', unit: 'kg', qty: 5 },
          { product: 'Teh Botol Sosro 450 ml', unit: 'krat (24)', qty: 1 },
        ],
      })
      await addSale({
        daysAgo: 4,
        hour: 16,
        customerId: custPakBambang,
        lines: [
          { product: 'Djarum Super 12', unit: 'bks', qty: 5 },
          { product: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', qty: 2 },
        ],
      })

      // 3 hari lalu
      await addSale({
        daysAgo: 3,
        hour: 10,
        customerId: custBuRatna,
        tier: 'wholesale',
        lines: [
          { product: 'Beras Rojolele Super 5 kg', unit: 'karung', qty: 4 },
          { product: 'Minyak Goreng Filma 2 L', unit: 'dus (6)', qty: 1 },
          { product: 'Masako Rasa Ayam 100 g', unit: 'renteng (10)', qty: 2 },
        ],
      })
      await addSale({
        daysAgo: 3,
        hour: 18,
        customerId: custMbakDewi,
        unpaidDebt: 45000,
        note: 'Bon belanja camilan kos Mbak Dewi',
        lines: [
          { product: 'Roti Tawar Sari Roti Kupas', unit: 'bks', qty: 2 },
          { product: 'Susu UHT Ultra Milk Coklat 250 ml', unit: 'kotak', qty: 5 },
          { product: 'Indomie Goreng Spesial 85g', unit: 'pcs', qty: 6 },
        ],
      })

      // 2 hari lalu
      await addSale({
        daysAgo: 2,
        hour: 11,
        customerId: custPakJoko,
        tier: 'wholesale',
        unpaidDebt: 450000,
        note: 'Bon stok warkop Pak Joko',
        lines: [
          { product: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', qty: 12 },
          { product: 'Luwak White Koffie Original', unit: 'renteng (10)', qty: 10 },
          { product: 'Beras Rojolele Super 5 kg', unit: 'karung', qty: 1 },
          { product: 'Indomie Goreng Spesial 85g', unit: 'dus (40)', qty: 1 },
        ],
      })
      await addSale({
        daysAgo: 2,
        hour: 15,
        lines: [
          { product: 'Deterjen Rinso Anti Noda 770 g', unit: 'bks', qty: 3 },
          { product: 'Sunlight Jeruk Nipis 650 ml', unit: 'pouch', qty: 3 },
          { product: 'Telur Ayam Negeri Fresh', unit: 'kg', qty: 3 },
        ],
      })

      // 1 hari lalu (Kemarin)
      await addSale({
        daysAgo: 1,
        hour: 9,
        customerId: custMasHendra,
        tier: 'semi',
        lines: [
          { product: 'Indomie Goreng Spesial 85g', unit: 'dus (40)', qty: 1 },
          { product: 'Telur Ayam Negeri Fresh', unit: 'kg', qty: 5 },
          { product: 'Susu Kental Manis Frisian Flag Putih 370g', unit: 'kaleng', qty: 4 },
        ],
      })
      await addSale({
        daysAgo: 1,
        hour: 14,
        customerId: custPakBambang,
        unpaidDebt: 280000,
        note: 'Bon rokok & kopi bengkel (sisa limit tinggal Rp 20.000)',
        lines: [
          { product: 'Sampoerna A Mild 16', unit: 'bks', qty: 5 },
          { product: 'Djarum Super 12', unit: 'bks', qty: 4 },
          { product: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', qty: 1 },
        ],
      })
      await addSale({
        daysAgo: 1,
        hour: 19,
        customerId: custBuSri,
        discount: 1000,
        unpaidDebt: 85000,
        note: 'Bon belanja harian Bu Sri',
        lines: [
          { product: 'Gula Pasir Kristal Putih (Gulaku)', unit: 'kg', qty: 2 },
          { product: 'Indomie Goreng Spesial 85g', unit: 'pcs', qty: 10 },
          { product: 'Sunlight Jeruk Nipis 650 ml', unit: 'pouch', qty: 1 },
        ],
      })

      // HARI INI (3 Transaksi Aktif)
      await addSale({
        daysAgo: 0,
        hour: 8,
        minute: 45,
        customerId: custBuRatna,
        tier: 'wholesale',
        paymentMethod: 'cash',
        lines: [
          { product: 'Beras Rojolele Super 5 kg', unit: 'karung', qty: 2 },
          { product: 'Minyak Goreng Bimoli 1 L', unit: 'pouch', qty: 6 },
          { product: 'Telur Ayam Negeri Fresh', unit: 'kg', qty: 4 },
          { product: 'Kecap Manis Bango 520 ml Refill', unit: 'pouch', qty: 2 },
        ],
      })

      await addSale({
        daysAgo: 0,
        hour: 10,
        minute: 15,
        customerId: custPakJoko,
        tier: 'semi',
        paymentMethod: 'qris',
        lines: [
          { product: 'Indomie Goreng Spesial 85g', unit: 'pcs', qty: 20 },
          { product: 'Kopi Kapal Api Special Mix', unit: 'renteng (10)', qty: 3 },
          { product: 'Teh Botol Sosro 450 ml', unit: 'btl', qty: 6 },
        ],
      })

      await addSale({
        daysAgo: 0,
        hour: 11,
        minute: 30,
        paymentMethod: 'cash',
        lines: [
          { product: 'Minyak Goreng Filma 2 L', unit: 'pouch', qty: 3 },
          { product: 'Roti Tawar Sari Roti Kupas', unit: 'bks', qty: 2 },
          { product: 'Le Minerale 600 ml', unit: 'btl', qty: 4 },
        ],
      })

      // =========================================================================
      // 9. SIMULASI 3 DOKUMEN RETUR / BARANG KADALUARSA & RUSAK
      // =========================================================================
      await addWriteOff({
        daysAgo: 6,
        reason: 'expired',
        note: 'Minuman & biskuit melewati batas tanggal baik konsumsi rak depan',
        lines: [
          { product: 'Teh Botol Sosro 450 ml', qtyBase: 3 },
          { product: 'Biskuit Roma Kelapa 300g', qtyBase: 2 },
        ],
      })

      await addWriteOff({
        daysAgo: 3,
        reason: 'damaged',
        note: 'Kemasan pouch minyak bocor & telur retak saat bongkar muat',
        lines: [
          { product: 'Minyak Goreng Bimoli 1 L', qtyBase: 2 },
          { product: 'Telur Ayam Negeri Fresh', qtyBase: 1.5 },
        ],
      })

      await addWriteOff({
        daysAgo: 0,
        hour: 9,
        reason: 'expired',
        note: 'Roti tawar & susu UHT kadaluarsa dikeluarkan dari etalase pagi ini',
        lines: [
          { product: 'Roti Tawar Sari Roti Kupas', qtyBase: 3 },
          { product: 'Susu UHT Ultra Milk Coklat 250 ml', qtyBase: 4 },
        ],
      })

      // =========================================================================
      // 10. SIMULASI STOK OPNAME FISIK (4 HARI LALU)
      // =========================================================================
      const opnameDate = nowISO(dateDaysAgo(4, 20, 0))
      const opnameId = (await db.stockOpnames.add({
        date: opnameDate,
        note: 'Pengecekan rutin etalase minuman & sembako mingguan',
      })) as number

      const opnameTargets = [
        { name: 'Le Minerale 600 ml', diff: 0 },
        { name: 'Teh Pucuk Harum 350 ml', diff: 0 },
        { name: 'Kopi Kapal Api Special Mix', diff: 0 },
      ]
      for (const t of opnameTargets) {
        const prod = productMap.get(t.name)!
        await db.stockOpnameItems.add({
          opnameId,
          productId: prod.id,
          systemQty: prod.stock,
          actualQty: prod.stock + t.diff,
          diff: t.diff,
          costPerBase: prod.cost,
        })
      }

      // =========================================================================
      // 11. SIMULASI BIAYA OPERASIONAL TOKO (EXPENSES)
      // =========================================================================
      const demoExpenses = [
        {
          daysAgo: 8,
          category: 'Listrik & Air',
          amount: 150000,
          note: 'Token listrik PLN etalase & chiller minuman',
        },
        {
          daysAgo: 5,
          category: 'Perlengkapan Toko',
          amount: 45000,
          note: 'Kresek belanja ukuran kecil/sedang & kertas thermal 58mm',
        },
        {
          daysAgo: 2,
          category: 'Transport & Bongkar',
          amount: 35000,
          note: 'Bensin motor angkut barang & upah bongkar beras',
        },
        {
          daysAgo: 0,
          category: 'Operasional Harian',
          amount: 25000,
          note: 'Isi ulang air galon toko & kebersihan pagi',
        },
      ]

      for (const exp of demoExpenses) {
        const iso = nowISO(dateDaysAgo(exp.daysAgo, 13, 0))
        const expId = (await db.expenses.add({
          date: iso,
          category: exp.category,
          amount: exp.amount,
          note: exp.note,
        })) as number

        await db.cashLedger.add({
          date: iso,
          type: 'expense',
          amount: -exp.amount,
          refType: 'expense',
          refId: expId,
          sessionId: exp.daysAgo === 0 ? sessionId : undefined,
          note: `${exp.category}: ${exp.note}`,
        })
      }

      // =========================================================================
      // 12. SINKRONISASI SALDO BON PELANGGAN, HUTANG SUPPLIER, DAN COUNTER
      // =========================================================================
      for (const [custId, bal] of customerBalances) {
        await db.customers.update(custId, { balance: bal })
      }
      for (const [supId, bal] of supplierBalances) {
        await db.suppliers.update(supId, { balance: bal })
      }
      for (const [key, value] of docSeq) {
        await db.counters.put({ key, value })
      }
    },
  )

  return true
}
