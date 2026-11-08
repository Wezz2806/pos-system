import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Customer, Sale, SaleItem } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { buildReceiptHtml, printReceipt } from '../../lib/printReceipt'
import { getStoreSettings, DEFAULT_STORE_SETTINGS } from '../../services/backup'

interface Props {
  open: boolean
  sale?: Sale
  items?: SaleItem[]
  customer?: Customer
  onNewTransaction?: () => void
  onClose: () => void
}

export function ReceiptModal(props: Props) {
  if (!props.open || !props.sale || !props.items) return null
  return <ReceiptModalInner {...props} sale={props.sale} items={props.items} />
}

function ReceiptModalInner({
  sale,
  items,
  customer,
  onNewTransaction,
  onClose,
}: Props & { sale: Sale; items: SaleItem[] }) {
  const storeSettings = useLiveQuery(() => getStoreSettings(db)) ?? DEFAULT_STORE_SETTINGS
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(storeSettings.paperWidth ?? '58mm')
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const receiptConfig = useMemo(
    () => ({
      name: storeSettings.storeName,
      address: storeSettings.storeAddress,
      phone: storeSettings.storePhone,
      footerNote: storeSettings.receiptFooter,
      paperWidth,
    }),
    [storeSettings, paperWidth],
  )

  const html = buildReceiptHtml(sale, items, customer?.name, receiptConfig)

  const handlePrint = useCallback(() => {
    printReceipt(sale, items, customer?.name, receiptConfig)
  }, [sale, items, customer?.name, receiptConfig])

  // Guard agar Enter dari pemicu modal (mis. dari PayModal) tidak langsung mengeksekusi aksi seketika
  const mountedRef = useRef(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      mountedRef.current = true
    }, 120)
    return () => clearTimeout(timer)
  }, [])

  // Pintasan Keyboard Lengkap (Mouseless)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Tutup dialog
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      // Cetak Struk: P atau Ctrl+P
      if (e.key === 'p' || e.key === 'P' || ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P'))) {
        e.preventDefault()
        handlePrint()
        return
      }

      // Shift + Enter: Cetak lalu langsung mulai transaksi baru
      if (e.shiftKey && e.key === 'Enter') {
        if (!mountedRef.current) return
        e.preventDefault()
        handlePrint()
        if (onNewTransaction) {
          setTimeout(() => {
            onClose()
            onNewTransaction()
          }, 180)
        }
        return
      }

      // Enter / Space: Mulai Transaksi Baru (jika ada handler) atau Cetak (jika dari riwayat)
      if (e.key === 'Enter') {
        if (!mountedRef.current) return
        const target = e.target as HTMLElement | null
        if (target?.tagName === 'BUTTON') return // biarkan klik button berjalan normal

        e.preventDefault()
        if (onNewTransaction) {
          onClose()
          onNewTransaction()
        } else {
          handlePrint()
        }
        return
      }

      // Ganti ukuran kertas: K atau Alt+K (toggle 58mm / 80mm)
      if (e.key === 'k' || e.key === 'K' || (e.altKey && (e.key === 'k' || e.key === 'K'))) {
        e.preventDefault()
        setPaperWidth((prev) => (prev === '58mm' ? '80mm' : '58mm'))
        return
      }

      // Pilih kertas 58mm: tombol '1'
      if (e.key === '1') {
        e.preventDefault()
        setPaperWidth('58mm')
        return
      }

      // Pilih kertas 80mm: tombol '2'
      if (e.key === '2') {
        e.preventDefault()
        setPaperWidth('80mm')
        return
      }

      // Gulung pratinjau struk ke atas / bawah dengan tombol Panah
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        iframeRef.current?.contentWindow?.scrollBy({ top: 80, behavior: 'smooth' })
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        iframeRef.current?.contentWindow?.scrollBy({ top: -80, behavior: 'smooth' })
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, onNewTransaction, handlePrint])

  return (
    <Modal
      open
      title={`Struk Pembayaran: ${sale.invoiceNo}`}
      onClose={onClose}
      footer={
        <>
          <div className="row" style={{ alignItems: 'center', gap: 8 }}>
            <span className="cell-sub" style={{ fontSize: '12px' }}>
              Kertas:
            </span>
            <div className="segmented">
              <button
                type="button"
                className={paperWidth === '58mm' ? 'active' : ''}
                onClick={() => setPaperWidth('58mm')}
                style={{ padding: '3px 10px', fontSize: '12px' }}
                title="Ukuran 58 mm (Tekan 1)"
              >
                58 mm (1)
              </button>
              <button
                type="button"
                className={paperWidth === '80mm' ? 'active' : ''}
                onClick={() => setPaperWidth('80mm')}
                style={{ padding: '3px 10px', fontSize: '12px' }}
                title="Ukuran 80 mm (Tekan 2)"
              >
                80 mm (2)
              </button>
            </div>
          </div>
          <span className="spacer" />
          {onNewTransaction ? (
            <>
              <button className="btn" onClick={onClose}>
                Tutup [Esc]
              </button>
              <button className="btn btn-primary" onClick={handlePrint}>
                <Icon name="print" size={16} /> Cetak Struk [P]
              </button>
              <button
                className="btn btn-primary"
                style={{ background: 'var(--primary-ink)' }}
                onClick={() => {
                  onClose()
                  onNewTransaction()
                }}
              >
                Transaksi Baru [Enter]
              </button>
            </>
          ) : (
            <>
              <button className="btn" onClick={onClose}>
                Tutup [Esc]
              </button>
              <button className="btn btn-primary" onClick={handlePrint}>
                <Icon name="print" size={16} /> Cetak Struk [P]
              </button>
            </>
          )}
        </>
      }
    >
      <div className="stack" style={{ alignItems: 'center', gap: 12 }}>
        {/* Baris Panduan Pintasan Keyboard */}
        <div className="cell-sub" style={{ fontSize: '12px', width: '100%', textAlign: 'center' }}>
          Pintasan: <strong>P</strong> Cetak Struk · <strong>K</strong> / <strong>1/2</strong> Ganti Kertas ({paperWidth}) · <strong>↑ / ↓</strong> Gulung Struk · <strong>Enter</strong> {onNewTransaction ? 'Transaksi Baru' : 'Cetak'} · <strong>Esc</strong> Tutup
        </div>

        <div
          style={{
            background: '#fff',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-sm)',
            boxShadow: 'var(--shadow-sm)',
            maxWidth: paperWidth === '58mm' ? '280px' : '360px',
            width: '100%',
            overflow: 'hidden',
          }}
        >
          <iframe
            ref={iframeRef}
            srcDoc={html}
            title="Pratinjau Struk"
            style={{
              width: '100%',
              height: '420px',
              border: '0',
            }}
          />
        </div>
      </div>
    </Modal>
  )
}
