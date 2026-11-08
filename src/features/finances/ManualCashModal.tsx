import { useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { addManualCashAdjustment, FinanceError } from '../../services/finances'

interface Props {
  open: boolean
  sessionId?: number
  onClose: () => void
  onSuccess?: () => void
}

export function ManualCashModal(props: Props) {
  if (!props.open) return null
  return <ManualCashInner {...props} />
}

function ManualCashInner({ sessionId, onClose, onSuccess }: Props) {
  const toast = useToast()
  const [type, setType] = useState<'manual_out' | 'manual_in'>('manual_out')
  const [amount, setAmount] = useState(0)
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    setError('')
    if (amount <= 0) {
      setError('Nominal mutasi kas harus lebih dari 0.')
      return
    }
    if (!note.trim()) {
      setError('Keterangan mutasi kas wajib diisi.')
      return
    }

    setIsSubmitting(true)
    try {
      await addManualCashAdjustment(db, {
        type,
        amount,
        note: note.trim(),
        sessionId,
      })

      toast.show(
        type === 'manual_out'
          ? 'Penarikan kas berhasil dicatat'
          : 'Pemasukan kas manual berhasil dicatat',
      )
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof FinanceError ? e.message : 'Gagal mencatat mutasi kas.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title="Tarik / Masuk Kas Manual"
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
            id="btn-simpan-manual-kas"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan Mutasi Kas'}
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

        <div className="field">
          <label className="field-label">Jenis Mutasi Kas</label>
          <div className="btn-group" style={{ width: '100%' }}>
            <button
              type="button"
              className={`btn ${type === 'manual_out' ? 'btn-primary' : 'btn-outline'}`}
              style={{ flex: 1 }}
              onClick={() => setType('manual_out')}
            >
              <Icon name="upload" size={14} /> Tarik Kas / Setoran (-)
            </button>
            <button
              type="button"
              className={`btn ${type === 'manual_in' ? 'btn-primary' : 'btn-outline'}`}
              style={{ flex: 1 }}
              onClick={() => setType('manual_in')}
            >
              <Icon name="download" size={14} /> Tambah Modal Kas (+)
            </button>
          </div>
        </div>

        <div className="field">
          <label className="field-label">Nominal Uang *</label>
          <InputRupiah value={amount} onChange={(val) => setAmount(val)} autoFocus />
        </div>

        <div className="field">
          <label className="field-label">Keterangan / Keperluan *</label>
          <input
            className="input"
            placeholder={
              type === 'manual_out'
                ? 'mis. Setor tunai ke rekening BCA, Prive pemilik'
                : 'mis. Tambah modal receh uang kembalian'
            }
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
