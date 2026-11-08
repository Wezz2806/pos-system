import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Customer, PaymentMethod, Rupiah } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { checkDebtLimit } from '../../domain/sales'

interface Props {
  open: boolean
  total: Rupiah
  subtotal: Rupiah
  discount: Rupiah
  customer?: Customer
  isActive?: boolean
  onSelectCustomer: () => void
  onConfirm: (payload: {
    cashReceived: Rupiah
    paymentMethod: PaymentMethod
    note?: string
  }) => Promise<void>
  onClose: () => void
}

/**
 * Menghasilkan daftar pecahan cerdas:
 * 0 (bon), total (uang pas), pembulatan 5rb/10rb/50rb/100rb, dan pecahan standar Indonesia.
 */
function getSmartDenominations(total: number): number[] {
  const set = new Set<number>()
  set.add(0) // Bon penuh
  if (total > 0) {
    set.add(total) // Uang pas

    const r5k = Math.ceil(total / 5000) * 5000
    if (r5k > total) set.add(r5k)

    const r10k = Math.ceil(total / 10000) * 10000
    if (r10k > total) set.add(r10k)

    const r50k = Math.ceil(total / 50000) * 50000
    if (r50k > total) set.add(r50k)

    const r100k = Math.ceil(total / 100000) * 100000
    if (r100k > total) set.add(r100k)
  }

  // Pecahan standar uang kertas
  for (const bill of [10000, 20000, 50000, 100000, 200000, 500000]) {
    if (bill >= total) {
      set.add(bill)
    }
  }

  return Array.from(set).sort((a, b) => a - b)
}

export function PayModal(props: Props) {
  if (!props.open) return null
  return <PayInner key={props.total} {...props} />
}

function PayInner({
  total,
  subtotal,
  discount,
  customer,
  isActive = true,
  onSelectCustomer,
  onConfirm,
  onClose,
}: Props) {
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [cashReceived, setCashReceived] = useState<Rupiah>(total)
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [confirmExceededLimit, setConfirmExceededLimit] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const cashInputRef = useRef<HTMLInputElement>(null)
  const noteInputRef = useRef<HTMLInputElement>(null)

  // Perhitungan
  const actualCash = method === 'cash' ? cashReceived : total
  const paidAmount = Math.min(actualCash, total)
  const changeGiven = Math.max(0, actualCash - total)
  const debtAmount = Math.max(0, total - paidAmount)

  // Validasi limit bon
  const debtCheck = customer ? checkDebtLimit(customer.balance, customer.debtLimit, debtAmount) : { ok: true, exceededBy: 0 }
  const hasExceeded = !debtCheck.ok

  const canSubmit =
    !isSubmitting &&
    (debtAmount === 0 || (customer !== undefined && (!hasExceeded || confirmExceededLimit)))

  const smartDenoms = useMemo(() => getSmartDenominations(total), [total])

  const handleSubmit = useCallback(async () => {
    if (!canSubmit) return
    setSubmitError('')
    setIsSubmitting(true)
    try {
      await onConfirm({
        cashReceived: actualCash,
        paymentMethod: method,
        note: note.trim() || undefined,
      })
    } catch (err) {
      console.error('Gagal menyelesaikan pembayaran:', err)
      setSubmitError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi pembayaran.')
    } finally {
      setIsSubmitting(false)
    }
  }, [canSubmit, onConfirm, actualCash, method, note])

  // Guard agar Enter dari pemicu modal kasir tidak langsung submit seketika
  const mountedRef = useRef(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      mountedRef.current = true
    }, 120)
    return () => clearTimeout(timer)
  }, [])

  // Auto-fokus input uang saat modal dibuka atau saat aktif kembali
  useEffect(() => {
    if (!isActive) return
    if (method === 'cash') {
      const timer = setTimeout(() => {
        cashInputRef.current?.focus()
        cashInputRef.current?.select()
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [method, isActive, customer])

  // Navigasi Keyboard Penuh (Mouseless)
  useEffect(() => {
    if (!isActive) return

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null

      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      // Enter: Konfirmasi pembayaran atau aksi cepat
      if (e.key === 'Enter') {
        if (!mountedRef.current) return
        if (target?.tagName === 'BUTTON') return // biarkan button ter-klik secara wajar jika fokus

        if (canSubmit) {
          e.preventDefault()
          handleSubmit()
          return
        }

        // Jika transaksi bon tapi pelanggan belum dipilih, buka modal pelanggan
        if (debtAmount > 0 && !customer) {
          e.preventDefault()
          onSelectCustomer()
          return
        }

        // Jika limit bon terlampaui dan belum diizinkan, centang persetujuan
        if (hasExceeded && !confirmExceededLimit) {
          e.preventDefault()
          setConfirmExceededLimit(true)
          return
        }
      }

      // F1 atau Alt+1: Metode Tunai
      if (e.key === 'F1' || (e.altKey && e.key === '1')) {
        e.preventDefault()
        setMethod('cash')
        setCashReceived(total)
        setTimeout(() => {
          cashInputRef.current?.focus()
          cashInputRef.current?.select()
        }, 30)
        return
      }

      // F2 atau Alt+2: Metode QRIS
      if (e.key === 'F2' || (e.altKey && e.key === '2')) {
        e.preventDefault()
        setMethod('qris')
        setCashReceived(total)
        return
      }

      // F3 atau Alt+3: Metode Transfer Bank
      if (e.key === 'F3' || (e.altKey && e.key === '3')) {
        e.preventDefault()
        setMethod('transfer')
        setCashReceived(total)
        return
      }

      // F4 atau Alt+P: Set Uang Pas
      if (e.key === 'F4' || (e.altKey && (e.key === 'p' || e.key === 'P'))) {
        e.preventDefault()
        setMethod('cash')
        setCashReceived(total)
        cashInputRef.current?.focus()
        cashInputRef.current?.select()
        return
      }

      // F5 atau Alt+B: Set Bon Penuh (Rp 0)
      if (e.key === 'F5' || (e.altKey && (e.key === 'b' || e.key === 'B'))) {
        e.preventDefault()
        setMethod('cash')
        setCashReceived(0)
        cashInputRef.current?.focus()
        cashInputRef.current?.select()
        if (!customer) onSelectCustomer()
        return
      }

      // F6 atau Alt+C: Pilih / Ganti Pelanggan
      if (e.key === 'F6' || (e.altKey && (e.key === 'c' || e.key === 'C'))) {
        e.preventDefault()
        onSelectCustomer()
        return
      }

      // F7 atau Alt+N: Fokus ke Catatan Nota
      if (e.key === 'F7' || (e.altKey && (e.key === 'n' || e.key === 'N'))) {
        e.preventDefault()
        noteInputRef.current?.focus()
        noteInputRef.current?.select()
        return
      }

      // Alt+I: Izinkan transaksi bon melebihi limit
      if (e.altKey && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault()
        setConfirmExceededLimit((prev) => !prev)
        return
      }

      // Ganti metode pembayaran dengan Panah Kiri / Kanan saat di luar input angka/teks
      if ((target?.tagName !== 'INPUT' || e.altKey) && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault()
        const methods: PaymentMethod[] = ['cash', 'qris', 'transfer']
        const curIdx = methods.indexOf(method)
        const nextIdx =
          e.key === 'ArrowRight'
            ? (curIdx + 1) % methods.length
            : curIdx <= 0
              ? methods.length - 1
              : curIdx - 1
        const newMethod = methods[nextIdx]
        setMethod(newMethod)
        if (newMethod === 'cash') {
          setCashReceived(total)
          setTimeout(() => {
            cashInputRef.current?.focus()
            cashInputRef.current?.select()
          }, 30)
        }
        return
      }

      // Panah Atas / Bawah untuk berganti nominal pecahan cepat saat metode Tunai
      if (method === 'cash') {
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          const next = smartDenoms.find((d) => d > cashReceived)
          if (next !== undefined) {
            setCashReceived(next)
            setTimeout(() => {
              cashInputRef.current?.focus()
              cashInputRef.current?.select()
            }, 10)
          }
          return
        }

        if (e.key === 'ArrowDown') {
          e.preventDefault()
          const prevList = smartDenoms.filter((d) => d < cashReceived)
          if (prevList.length > 0) {
            const prev = prevList[prevList.length - 1]
            setCashReceived(prev)
            setTimeout(() => {
              cashInputRef.current?.focus()
              cashInputRef.current?.select()
            }, 10)
          }
          return
        }

        // Ketik angka 0-9 langsung mengarahkan ke input uang jika fokus berada di luar input
        if (e.key >= '0' && e.key <= '9') {
          if (target !== cashInputRef.current && target !== noteInputRef.current) {
            e.preventDefault()
            cashInputRef.current?.focus()
            setCashReceived(Number(e.key))
            return
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    isActive,
    canSubmit,
    handleSubmit,
    onClose,
    total,
    customer,
    onSelectCustomer,
    method,
    cashReceived,
    smartDenoms,
    debtAmount,
    hasExceeded,
    confirmExceededLimit,
  ])

  return (
    <Modal
      open
      large
      title="Pembayaran"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal [Esc]
          </button>
          <button
            className="btn btn-primary btn-lg"
            onClick={handleSubmit}
            disabled={!canSubmit}
            id="btn-selesaikan-bayar"
          >
            {isSubmitting ? (
              'Memproses...'
            ) : debtAmount > 0 ? (
              `Simpan Bon (${formatRupiah(debtAmount)}) [Enter]`
            ) : (
              `Selesaikan Bayar (${formatRupiah(total)}) [Enter]`
            )}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {submitError && (
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>
              <strong>Gagal Memproses Transaksi:</strong> {submitError}
            </div>
          </div>
        )}

        {/* Petunjuk Pintasan Keyboard */}
        <div className="cell-sub" style={{ fontSize: '12px' }}>
          Pintasan: <strong>F1</strong> Tunai · <strong>F2</strong> QRIS · <strong>F3</strong> Transfer · <strong>F4</strong> Uang Pas · <strong>F5</strong> Bon · <strong>↑ / ↓</strong> Pecahan · <strong>F6</strong> Pelanggan · <strong>Enter</strong> Selesai
        </div>

        {/* Ringkasan Nilai Transaksi */}
        <div
          className="card card-pad"
          style={{
            background: 'var(--surface-2)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div className="cell-sub">
              Subtotal: {formatRupiah(subtotal)} {discount > 0 && `· Diskon: -${formatRupiah(discount)}`}
            </div>
            <div className="cell-sub row" style={{ gap: 8, alignItems: 'center', marginTop: 2 }}>
              <span>
                Pelanggan: <strong>{customer ? customer.name : 'Umum (Tanpa Nama)'}</strong>
              </span>
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={onSelectCustomer}
                style={{ padding: '2px 8px', fontSize: '11px', height: 'auto' }}
                title="Pilih atau daftarkan pelanggan baru (F6)"
              >
                <Icon name="users" size={12} /> {customer ? 'Ganti [F6]' : 'Pilih / Tambah [F6]'}
              </button>
            </div>
          </div>
          <div className="text-right">
            <div className="cell-sub">Total Tagihan</div>
            <div className="pos-total-value num">{formatRupiah(total)}</div>
          </div>
        </div>

        {/* Pemilih Metode Pembayaran */}
        <div className="field">
          <label className="field-label">Metode Pembayaran</label>
          <div className="segmented">
            <button
              type="button"
              className={method === 'cash' ? 'active' : ''}
              onClick={() => {
                setMethod('cash')
                setCashReceived(total)
                setTimeout(() => {
                  cashInputRef.current?.focus()
                  cashInputRef.current?.select()
                }, 30)
              }}
            >
              Tunai (F1)
            </button>
            <button
              type="button"
              className={method === 'qris' ? 'active' : ''}
              onClick={() => {
                setMethod('qris')
                setCashReceived(total)
              }}
            >
              QRIS (F2)
            </button>
            <button
              type="button"
              className={method === 'transfer' ? 'active' : ''}
              onClick={() => {
                setMethod('transfer')
                setCashReceived(total)
              }}
            >
              Transfer Bank (F3)
            </button>
          </div>
        </div>

        {/* Input Tunai & Tombol Cepat */}
        {method === 'cash' && (
          <div className="stack" style={{ gap: 10 }}>
            <div className="field">
              <label className="field-label">Uang Diterima dari Pembeli</label>
              <InputRupiah
                ref={cashInputRef}
                value={cashReceived}
                onChange={(val) => setCashReceived(val)}
                autoFocus
              />
            </div>

            {/* Tombol Nominal Cepat & Pecahan Cerdas */}
            <div className="quick-cash-grid">
              <button
                type="button"
                className={`btn btn-sm ${cashReceived === total ? 'btn-primary' : ''}`}
                style={{ fontWeight: cashReceived === total ? 700 : undefined }}
                onClick={() => {
                  setCashReceived(total)
                  cashInputRef.current?.focus()
                  cashInputRef.current?.select()
                }}
              >
                Uang Pas [F4]
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  color: cashReceived === 0 ? '#fff' : 'var(--warning)',
                  background: cashReceived === 0 ? 'var(--warning)' : undefined,
                  borderColor: cashReceived === 0 ? 'var(--warning)' : undefined,
                  fontWeight: cashReceived === 0 ? 700 : undefined,
                }}
                onClick={() => {
                  setCashReceived(0)
                  cashInputRef.current?.focus()
                  cashInputRef.current?.select()
                  if (!customer) onSelectCustomer()
                }}
              >
                Bon Penuh [F5]
              </button>
              {smartDenoms
                .filter((nom) => nom > 0 && nom !== total)
                .map((nom) => {
                  const isCur = cashReceived === nom
                  return (
                    <button
                      key={nom}
                      type="button"
                      className={`btn btn-sm num ${isCur ? 'btn-primary' : ''}`}
                      style={{ fontWeight: isCur ? 700 : undefined }}
                      onClick={() => {
                        setCashReceived(nom)
                        cashInputRef.current?.focus()
                        cashInputRef.current?.select()
                      }}
                    >
                      {formatRupiah(nom)}
                    </button>
                  )
                })}
            </div>

            {/* Kembalian / Sisa Bon */}
            <div className="row" style={{ marginTop: 2 }}>
              {changeGiven > 0 && (
                <div
                  className="card card-pad flex-1"
                  style={{ background: 'var(--success-soft)', border: '1px solid #b7e4c7' }}
                >
                  <div className="cell-sub" style={{ color: '#1b4332' }}>
                    Kembalian Tunai
                  </div>
                  <div className="stat-value num" style={{ color: '#2d6a4f' }}>
                    {formatRupiah(changeGiven)}
                  </div>
                </div>
              )}

              {debtAmount > 0 && (
                <div
                  className="card card-pad flex-1"
                  style={{ background: 'var(--warning-soft)', border: '1px solid #fed7aa' }}
                >
                  <div className="cell-sub" style={{ color: '#9a3412' }}>
                    Sisa Masuk Bon (Belum Lunas)
                  </div>
                  <div className="stat-value num" style={{ color: '#c2410c' }}>
                    {formatRupiah(debtAmount)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Validasi & Peringatan Jika Masuk Bon */}
        {debtAmount > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            {!customer ? (
              <div className="notice notice-error">
                <Icon name="alert" size={18} />
                <div>
                  <strong>Wajib Pilih Pelanggan!</strong> Transaksi dengan sisa bon (belum lunas) harus dicatat atas nama pelanggan.
                  <div style={{ marginTop: 6 }}>
                    <button type="button" className="btn btn-sm btn-primary" onClick={onSelectCustomer} id="btn-pilih-tambah-pelanggan-bon">
                      <Icon name="users" size={14} /> Pilih / Tambah Pelanggan Baru [F6]
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="card card-pad stack" style={{ gap: 8 }}>
                <div className="row" style={{ alignItems: 'center' }}>
                  <Icon name="users" size={18} />
                  <div>
                    <strong>Data Bon Pelanggan: {customer.name}</strong>
                    <div className="cell-sub">
                      Saldo Bon Saat Ini: {formatRupiah(customer.balance)} · Ditambah Bon Baru: {formatRupiah(debtAmount)} · Total Jadi:{' '}
                      <strong className="num">{formatRupiah(customer.balance + debtAmount)}</strong>
                    </div>
                  </div>
                  <span className="spacer" />
                  <button type="button" className="btn btn-sm btn-ghost" onClick={onSelectCustomer}>
                    Ganti [F6]
                  </button>
                </div>

                {hasExceeded && (
                  <div className="notice notice-warning">
                    <Icon name="alert" size={18} />
                    <div>
                      <strong>Peringatan Melebihi Batas Bon!</strong> Batas limit pelanggan adalah{' '}
                      <strong>{formatRupiah(customer.debtLimit ?? 0)}</strong>. Total bon akan melebihi limit sebesar{' '}
                      <strong>{formatRupiah(debtCheck.exceededBy)}</strong>.
                      <div style={{ marginTop: 8 }}>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={confirmExceededLimit}
                            onChange={(e) => setConfirmExceededLimit(e.target.checked)}
                          />
                          Izinkan transaksi ini melebihi limit bon [Alt+I]
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Catatan Transaksi */}
        <div className="field">
          <label className="field-label">Catatan Nota [F7] (Opsional)</label>
          <input
            ref={noteInputRef}
            className="input"
            placeholder="mis. Dititipkan ke kurir / bon diambil besok"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
