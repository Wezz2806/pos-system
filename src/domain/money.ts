/** Semua uang disimpan sebagai integer rupiah. */
export type Rupiah = number

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
})

const decimalFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 3,
})

/** 12500 -> "Rp 12.500" ; negatif -> "-Rp 12.500" */
export function formatRupiah(value: number): string {
  const rounded = Math.round(value)
  const sign = rounded < 0 ? '-' : ''
  return `${sign}Rp ${rupiahFormatter.format(Math.abs(rounded))}`
}

/** 12500 -> "12.500" (tanpa prefiks) */
export function formatNumber(value: number): string {
  return rupiahFormatter.format(Math.round(value))
}

/** Untuk kuantitas yang boleh pecahan: 0.5 -> "0,5" */
export function formatQty(value: number): string {
  return decimalFormatter.format(value)
}

/** "Rp 12.500", "12.500", "12500" -> 12500. Karakter selain angka diabaikan. */
export function parseRupiah(text: string): number {
  const digits = text.replace(/[^\d]/g, '')
  return digits === '' ? 0 : parseInt(digits, 10)
}

/** Pembulatan ke rupiah terdekat, aman untuk nilai negatif. */
export function roundRupiah(value: number): Rupiah {
  return Math.round(value)
}
