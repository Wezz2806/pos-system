import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PriceTier, Product, ProductUnit } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { formatRupiah, formatQty } from '../../domain/money'
import { resolveListPrice } from '../../domain/pricing'
import type { ProductRow } from '../products/useProductData'

interface Props {
  open: boolean
  groupName: string
  variants: ProductRow[]
  tier: PriceTier
  onAddToCartBatch: (items: { product: Product; unit: ProductUnit; qty: number }[]) => void
  onClose: () => void
}

interface SelectedItemState {
  qty: number
  unitId: number
}

export function VariantSelectModal({
  open,
  groupName,
  variants,
  tier,
  onAddToCartBatch,
  onClose,
}: Props) {
  if (!open) return null
  return (
    <VariantSelectInner
      key={groupName}
      groupName={groupName}
      variants={variants}
      tier={tier}
      onAddToCartBatch={onAddToCartBatch}
      onClose={onClose}
    />
  )
}

function VariantSelectInner({
  groupName,
  variants,
  tier,
  onAddToCartBatch,
  onClose,
}: Omit<Props, 'open'>) {
  // Map productId -> { qty, unitId }
  const [selected, setSelected] = useState<Record<number, SelectedItemState>>(() => {
    const init: Record<number, SelectedItemState> = {}
    for (const v of variants) {
      init[v.product.id!] = {
        qty: 0,
        unitId: v.base.id!,
      }
    }
    return init
  })

  const [activeIdx, setActiveIdx] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRefs = useRef<Map<number, HTMLInputElement>>(new Map())

  const handleQtyChange = useCallback((productId: number, delta: number) => {
    setSelected((prev) => {
      const current = prev[productId] ?? { qty: 0, unitId: variants.find((v) => v.product.id === productId)!.base.id! }
      const newQty = Math.max(0, current.qty + delta)
      return {
        ...prev,
        [productId]: { ...current, qty: newQty },
      }
    })
  }, [variants])

  const handleDirectQty = useCallback((productId: number, qty: number) => {
    setSelected((prev) => {
      const current = prev[productId] ?? { qty: 0, unitId: variants.find((v) => v.product.id === productId)!.base.id! }
      return {
        ...prev,
        [productId]: { ...current, qty: Math.max(0, qty) },
      }
    })
  }, [variants])

  const handleUnitChange = (productId: number, unitId: number) => {
    setSelected((prev) => {
      const current = prev[productId] ?? { qty: 0, unitId }
      return {
        ...prev,
        [productId]: { ...current, unitId },
      }
    })
  }

  const safeActiveIdx = activeIdx >= 0 && activeIdx < variants.length ? activeIdx : 0

  // Hitung total terpilih
  const { totalSelectedItems, totalNominal, itemsToSubmit } = useMemo(() => {
    let count = 0
    let nominal = 0
    const list: { product: Product; unit: ProductUnit; qty: number }[] = []

    for (const v of variants) {
      const s = selected[v.product.id!]
      if (s && s.qty > 0) {
        const unit = v.units.find((u) => u.id === s.unitId) ?? v.base
        const price = resolveListPrice(unit, tier)
        count += s.qty
        nominal += s.qty * price
        list.push({
          product: v.product,
          unit,
          qty: s.qty,
        })
      }
    }

    return { totalSelectedItems: count, totalNominal: nominal, itemsToSubmit: list }
  }, [variants, selected, tier])

  const mountedRef = useRef(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      mountedRef.current = true
    }, 150)
    return () => clearTimeout(timer)
  }, [])

  // Gulung ke kartu yang sedang aktif dan fokuskan input kuantitasnya
  useEffect(() => {
    const activeItem = variants[safeActiveIdx]
    if (activeItem?.product.id !== undefined) {
      document
        .querySelector<HTMLElement>(`[data-variant-idx="${safeActiveIdx}"]`)
        ?.scrollIntoView({ block: 'nearest' })

      const inputEl = inputRefs.current.get(activeItem.product.id)
      if (inputEl && document.activeElement !== inputEl) {
        inputEl.focus()
        inputEl.select()
      }
    }
  }, [safeActiveIdx, variants])

  // Fokus awal saat pertama kali dialog dibuka
  useEffect(() => {
    const firstId = variants[0]?.product.id
    if (firstId !== undefined) {
      const timer = setTimeout(() => {
        const inputEl = inputRefs.current.get(firstId)
        inputEl?.focus()
        inputEl?.select()
      }, 60)
      return () => clearTimeout(timer)
    }
  }, [variants])

  const handleConfirm = useCallback(() => {
    if (itemsToSubmit.length === 0) return
    onAddToCartBatch(itemsToSubmit)
    onClose()
  }, [itemsToSubmit, onAddToCartBatch, onClose])

  // Navigasi Keyboard Penuh:
  // - Panah Atas / Bawah: Pindah varian produk
  // - Panah Kanan: Tambah kuantitas (+1)
  // - Panah Kiri: Kurangi kuantitas (-1)
  // - Angka: Langsung mengisi kuantitas pada input yang aktif
  // - Enter: Selesai & masukkan ke keranjang
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      // Panah Bawah: pilih varian berikutnya
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        if (variants.length > 0) {
          setActiveIdx((prev) => (prev + 1) % variants.length)
        }
        return
      }

      // Panah Atas: pilih varian sebelumnya
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        if (variants.length > 0) {
          setActiveIdx((prev) => (prev <= 0 ? variants.length - 1 : prev - 1))
        }
        return
      }

      // Panah Kanan / '+': Tambah kuantitas (+1)
      if (e.key === 'ArrowRight' || e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault()
        if (variants[safeActiveIdx]) {
          handleQtyChange(variants[safeActiveIdx].product.id!, 1)
        }
        return
      }

      // Panah Kiri / '-': Kurangi kuantitas (-1)
      if (e.key === 'ArrowLeft' || e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault()
        if (variants[safeActiveIdx]) {
          handleQtyChange(variants[safeActiveIdx].product.id!, -1)
        }
        return
      }

      // Jika kursor berada di luar input dan kasir mengetik angka 0-9, isi kuantitas langsung
      if (e.key >= '0' && e.key <= '9') {
        const target = e.target as HTMLElement | null
        if (target?.tagName !== 'INPUT' && variants[safeActiveIdx]) {
          e.preventDefault()
          const prodId = variants[safeActiveIdx].product.id!
          const inputEl = inputRefs.current.get(prodId)
          inputEl?.focus()
          handleDirectQty(prodId, Number(e.key))
          return
        }
      }

      if (e.key === 'Enter') {
        if (!mountedRef.current) return
        e.preventDefault()
        if (totalSelectedItems > 0) {
          handleConfirm()
        } else if (variants[safeActiveIdx]) {
          const activeItem = variants[safeActiveIdx]
          const unit =
            activeItem.units.find(
              (u) => u.id === (selected[activeItem.product.id!]?.unitId ?? activeItem.base.id!),
            ) ?? activeItem.base
          onAddToCartBatch([{ product: activeItem.product, unit, qty: 1 }])
          onClose()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    variants,
    safeActiveIdx,
    totalSelectedItems,
    handleConfirm,
    handleQtyChange,
    handleDirectQty,
    selected,
    onAddToCartBatch,
    onClose,
  ])

  return (
    <Modal
      open
      large
      title={`Pilih Varian: ${groupName}`}
      onClose={onClose}
      footer={
        <div className="row spacer" style={{ width: '100%', alignItems: 'center' }}>
          <div>
            {totalSelectedItems > 0 ? (
              <span style={{ fontWeight: 600 }}>
                {totalSelectedItems} item dipilih · <span className="num" style={{ color: 'var(--primary)' }}>{formatRupiah(totalNominal)}</span>
              </span>
            ) : (
              <span className="muted cell-sub">Belum ada rasa yang dipilih</span>
            )}
          </div>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleConfirm}
            disabled={totalSelectedItems === 0}
            id="btn-tambah-varian-ke-keranjang"
          >
            <Icon name="plus" size={16} /> Tambah ke Keranjang ({totalSelectedItems})
          </button>
        </div>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <div className="cell-sub" style={{ fontSize: '12px' }}>
          Gunakan panah <strong>↑ / ↓</strong> untuk memilih rasa, panah <strong>← / →</strong> atau ketik angka untuk mengubah jumlah, lalu tekan <strong>Enter</strong> untuk selesai.
        </div>

        <div ref={listRef} style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {variants.map((v, idx) => {
            const s = selected[v.product.id!] ?? { qty: 0, unitId: v.base.id! }
            const activeUnit = v.units.find((u) => u.id === s.unitId) ?? v.base
            const price = resolveListPrice(activeUnit, tier)
            const isSelected = s.qty > 0
            const isOut = v.product.stock <= 0
            const isHighlighted = idx === safeActiveIdx

            return (
              <div
                key={v.product.id}
                data-variant-idx={idx}
                className="card card-pad row"
                onClick={() => setActiveIdx(idx)}
                style={{
                  padding: '10px 14px',
                  borderColor: isSelected || isHighlighted ? 'var(--primary)' : undefined,
                  background: isSelected ? 'var(--primary-soft)' : isHighlighted ? 'var(--surface)' : undefined,
                  boxShadow: isHighlighted ? '0 0 0 2px var(--primary)' : undefined,
                  alignItems: 'center',
                  gap: 12,
                  cursor: 'pointer',
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: '15px' }}>
                    {v.product.variantName || v.product.name}
                  </div>
                  <div className="row" style={{ gap: 8, marginTop: 2, alignItems: 'center' }}>
                    <span
                      className="badge"
                      style={{
                        background: isOut ? 'var(--danger-soft)' : 'var(--surface-2)',
                        color: isOut ? 'var(--danger)' : 'var(--text-faint)',
                        fontSize: '11px',
                      }}
                    >
                      Stok: {formatQty(v.product.stock)} {v.product.baseUnit}
                    </span>
                    {v.barcodes[0] && (
                      <span className="cell-sub" style={{ fontSize: '11px' }}>
                        Barcode: {v.barcodes[0]}
                      </span>
                    )}
                  </div>
                </div>

                {/* Pilihan Satuan (jika > 1 satuan) */}
                {v.units.length > 1 ? (
                  <select
                    className="select select-sm"
                    value={s.unitId}
                    onChange={(e) => handleUnitChange(v.product.id!, Number(e.target.value))}
                    style={{ width: '130px' }}
                  >
                    {v.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({formatRupiah(resolveListPrice(u, tier))})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-right num" style={{ width: '100px', fontWeight: 600 }}>
                    {formatRupiah(price)}
                  </div>
                )}

                {/* Stepper Kuantitas & Input Langsung */}
                <div className="row" style={{ gap: 4, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ width: 32, height: 32, padding: 0 }}
                    onClick={() => handleQtyChange(v.product.id!, -1)}
                    disabled={s.qty === 0}
                    tabIndex={-1}
                  >
                    -
                  </button>
                  <input
                    ref={(el) => {
                      if (el) inputRefs.current.set(v.product.id!, el)
                      else inputRefs.current.delete(v.product.id!)
                    }}
                    className="input num text-center"
                    style={{
                      width: 52,
                      height: 32,
                      padding: 0,
                      fontWeight: 700,
                      borderColor: isHighlighted ? 'var(--primary)' : undefined,
                      boxShadow: isHighlighted ? '0 0 0 1px var(--primary)' : undefined,
                    }}
                    type="number"
                    min={0}
                    value={s.qty === 0 ? '' : s.qty}
                    placeholder="0"
                    onChange={(e) => handleDirectQty(v.product.id!, Number(e.target.value))}
                    onFocus={(e) => {
                      setActiveIdx(idx)
                      e.target.select()
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ width: 32, height: 32, padding: 0 }}
                    onClick={() => handleQtyChange(v.product.id!, 1)}
                    tabIndex={-1}
                  >
                    +
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </Modal>
  )
}
