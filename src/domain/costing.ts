/**
 * HPP moving average (per satuan dasar).
 * Stok lama yang negatif atau nol tidak ikut dihitung: HPP baru = harga barang masuk.
 */
export function movingAverageCost(
  oldStock: number,
  oldCost: number,
  qtyIn: number,
  costIn: number,
): number {
  if (qtyIn <= 0) return oldCost
  const stock = Math.max(oldStock, 0)
  if (stock === 0) return costIn
  return (stock * oldCost + qtyIn * costIn) / (stock + qtyIn)
}

/** Harga beli per satuan beli -> HPP per satuan dasar. */
export function costPerBaseFromPurchase(unitCost: number, conversion: number): number {
  return conversion > 0 ? unitCost / conversion : unitCost
}

/** Bulatkan kuantitas ke 3 desimal untuk membuang error floating point. */
export function roundQty(qty: number): number {
  return Math.round(qty * 1000) / 1000
}
