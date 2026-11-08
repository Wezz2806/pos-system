import { useState } from 'react'
import { db } from '../../db/db'
import type { Customer } from '../../db/types'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { saveCustomer, CustomerError } from '../../services/customers'

interface Props {
  open: boolean
  customer?: Customer
  onClose: () => void
}

export function CustomerFormModal(props: Props) {
  if (!props.open) return null
  return <CustomerFormInner key={props.customer?.id ?? 'new'} {...props} />
}

function CustomerFormInner({ customer, onClose }: Props) {
  const toast = useToast()
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [address, setAddress] = useState(customer?.address ?? '')
  const [debtLimit, setDebtLimit] = useState(customer?.debtLimit ?? 0)
  const [note, setNote] = useState(customer?.note ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const isEdit = customer !== undefined

  const handleSubmit = async () => {
    setError('')
    if (!name.trim()) {
      setError('Nama pelanggan wajib diisi.')
      return
    }

    setIsSubmitting(true)
    try {
      await saveCustomer(db, {
        id: customer?.id,
        name,
        phone,
        address,
        debtLimit: debtLimit > 0 ? debtLimit : undefined,
        note,
      })
      toast.show(isEdit ? 'Data pelanggan diperbarui' : 'Pelanggan berhasil ditambahkan')
      onClose()
    } catch (e) {
      setError(e instanceof CustomerError ? e.message : 'Gagal menyimpan data pelanggan.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title={isEdit ? `Ubah Pelanggan: ${customer.name}` : 'Tambah Pelanggan Baru'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={isSubmitting} id="btn-simpan-pelanggan">
            {isSubmitting ? 'Menyimpan...' : 'Simpan Pelanggan'}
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
          <label className="field-label">Nama Lengkap Pelanggan *</label>
          <input
            className="input"
            placeholder="mis. Pak Joko, Bu Sari, Warung Bu Sri"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="field">
          <label className="field-label">Nomor WhatsApp / HP</label>
          <input
            className="input"
            placeholder="mis. 081234567890"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <span className="field-hint">Digunakan untuk mengirimkan pesan pengingat tagihan bon via WhatsApp.</span>
        </div>

        <div className="field">
          <label className="field-label">Alamat / RT / Lokasi Rumah</label>
          <input
            className="input"
            placeholder="mis. RT 03 / RW 02 samping masjid"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="field">
          <label className="field-label">Batas Limit Bon (Opsional)</label>
          <InputRupiah value={debtLimit} onChange={setDebtLimit} />
          <span className="field-hint">
            Kosongkan atau isi 0 jika tidak ingin membatasi limit bon. Kasir akan diberi peringatan jika total bon melebihi angka ini.
          </span>
        </div>

        <div className="field">
          <label className="field-label">Catatan Tambahan</label>
          <input
            className="input"
            placeholder="mis. Langganan warung kopi, bayar tiap akhir bulan"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
