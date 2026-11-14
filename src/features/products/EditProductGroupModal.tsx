import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import type { Category, Product, ProductGroup } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { ProductError, saveProductGroup } from '../../services/products'

interface Props {
  open: boolean
  group?: ProductGroup
  categories: Category[]
  onClose: () => void
}

export function EditProductGroupModal({ open, group, categories, onClose }: Props) {
  if (!open || !group) return null
  return <EditProductGroupForm key={group.id} group={group} categories={categories} onClose={onClose} />
}

function EditProductGroupForm({
  group,
  categories,
  onClose,
}: {
  group: ProductGroup
  categories: Category[]
  onClose: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState(group.name)
  const [categoryId, setCategoryId] = useState<number | undefined>(group.categoryId)
  const [note, setNote] = useState(group.note ?? '')
  const [allowDecimal, setAllowDecimal] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (group.id) {
      db.products
        .where('groupId')
        .equals(group.id)
        .first()
        .then((p) => {
          if (p) setAllowDecimal(p.allowDecimal ?? false)
        })
    }
  }, [group.id])

  const handleSubmit = async () => {
    setError('')
    const cleanName = name.trim()
    if (!cleanName) {
      setError('Nama grup produk wajib diisi.')
      return
    }

    setIsSubmitting(true)
    try {
      await saveProductGroup(db, {
        id: group.id,
        name: cleanName,
        categoryId,
        note: note.trim() || undefined,
      })

      // Sinkronkan nama dan status curah (allowDecimal) ke seluruh varian dalam grup
      if (group.id) {
        const members = await db.products.where('groupId').equals(group.id).toArray()
        for (const m of members) {
          const updates: Partial<Product> = {
            allowDecimal,
          }
          if (cleanName !== group.name && m.variantName) {
            updates.name = `${cleanName} - ${m.variantName}`
          }
          await db.products.update(m.id!, updates)
        }
      }

      toast.show(`Grup "${cleanName}" berhasil diperbarui!`, 'success')
      onClose()
    } catch (e) {
      setError(e instanceof ProductError ? e.message : 'Gagal memperbarui grup produk.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title={`Ubah Informasi Grup: ${group.name}`}
      onClose={onClose}
      footer={
        <div className="row spacer" style={{ width: '100%' }}>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={isSubmitting}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={isSubmitting}
            id="btn-simpan-ubah-grup"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {error && (
          <div className="notice notice-error">
            <Icon name="alert" size={18} />
            <div>{error}</div>
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="edit-group-name">
            Nama Grup Produk Utama <span style={{ color: 'var(--danger)' }}>*</span>
          </label>
          <input
            id="edit-group-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="mis. NutriSari, Pop Ice, Indomie"
            autoFocus
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="edit-group-category">
            Kategori
          </label>
          <select
            id="edit-group-category"
            className="select"
            value={categoryId ?? ''}
            onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">(Tanpa Kategori)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="edit-group-note">
            Catatan (Opsional)
          </label>
          <input
            id="edit-group-note"
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan tambahan grup..."
          />
        </div>

        <div className="field">
          <span className="field-label">Jenis barang seluruh varian</span>
          <label className="check" style={{ height: 40, marginTop: 4 }}>
            <input
              type="checkbox"
              checked={allowDecimal}
              onChange={(e) => setAllowDecimal(e.target.checked)}
            />
            Curah (seluruh varian dalam grup ini boleh pecahan, mis. ½ kg)
          </label>
          <span className="field-hint">
            Centang jika varian dalam grup ini dijual dalam hitungan desimal/timbangan (mis. beras, telur, minyak curah).
          </span>
        </div>
      </div>
    </Modal>
  )
}
