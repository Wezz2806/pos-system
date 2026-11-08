import type { PriceTier, ProductUnit, Rupiah } from '../db/types'

type UnitPrices = Pick<ProductUnit, 'priceRetail' | 'priceSemi' | 'priceWholesale'>

/** Harga dianggap "terisi" bila angka positif. */
function isSet(price: number | undefined): price is number {
  return typeof price === 'number' && price > 0
}

/**
 * Harga sesuai tingkat yang dipilih, dengan fallback turun:
 * grosir -> semi grosir -> satuan.
 */
export function resolveListPrice(unit: UnitPrices, tier: PriceTier): Rupiah {
  if (tier === 'wholesale') {
    if (isSet(unit.priceWholesale)) return unit.priceWholesale
    if (isSet(unit.priceSemi)) return unit.priceSemi
    return unit.priceRetail
  }
  if (tier === 'semi') {
    if (isSet(unit.priceSemi)) return unit.priceSemi
    return unit.priceRetail
  }
  return unit.priceRetail
}

/** Tingkat harga yang benar-benar terpakai setelah fallback. */
export function effectiveTier(unit: UnitPrices, tier: PriceTier): PriceTier {
  if (tier === 'wholesale') {
    if (isSet(unit.priceWholesale)) return 'wholesale'
    if (isSet(unit.priceSemi)) return 'semi'
    return 'retail'
  }
  if (tier === 'semi') {
    return isSet(unit.priceSemi) ? 'semi' : 'retail'
  }
  return 'retail'
}

/** Modal per satuan jual = HPP per satuan dasar x konversi. */
export function unitCost(costPerBase: number, conversion: number): number {
  return costPerBase * conversion
}

/** True bila harga jual di bawah modal (untuk peringatan rugi). */
export function isBelowCost(price: Rupiah, costPerBase: number, conversion: number): boolean {
  return price < unitCost(costPerBase, conversion)
}

/** Harga saran dari modal + margin persen, dibulatkan ke kelipatan `step`. */
export function suggestPrice(cost: number, marginPercent: number, step = 100): Rupiah {
  const raw = cost * (1 + marginPercent / 100)
  if (step <= 1) return Math.round(raw)
  return Math.ceil(raw / step) * step
}

export const TIER_LABELS: Record<PriceTier, string> = {
  retail: 'Satuan',
  semi: 'Semi Grosir',
  wholesale: 'Grosir',
}
