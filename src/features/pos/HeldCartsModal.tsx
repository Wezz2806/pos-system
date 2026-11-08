import { useCallback, useEffect, useState } from 'react'
import { db } from '../../db/db'
import type { Customer, HeldCart } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { useToast } from '../../components/toastContext'
import { deleteHeldCart, getHeldCarts, type CartItemDraft } from '../../services/sales'

interface Props {
  open: boolean
  onRestore: (cart: HeldCart) => void
  onClose: () => void
}

export function HeldCartsModal(props: Props) {
  if (!props.open) return null
  return <HeldCartsInner {...props} />
}

function HeldCartsInner({ onRestore, onClose }: Props) {
  const toast = useToast()
  const [carts, setCarts] = useState<HeldCart[]>([])
  const [customersMap, setCustomersMap] = useState<Map<number, Customer>>(new Map())
  const [highlightedIdx, setHighlightedIdx] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([getHeldCarts(db), db.customers.toArray()]).then(([list, custs]) => {
      if (!cancelled) {
        setCarts(list)
        setCustomersMap(new Map(custs.map((c) => [c.id!, c])))
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const handleDelete = useCallback(async (id: number) => {
    try {
      await deleteHeldCart(db, id)
      toast.show('Keranjang yang ditahan telah dihapus')
      const updated = await getHeldCarts(db)
      setCarts(updated)
      setHighlightedIdx((prev) => Math.min(prev, Math.max(0, updated.length - 1)))
    } catch {
      toast.show('Gagal menghapus keranjang', 'error')
    }
  }, [toast])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key === 'ArrowDown' && carts.length > 0) {
        e.preventDefault()
        setHighlightedIdx((prev) => (prev + 1) % carts.length)
        return
      }

      if (e.key === 'ArrowUp' && carts.length > 0) {
        e.preventDefault()
        setHighlightedIdx((prev) => (prev <= 0 ? carts.length - 1 : prev - 1))
        return
      }

      if (e.key === 'Enter' && carts.length > 0 && carts[highlightedIdx]) {
        e.preventDefault()
        onRestore(carts[highlightedIdx])
        onClose()
        return
      }

      if (e.key === 'Delete' && carts.length > 0 && carts[highlightedIdx]) {
        e.preventDefault()
        handleDelete(carts[highlightedIdx].id!)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [carts, highlightedIdx, onClose, onRestore, handleDelete])

  return (
    <Modal
      open
      large
      title="Daftar Transaksi Ditahan (Hold)"
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Tutup
        </button>
      }
    >
      <div className="stack">
        {carts.length === 0 ? (
          <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
            Tidak ada transaksi yang sedang ditahan.
          </p>
        ) : (
          carts.map((c, idx) => {
            const items = c.items as CartItemDraft[]
            const totalItems = items.reduce((acc, it) => acc + it.qty, 0)
            const subtotal = items.reduce((acc, it) => acc + it.qty * it.price, 0)
            const cust = c.customerId ? customersMap.get(c.customerId) : undefined
            const isHighlighted = idx === highlightedIdx

            const timeStr = new Date(c.createdAt).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            })

            return (
              <div
                key={c.id}
                className="card card-pad row"
                style={{
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderColor: isHighlighted ? 'var(--primary)' : undefined,
                  boxShadow: isHighlighted ? '0 0 0 2px var(--primary)' : undefined,
                }}
              >
                <div>
                  <div className="row" style={{ gap: 8 }}>
                    <strong>{c.label}</strong>
                    <span className="badge badge-primary">{c.priceTier.toUpperCase()}</span>
                    <span className="cell-sub">Pukul {timeStr}</span>
                  </div>
                  <div className="cell-sub" style={{ marginTop: 4 }}>
                    {cust && <span>Pelanggan: <strong>{cust.name}</strong> · </span>}
                    {items.length} jenis barang ({totalItems} pcs) · Perkiraan: <strong className="num">{formatRupiah(subtotal)}</strong>
                  </div>
                </div>

                <div className="row">
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onRestore(c)
                      onClose()
                    }}
                  >
                    Buka Keranjang Ini
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleDelete(c.id!)}
                    aria-label="Hapus keranjang"
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </Modal>
  )
}
