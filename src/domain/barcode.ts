/** Hitung digit pemeriksa EAN-13 dari 12 digit pertama. */
export function ean13CheckDigit(first12: string): number {
  let sum = 0
  for (let i = 0; i < 12; i++) {
    const d = Number(first12[i])
    sum += i % 2 === 0 ? d : d * 3
  }
  return (10 - (sum % 10)) % 10
}

export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12])
}

/**
 * Barcode internal toko (EAN-13 berawalan "2", rentang penggunaan internal).
 * Format: 2 + 11 digit urutan + 1 digit pemeriksa.
 */
export function buildInternalBarcode(seq: number): string {
  const body = '2' + String(seq).padStart(11, '0')
  return body + ean13CheckDigit(body)
}

/** Format yang dipakai saat mencetak label: EAN-13 jika valid, selain itu CODE128. */
export function labelBarcodeFormat(code: string): 'EAN13' | 'CODE128' {
  return isValidEan13(code) ? 'EAN13' : 'CODE128'
}

/** Rapikan hasil scan/ketik: buang spasi dan karakter kontrol. */
export function normalizeBarcode(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f\s]/g, '')
}
