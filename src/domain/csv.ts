/** Parser CSV sederhana: mendukung tanda kutip, pemisah koma atau titik koma. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  // Deteksi pemisah dari baris pertama
  const firstLine = src.split(/\r?\n/, 1)[0] ?? ''
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += c
    } else if (c === '"') {
      inQuotes = true
    } else if (c === delim) {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      rows.push(row)
      row = []
    } else field += c
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''))
}

export interface ImportRow {
  line: number
  name: string
  category: string
  unit: string
  cost: number
  priceRetail: number
  priceSemi: number
  priceWholesale: number
  stock: number
  minStock: number
  barcode: string
}

export interface ImportParseResult {
  rows: ImportRow[]
  errors: { line: number; message: string }[]
}

const HEADER_ALIASES: Record<keyof Omit<ImportRow, 'line'>, string[]> = {
  name: ['nama', 'nama produk', 'produk', 'name'],
  category: ['kategori', 'category'],
  unit: ['satuan', 'unit'],
  cost: ['modal', 'harga modal', 'hpp', 'cost'],
  priceRetail: ['harga satuan', 'harga_satuan', 'harga', 'harga jual', 'retail'],
  priceSemi: ['harga semi', 'harga_semi', 'semi grosir', 'semi'],
  priceWholesale: ['harga grosir', 'harga_grosir', 'grosir', 'wholesale'],
  stock: ['stok', 'stock'],
  minStock: ['stok min', 'stok_min', 'stok minimum', 'min stok', 'min'],
  barcode: ['barcode', 'kode', 'kode barcode'],
}

function toNumber(text: string): number {
  const t = text.trim()
  if (!t) return 0
  // "12.500" atau "12,5" -> bersihkan pemisah ribuan gaya Indonesia
  const cleaned = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.')
  const n = Number(cleaned.replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : NaN
}

/** Ubah isi CSV menjadi baris produk. Satu baris = satu produk dengan satu satuan dasar. */
export function parseProductCsv(text: string): ImportParseResult {
  const table = parseCsv(text)
  const errors: { line: number; message: string }[] = []
  if (table.length < 2) {
    return { rows: [], errors: [{ line: 1, message: 'File kosong atau tidak ada baris data.' }] }
  }

  const header = table[0].map((h) => h.trim().toLowerCase())
  const colIndex = new Map<keyof Omit<ImportRow, 'line'>, number>()
  for (const field of Object.keys(HEADER_ALIASES) as (keyof Omit<ImportRow, 'line'>)[]) {
    const idx = header.findIndex((h) => HEADER_ALIASES[field].includes(h))
    if (idx >= 0) colIndex.set(field, idx)
  }
  if (!colIndex.has('name') || !colIndex.has('priceRetail')) {
    return {
      rows: [],
      errors: [{ line: 1, message: 'Kolom "nama" dan "harga satuan" wajib ada di baris judul.' }],
    }
  }

  const rows: ImportRow[] = []
  for (let i = 1; i < table.length; i++) {
    const line = i + 1
    const cell = (f: keyof Omit<ImportRow, 'line'>) => {
      const idx = colIndex.get(f)
      return idx === undefined ? '' : (table[i][idx] ?? '').trim()
    }
    const name = cell('name')
    if (!name) {
      errors.push({ line, message: 'Nama produk kosong.' })
      continue
    }
    const nums = {
      cost: toNumber(cell('cost')),
      priceRetail: toNumber(cell('priceRetail')),
      priceSemi: toNumber(cell('priceSemi')),
      priceWholesale: toNumber(cell('priceWholesale')),
      stock: toNumber(cell('stock')),
      minStock: toNumber(cell('minStock')),
    }
    const bad = Object.entries(nums).find(([, v]) => Number.isNaN(v) || v < 0)
    if (bad) {
      errors.push({ line, message: `Nilai angka tidak valid pada kolom ${bad[0]}.` })
      continue
    }
    if (!(nums.priceRetail > 0)) {
      errors.push({ line, message: `Harga satuan "${name}" wajib diisi.` })
      continue
    }
    rows.push({
      line,
      name,
      category: cell('category'),
      unit: cell('unit') || 'pcs',
      barcode: cell('barcode'),
      ...nums,
    })
  }
  return { rows, errors }
}

export const CSV_TEMPLATE =
  'nama,kategori,satuan,modal,harga satuan,harga semi,harga grosir,stok,stok min,barcode\n' +
  'Indomie Goreng,Mie Instan,pcs,2900,3500,3300,3150,120,40,089686010947\n' +
  'Gula Pasir,Sembako,kg,15500,18000,17000,16500,35,10,\n'
