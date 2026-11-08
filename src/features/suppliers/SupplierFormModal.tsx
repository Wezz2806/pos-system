import { useState } from 'react'
import { db } from '../../db/db'
import type { Supplier } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { saveSupplier, SupplierError } from '../../services/suppliers'

interface Props {
  open: boolean
  supplier?: Supplier
  onClose: () => void
}

export function SupplierFormModal(props: Props) {
  if (!props.open) return null
  return <SupplierFormInner key={props.supplier?.id ?? 'new'} {...props} />
}

function SupplierFormInner({ supplier, onClose }: Props) {
  const toast = useToast()
  const [name, setName] = useState(supplier?.name ?? '')
  const [phone, setPhone] = useState(supplier?.phone ?? '')
  const [address, setAddress] = useState(supplier?.address ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const isEdit = supplier !== undefined

  const handleSubmit = async () => {
    setError('')
    if (!name.trim()) {
      setError('Nama supplier wajib diisi.')
      return
    }

    setIsSubmitting(true)
    try {
      await saveSupplier(db, {
        id: supplier?.id,
        name,
        phone,
        address,
      })
      toast.show(isEdit ? 'Data supplier diperbarui' : 'Supplier berhasil ditambahkan')
      onClose()
    } catch (e) {
      setError(e instanceof SupplierError ? e.message : 'Gagal menyimpan data supplier.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title={isEdit ? `Ubah Supplier: ${supplier.name}` : 'Tambah Supplier Baru'}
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
            id="btn-simpan-supplier"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan Supplier'}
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
          <label className="field-label">Nama Supplier / Distributor *</label>
          <input
            className="input"
            placeholder="mis. PT Indofood, Agen Beras Makmur, CV Sumber Rejeki"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="field">
          <label className="field-label">Nomor Telepon / Kontak Sales</label>
          <input
            className="input"
            placeholder="mis. 081234567890 / Pak Budi (Sales)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="field">
          <label className="field-label">Alamat / Lokasi Gudang</label>
          <textarea
            className="input"
            rows={2}
            placeholder="Alamat distributor atau catatan pengantaran"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
