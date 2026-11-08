import { useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { openCashSession, FinanceError } from '../../services/finances'

const PRESETS = [100000, 200000, 300000, 500000]

interface Props {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
}

export function OpenCashSessionModal(props: Props) {
  if (!props.open) return null
  return <OpenCashSessionInner {...props} />
}

function OpenCashSessionInner({ onClose, onSuccess }: Props) {
  const toast = useToast()
  const [openingCash, setOpeningCash] = useState(200000)
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    setError('')
    setIsSubmitting(true)
    try {
      await openCashSession(db, {
        openingCash,
        note: note.trim() || undefined,
      })

      toast.show('Sesi kasir berhasil dibuka')
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof FinanceError ? e.message : 'Gagal membuka sesi kasir.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title="Buka Kasir (Modal Awal Laci)"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={isSubmitting}
            id="btn-konfirmasi-buka-kasir"
          >
            {isSubmitting ? 'Membuka...' : 'Buka Kasir Sekarang'}
          </button>
        </>
      }
    >
      <div className="stack">
        {error && (
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>{error}</div>
          </div>
        )}

        <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          Masukkan nominal uang receh/modal kembalian yang dimasukkan ke laci kasir sebelum transaksi
          dimulai.
        </p>

        <div className="field">
          <label className="field-label">Pilihan Cepat Modal Awal</label>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                className={`btn btn-sm ${openingCash === p ? 'btn-primary' : 'btn-subtle'}`}
                onClick={() => setOpeningCash(p)}
              >
                Rp {p.toLocaleString('id-ID')}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="field-label">Nominal Modal Awal *</label>
          <InputRupiah value={openingCash} onChange={(val) => setOpeningCash(val)} autoFocus />
        </div>

        <div className="field">
          <label className="field-label">Catatan Sesi (Opsional)</label>
          <input
            className="input"
            placeholder="mis. Shift Pagi / Kasir 1"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
