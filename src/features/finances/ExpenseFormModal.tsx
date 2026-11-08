import { useState } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { saveExpense, FinanceError } from '../../services/finances'

const POPULAR_CATEGORIES = [
  'Plastik & Kemasan',
  'Listrik, Air & Internet',
  'Transportasi & Bensin',
  'Gaji & Konsumsi Karyawan',
  'Kebersihan & Perawatan Toko',
  'Lain-lain',
]

interface Props {
  open: boolean
  sessionId?: number
  onClose: () => void
  onSuccess?: () => void
}

export function ExpenseFormModal(props: Props) {
  if (!props.open) return null
  return <ExpenseFormInner {...props} />
}

function ExpenseFormInner({ sessionId, onClose, onSuccess }: Props) {
  const toast = useToast()
  const [category, setCategory] = useState(POPULAR_CATEGORIES[0])
  const [customCategory, setCustomCategory] = useState('')
  const [amount, setAmount] = useState(0)
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const finalCategory = category === 'Lain-lain' && customCategory.trim() ? customCategory : category

  const handleSubmit = async () => {
    setError('')
    if (amount <= 0) {
      setError('Nominal pengeluaran harus lebih dari 0.')
      return
    }

    setIsSubmitting(true)
    try {
      await saveExpense(db, {
        category: finalCategory,
        amount,
        note: note.trim() || undefined,
        sessionId,
      })

      toast.show('Biaya operasional berhasil dicatat')
      onSuccess?.()
      onClose()
    } catch (e) {
      setError(e instanceof FinanceError ? e.message : 'Gagal menyimpan pengeluaran.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title="Catat Biaya Operasional Toko"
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
            id="btn-simpan-pengeluaran"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan Pengeluaran'}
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
          <label className="field-label">Kategori Pengeluaran *</label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
            {POPULAR_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn btn-sm ${category === cat ? 'btn-primary' : 'btn-subtle'}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          {category === 'Lain-lain' && (
            <input
              className="input"
              placeholder="Tuliskan nama kategori pengeluaran..."
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              autoFocus
            />
          )}
        </div>

        <div className="field">
          <label className="field-label">Nominal Pengeluaran *</label>
          <InputRupiah
            value={amount}
            onChange={(val) => setAmount(val)}
            autoFocus={category !== 'Lain-lain'}
          />
        </div>

        <div className="field">
          <label className="field-label">Keterangan / Catatan</label>
          <input
            className="input"
            placeholder="mis. Beli kantong kresek 2 pack, Bensin motor kulakan"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
