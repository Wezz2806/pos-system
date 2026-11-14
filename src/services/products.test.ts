import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import { buildInternalBarcode, ean13CheckDigit, isValidEan13, labelBarcodeFormat, normalizeBarcode } from '../domain/barcode'
import { parseCsv, parseProductCsv } from '../domain/csv'
import { emptyProductForm, emptyUnit, validateProductForm, type ProductForm } from '../domain/productForm'
import {
  addCategory,
  assignProductToGroup,
  deleteCategory,
  deleteProductGroup,
  findByBarcode,
  generateInternalBarcode,
  importProducts,
  loadProductForm,
  ProductError,
  removeProductFromGroup,
  saveProduct,
  saveProductGroup,
  saveProductGroupWithVariants,
} from './products'

function form(overrides: Partial<ProductForm> = {}): ProductForm {
  const base = { ...emptyUnit(true), name: 'pcs', priceRetail: 3500, priceSemi: 3300, priceWholesale: 3150, barcodes: ['111'] }
  const dus = { ...emptyUnit(false), name: 'dus', conversion: 40, priceRetail: 135000, barcodes: ['222'] }
  return {
    ...emptyProductForm(),
    name: 'Indomie',
    costPrice: 2900,
    stock: 100,
    minStock: 20,
    units: [base, dus],
    ...overrides,
  }
}

describe('barcode', () => {
  it('check digit EAN-13', () => {
    expect(ean13CheckDigit('400638133393')).toBe(1) // 4006381333931
    expect(isValidEan13('4006381333931')).toBe(true)
    expect(isValidEan13('4006381333932')).toBe(false)
    expect(isValidEan13('123')).toBe(false)
  })
  it('barcode internal valid dan unik per urutan', () => {
    const a = buildInternalBarcode(1)
    const b = buildInternalBarcode(2)
    expect(a).toHaveLength(13)
    expect(a.startsWith('2')).toBe(true)
    expect(isValidEan13(a)).toBe(true)
    expect(a).not.toBe(b)
  })
  it('format label', () => {
    expect(labelBarcodeFormat('4006381333931')).toBe('EAN13')
    expect(labelBarcodeFormat('ABC-123')).toBe('CODE128')
  })
  it('normalisasi hasil scan', () => {
    expect(normalizeBarcode(' 123 456\n')).toBe('123456')
  })
})

describe('validateProductForm', () => {
  it('form valid', () => {
    expect(validateProductForm(form()).errors).toEqual([])
  })
  it('nama kosong dan harga satuan kosong', () => {
    const r = validateProductForm(form({ name: ' ', units: [{ ...emptyUnit(true), priceRetail: 0 }] }))
    expect(r.errors.length).toBe(2)
  })
  it('wajib tepat satu satuan dasar dengan konversi 1', () => {
    const f = form()
    f.units[1].isBase = true
    expect(validateProductForm(f).errors.join()).toContain('tepat satu satuan dasar')
    const g = form()
    g.units[0].conversion = 2
    expect(validateProductForm(g).errors.join()).toContain('Konversi satuan dasar')
  })
  it('nama satuan dan barcode ganda ditolak', () => {
    const f = form()
    f.units[1].name = 'PCS'
    f.units[1].barcodes = ['111']
    const msg = validateProductForm(f).errors.join()
    expect(msg).toContain('dipakai dua kali')
  })
  it('peringatan harga di bawah modal dan urutan harga', () => {
    const f = form({ costPrice: 4000 })
    f.units[0].priceSemi = 3600
    const w = validateProductForm(f).warnings.join()
    expect(w).toContain('di bawah harga modal')
    expect(w).toContain('semi grosir')
  })
  it('konversi pecahan hanya untuk barang curah', () => {
    const f = form()
    f.units[1].conversion = 2.5
    expect(validateProductForm(f).errors.join()).toContain('bilangan bulat')
    f.allowDecimal = true
    expect(validateProductForm(f).errors).toEqual([])
  })
})

describe('csv', () => {
  it('parse kutip dan pemisah titik koma', () => {
    expect(parseCsv('a;b\n"x;y";2\n')).toEqual([
      ['a', 'b'],
      ['x;y', '2'],
    ])
    expect(parseCsv('a,b\n"he said ""hi""",2')[1][0]).toBe('he said "hi"')
  })
  it('parse produk dengan kolom alias dan angka gaya Indonesia', () => {
    const csv = 'Nama;Kategori;Satuan;Modal;Harga Satuan;Stok\nKopi;Minuman;pcs;1.250;1.500;200\n'
    const r = parseProductCsv(csv)
    expect(r.errors).toEqual([])
    expect(r.rows[0]).toMatchObject({ name: 'Kopi', cost: 1250, priceRetail: 1500, stock: 200, unit: 'pcs' })
  })
  it('melaporkan baris bermasalah', () => {
    const r = parseProductCsv('nama,harga satuan\n,100\nGula,abc\nTeh,0\nOk,500\n')
    expect(r.rows.map((x) => x.name)).toEqual(['Ok'])
    expect(r.errors).toHaveLength(3)
  })
  it('kolom wajib tidak ada', () => {
    expect(parseProductCsv('foo,bar\n1,2').errors[0].message).toContain('wajib')
  })
})

let db: PosDB
let n = 0
beforeEach(() => {
  db = new PosDB(`products-test-${n++}`)
})

describe('saveProduct', () => {
  it('menyimpan produk baru lengkap dengan satuan, barcode, dan stok awal', async () => {
    const id = await saveProduct(db, form())
    const p = (await db.products.get(id))!
    expect(p.baseUnit).toBe('pcs')
    expect(p.stock).toBe(100)
    expect(await db.productUnits.where('productId').equals(id).count()).toBe(2)
    expect((await findByBarcode(db, '222'))?.unit.name).toBe('dus')
    const moves = await db.stockMovements.where('productId').equals(id).toArray()
    expect(moves).toHaveLength(1)
    expect(moves[0].type).toBe('initial')
  })

  it('tidak menyimpan harga semi/grosir yang 0', async () => {
    const f = form()
    f.units[0].priceSemi = 0
    f.units[0].priceWholesale = 0
    const id = await saveProduct(db, f)
    const unit = (await db.productUnits.where('productId').equals(id).toArray()).find((u) => u.isBase)!
    expect(unit.priceSemi).toBeUndefined()
    expect(unit.priceWholesale).toBeUndefined()
  })

  it('menolak barcode yang dipakai produk lain', async () => {
    await saveProduct(db, form())
    const other = form({ name: 'Produk Lain' })
    other.units[1].barcodes = []
    await expect(saveProduct(db, other)).rejects.toBeInstanceOf(ProductError)
    expect(await db.products.count()).toBe(1) // transaksi dibatalkan
  })

  it('mengubah produk: satuan dihapus, barcode diganti, koreksi stok tercatat', async () => {
    const id = await saveProduct(db, form())
    const loaded = (await loadProductForm(db, id))!
    expect(loaded.units).toHaveLength(2)

    loaded.units = [loaded.units[0]] // buang dus
    loaded.units[0].barcodes = ['999']
    loaded.stock = 90
    await saveProduct(db, loaded)

    expect(await db.productUnits.where('productId').equals(id).count()).toBe(1)
    expect(await findByBarcode(db, '111')).toBeUndefined()
    expect(await findByBarcode(db, '222')).toBeUndefined()
    expect((await findByBarcode(db, '999'))?.product.id).toBe(id)

    const moves = await db.stockMovements.where('productId').equals(id).toArray()
    expect(moves.map((m) => m.type)).toEqual(['initial', 'adjustment'])
    expect(moves[1].qtyBase).toBe(-10)
    // invarian: stok = jumlah ledger
    const p = (await db.products.get(id))!
    expect(moves.reduce((a, m) => a + m.qtyBase, 0)).toBe(p.stock)
  })

  it('produk sendiri boleh menyimpan ulang barcode miliknya', async () => {
    const id = await saveProduct(db, form())
    const loaded = (await loadProductForm(db, id))!
    await expect(saveProduct(db, loaded)).resolves.toBe(id)
  })

  it('validasi gagal -> ProductError', async () => {
    await expect(saveProduct(db, form({ name: '' }))).rejects.toBeInstanceOf(ProductError)
  })
})

describe('barcode internal', () => {
  it('menghasilkan barcode berurutan yang unik', async () => {
    const a = await generateInternalBarcode(db)
    const b = await generateInternalBarcode(db)
    expect(a).not.toBe(b)
    expect(isValidEan13(a)).toBe(true)
  })
  it('melewati barcode yang sudah terpakai', async () => {
    const taken = buildInternalBarcode(1)
    const f = form()
    f.units[0].barcodes = [taken]
    f.units[1].barcodes = []
    await saveProduct(db, f)
    expect(await generateInternalBarcode(db)).toBe(buildInternalBarcode(2))
  })
})

describe('kategori', () => {
  it('tidak membuat kategori ganda (tak peka huruf besar)', async () => {
    const a = await addCategory(db, 'Sembako')
    expect(await addCategory(db, '  sembako ')).toBe(a)
    expect(await db.categories.count()).toBe(1)
  })
  it('kategori yang dipakai tidak bisa dihapus', async () => {
    const c = await addCategory(db, 'Minuman')
    await saveProduct(db, form({ categoryId: c }))
    await expect(deleteCategory(db, c)).rejects.toBeInstanceOf(ProductError)
    const empty = await addCategory(db, 'Kosong')
    await deleteCategory(db, empty)
    expect(await db.categories.get(empty)).toBeUndefined()
  })
})

describe('importProducts', () => {
  it('membuat produk, kategori, barcode, dan stok awal; melewati duplikat', async () => {
    await saveProduct(db, form({ name: 'Sudah Ada' }))
    const parsed = parseProductCsv(
      [
        'nama,kategori,satuan,modal,harga satuan,stok,barcode',
        'Gula,Sembako,kg,15500,18000,35,',
        'Kopi,Minuman,pcs,1250,1500,200,555',
        'sudah ada,Minuman,pcs,1,2,3,',
        'Teh,Minuman,pcs,1000,1500,10,555',
      ].join('\n'),
    )
    const r = await importProducts(db, parsed.rows)
    expect(r.created).toBe(2)
    expect(r.skipped.map((s) => s.name)).toEqual(['sudah ada', 'Teh'])
    expect((await findByBarcode(db, '555'))?.product.name).toBe('Kopi')
    const gula = (await db.products.where('name').equals('Gula').first())!
    expect(gula.allowDecimal).toBe(true)
    expect(await db.categories.count()).toBe(2)
  })
})

describe('grup varian produk', () => {
  it('menyimpan dan mengubah data grup produk', async () => {
    const groupId = await saveProductGroup(db, { name: 'NutriSari' })
    expect(groupId).toBeGreaterThan(0)

    const group = await db.productGroups.get(groupId)
    expect(group?.name).toBe('NutriSari')
    expect(group?.active).toBe(true)

    // Update grup
    await saveProductGroup(db, { id: groupId, name: 'NutriSari Nusantara', note: 'Varian lokal' })
    const updated = await db.productGroups.get(groupId)
    expect(updated?.name).toBe('NutriSari Nusantara')
    expect(updated?.note).toBe('Varian lokal')
  })

  it('menolak nama grup kosong atau duplikat', async () => {
    await expect(saveProductGroup(db, { name: '   ' })).rejects.toBeInstanceOf(ProductError)
    await saveProductGroup(db, { name: 'Kopi Kapal Api' })
    await expect(saveProductGroup(db, { name: 'kopi kapal api' })).rejects.toBeInstanceOf(ProductError)
  })

  it('memasukkan dan melepas produk dari grup', async () => {
    const groupId = await saveProductGroup(db, { name: 'NutriSari' })
    const productId = await saveProduct(db, form({ name: 'NutriSari Jeruk Manis' }))

    await assignProductToGroup(db, productId, groupId, 'Jeruk Manis')
    const prodAssigned = await db.products.get(productId)
    expect(prodAssigned?.groupId).toBe(groupId)
    expect(prodAssigned?.variantName).toBe('Jeruk Manis')

    await removeProductFromGroup(db, productId)
    const prodRemoved = await db.products.get(productId)
    expect(prodRemoved?.groupId).toBeUndefined()
    expect(prodRemoved?.variantName).toBeUndefined()
  })

  it('menghapus grup melepaskan produk atau menonaktifkan', async () => {
    const groupId = await saveProductGroup(db, { name: 'Teh Celup' })
    const p1 = await saveProduct(
      db,
      form({
        name: 'Teh Celup Melati',
        units: [{ ...emptyUnit(true), name: 'pcs', priceRetail: 2000, barcodes: ['tc-1'] }],
      }),
    )
    const p2 = await saveProduct(
      db,
      form({
        name: 'Teh Celup Vanilla',
        units: [{ ...emptyUnit(true), name: 'pcs', priceRetail: 2000, barcodes: ['tc-2'] }],
      }),
    )
    await assignProductToGroup(db, p1, groupId, 'Melati')
    await assignProductToGroup(db, p2, groupId, 'Vanilla')

    // Hapus tanpa deleteMembers -> produk tetap ada tapi lepas dari grup
    await deleteProductGroup(db, groupId, false)
    expect(await db.productGroups.get(groupId)).toBeUndefined()
    expect((await db.products.get(p1))?.groupId).toBeUndefined()
    expect((await db.products.get(p2))?.groupId).toBeUndefined()

    // Buat grup baru dan tes deleteMembers = true
    const g2 = await saveProductGroup(db, { name: 'Susu UHT' })
    const p3 = await saveProduct(
      db,
      form({
        name: 'Susu Cokelat',
        units: [{ ...emptyUnit(true), name: 'pcs', priceRetail: 5000, barcodes: ['uht-1'] }],
      }),
    )
    await assignProductToGroup(db, p3, g2, 'Cokelat')
    await deleteProductGroup(db, g2, true)
    expect((await db.products.get(p3))?.active).toBe(false)
  })

  it('saveProductGroupWithVariants membuat grup dan varian lengkap sekaligus', async () => {
    const catId = await addCategory(db, 'Minuman Serbuk')

    const result = await saveProductGroupWithVariants(db, {
      groupName: 'NutriSari',
      categoryId: catId,
      baseUnit: 'sachet',
      unitsDefinition: [
        { name: 'sachet', conversion: 1, isBase: true },
        { name: 'renteng (10)', conversion: 10, isBase: false },
      ],
      variants: [
        {
          variantName: 'Jeruk Manis',
          stock: 50,
          costPrice: 1100,
          minStock: 10,
          barcodes: ['899123456001'],
          prices: [
            { unitName: 'sachet', priceRetail: 1500, priceSemi: 1400, priceWholesale: 1300 },
            { unitName: 'renteng (10)', priceRetail: 14000, priceSemi: 13500, priceWholesale: 12500 },
          ],
        },
        {
          variantName: 'Blewah',
          stock: 30,
          costPrice: 1100,
          minStock: 10,
          barcodes: ['899123456002'],
          prices: [
            { unitName: 'sachet', priceRetail: 1500, priceSemi: 1400, priceWholesale: 1300 },
            { unitName: 'renteng (10)', priceRetail: 14000, priceSemi: 13500, priceWholesale: 12500 },
          ],
        },
      ],
    })

    expect(result.groupId).toBeGreaterThan(0)
    expect(result.productIds).toHaveLength(2)

    // Cek produk pertama
    const p1 = await db.products.get(result.productIds[0])
    expect(p1?.name).toBe('NutriSari - Jeruk Manis')
    expect(p1?.variantName).toBe('Jeruk Manis')
    expect(p1?.groupId).toBe(result.groupId)
    expect(p1?.stock).toBe(50)

    // Cek satuan & barcode
    const units = await db.productUnits.where('productId').equals(result.productIds[0]).toArray()
    expect(units).toHaveLength(2)
    const sachetUnit = units.find((u) => u.name === 'sachet')
    expect(sachetUnit?.priceRetail).toBe(1500)
    expect(sachetUnit?.priceWholesale).toBe(1300)

    const bc = await findByBarcode(db, '899123456001')
    expect(bc?.product.id).toBe(result.productIds[0])
    expect(bc?.unit.name).toBe('sachet')

    // Cek mutasi stok awal
    const movement = await db.stockMovements.where('productId').equals(result.productIds[0]).first()
    expect(movement?.type).toBe('initial')
    expect(movement?.qtyBase).toBe(50)

    // Cek loadProductForm mempertahankan groupId dan variantName
    const formLoaded = await loadProductForm(db, result.productIds[0])
    expect(formLoaded?.groupId).toBe(result.groupId)
    expect(formLoaded?.variantName).toBe('Jeruk Manis')
  })

  it('saveProductGroupWithVariants mendukung produk varian curah (allowDecimal)', async () => {
    const catId = await addCategory(db, 'Beras')

    const result = await saveProductGroupWithVariants(db, {
      groupName: 'Beras Curah',
      categoryId: catId,
      baseUnit: 'kg',
      allowDecimal: true,
      unitsDefinition: [
        { name: 'kg', conversion: 1, isBase: true },
        { name: 'karung (25kg)', conversion: 25, isBase: false },
      ],
      variants: [
        {
          variantName: 'Pandan Wangi',
          stock: 125.5,
          costPrice: 14000,
          minStock: 25,
          barcodes: [],
          prices: [
            { unitName: 'kg', priceRetail: 16500 },
            { unitName: 'karung (25kg)', priceRetail: 400000 },
          ],
        },
        {
          variantName: 'Rojo Lele',
          stock: 75.25,
          costPrice: 13000,
          minStock: 20,
          barcodes: [],
          prices: [
            { unitName: 'kg', priceRetail: 15000 },
            { unitName: 'karung (25kg)', priceRetail: 365000 },
          ],
        },
      ],
    })

    expect(result.productIds).toHaveLength(2)
    const p1 = await db.products.get(result.productIds[0])
    expect(p1?.name).toBe('Beras Curah - Pandan Wangi')
    expect(p1?.allowDecimal).toBe(true)
    expect(p1?.stock).toBe(125.5)

    const p2 = await db.products.get(result.productIds[1])
    expect(p2?.name).toBe('Beras Curah - Rojo Lele')
    expect(p2?.allowDecimal).toBe(true)
    expect(p2?.stock).toBe(75.25)
  })
})
