import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { formatRupiah } from '../../domain/money'
import { addBarcodeToUnit, generateInternalBarcode } from '../../services/products'
import { barcodeSvg, printLabels } from '../../lib/printLabels'
import type { ProductRow } from './useProductData'

interface Props {
  row?: ProductRow
  onClose: () => void
}

/** Cetak label barcode. Satuan tanpa barcode bisa langsung dibuatkan barcode internal. */
export function LabelModal({ row, onClose }: Props) {
  if (!row) return null
  return <LabelInner key={row.product.id} row={row} onClose={onClose} />
}

function LabelInner({ row, onClose }: { row: ProductRow; onClose: () => void }) {
  const toast = useToast()
  const [copies, setCopies] = useState<Record<number, number>>(() =>
    Object.fromEntries(row.units.map((u) => [u.id!, 1])),
  )
  const [codesByUnit, setCodesByUnit] = useState<Record<number, string[]>>({})
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRefs = useRef<Map<number, HTMLInputElement>>(new Map())

  useEffect(() => {
    let cancelled = false
    db.barcodes
      .where('productId')
      .equals(row.product.id!)
      .toArray()
      .then((entries) => {
        if (cancelled) return
        const map: Record<number, string[]> = {}
        for (const b of entries) (map[b.productUnitId] ??= []).push(b.code)
        setCodesByUnit(map)
      })
    return () => {
      cancelled = true
    }
  }, [row.product.id])

  const previews = useMemo(() => {
    const out: Record<number, string> = {}
    for (const [unitId, codes] of Object.entries(codesByUnit)) {
      if (codes[0]) {
        try {
          out[Number(unitId)] = barcodeSvg(codes[0], 46)
        } catch {
          /* barcode tidak bisa dirender, abaikan pratinjau */
        }
      }
    }
    return out
  }, [codesByUnit])

  const makeBarcode = async (unitId: number) => {
    try {
      const code = await generateInternalBarcode(db)
      await addBarcodeToUnit(db, unitId, code)
      setCodesByUnit((m) => ({ ...m, [unitId]: [...(m[unitId] ?? []), code] }))
      toast.show('Barcode internal dibuat')
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Gagal membuat barcode', 'error')
    }
  }

  const print = useCallback(() => {
    const items = row.units.flatMap((u) => {
      const code = codesByUnit[u.id!]?.[0]
      const n = copies[u.id!] ?? 0
      return code && n > 0
        ? [{ name: row.product.name, unitName: u.name, price: u.priceRetail, code, copies: n }]
        : []
    })
    if (items.length === 0) {
      toast.show('Tidak ada label yang dicetak (isi jumlah dan pastikan ada barcode).', 'warning')
      return
    }
    printLabels(items)
  }, [row.units, row.product.name, codesByUnit, copies, toast])

  const safeActiveIdx = activeIdx >= 0 && activeIdx < row.units.length ? activeIdx : 0

  // Fokuskan input jumlah salinan dari satuan yang aktif
  useEffect(() => {
    const unit = row.units[safeActiveIdx]
    if (unit?.id) {
      const el = inputRefs.current.get(unit.id)
      if (el && document.activeElement !== el) {
        el.focus()
        el.select()
      }
    }
  }, [safeActiveIdx, row.units])

  // Navigasi Keyboard Penuh (Mouseless)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key === 'p' || e.key === 'P' || ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P'))) {
        e.preventDefault()
        print()
        return
      }

      if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null
        if (target?.tagName === 'BUTTON') return
        e.preventDefault()
        print()
        return
      }

      // Pindah satuan: ArrowDown / ArrowUp
      if (e.key === 'ArrowDown' && row.units.length > 1) {
        e.preventDefault()
        setActiveIdx((prev) => (prev + 1) % row.units.length)
        return
      }
      if (e.key === 'ArrowUp' && row.units.length > 1) {
        e.preventDefault()
        setActiveIdx((prev) => (prev <= 0 ? row.units.length - 1 : prev - 1))
        return
      }

      // Tambah / kurangi jumlah: ArrowRight (+) atau ArrowLeft (-)
      const currentUnit = row.units[safeActiveIdx]
      if (currentUnit?.id) {
        if (e.key === 'ArrowRight' || e.key === '+' || e.key === '=') {
          e.preventDefault()
          setCopies((m) => ({ ...m, [currentUnit.id!]: (m[currentUnit.id!] ?? 0) + 1 }))
          return
        }
        if (e.key === 'ArrowLeft' || e.key === '-' || e.key === '_') {
          e.preventDefault()
          setCopies((m) => ({ ...m, [currentUnit.id!]: Math.max(0, (m[currentUnit.id!] ?? 0) - 1) }))
          return
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, print, row.units, safeActiveIdx])

  return (
    <Modal
      open
      title={`Cetak Label: ${row.product.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Tutup [Esc]
          </button>
          <button className="btn btn-primary" onClick={print} id="btn-cetak-label">
            <Icon name="print" size={16} /> Cetak [P / Enter]
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        {/* Petunjuk Pintasan Keyboard */}
        <div className="cell-sub" style={{ fontSize: '12px' }}>
          Pintasan: <strong>P / Enter</strong> Cetak · {row.units.length > 1 && <><strong>↑ / ↓</strong> Pilih Satuan · </>}<strong>+ / -</strong> Ubah Jumlah · <strong>Esc</strong> Tutup
        </div>

        {row.units.map((u, idx) => {
          const code = codesByUnit[u.id!]?.[0]
          const isHighlighted = idx === safeActiveIdx
          return (
            <div
              key={u.id}
              className="unit-card"
              onClick={() => setActiveIdx(idx)}
              style={{
                borderColor: isHighlighted ? 'var(--primary)' : undefined,
                boxShadow: isHighlighted ? '0 0 0 2px var(--primary-soft)' : undefined,
                cursor: 'pointer',
              }}
            >
              <div className="row">
                <div>
                  <div className="cell-main">{u.name}</div>
                  <div className="cell-sub">{formatRupiah(u.priceRetail)}</div>
                </div>
                <span className="spacer" />
                {code && (
                  <div className="field" style={{ width: 90 }}>
                    <label className="field-label" htmlFor={`copies-${u.id}`}>
                      Jumlah
                    </label>
                    <input
                      ref={(el) => {
                        if (el) inputRefs.current.set(u.id!, el)
                        else inputRefs.current.delete(u.id!)
                      }}
                      id={`copies-${u.id}`}
                      className="input num"
                      type="number"
                      min={0}
                      value={copies[u.id!] ?? 0}
                      onFocus={(e) => {
                        setActiveIdx(idx)
                        e.target.select()
                      }}
                      onChange={(e) => setCopies((m) => ({ ...m, [u.id!]: Math.max(0, Number(e.target.value) || 0) }))}
                    />
                  </div>
                )}
              </div>
              {code ? (
                <div
                  className="label-preview"
                  dangerouslySetInnerHTML={{ __html: previews[u.id!] ?? `<span class="muted">${code}</span>` }}
                />
              ) : (
                <div className="notice notice-info">
                  <Icon name="barcode" size={18} />
                  <div>
                    Satuan ini belum punya barcode.{' '}
                    <button className="btn btn-sm" style={{ marginLeft: 6 }} onClick={() => makeBarcode(u.id!)}>
                      Buat barcode internal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}
