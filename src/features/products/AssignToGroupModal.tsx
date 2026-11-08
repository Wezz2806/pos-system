import { useState } from 'react'
import { db } from '../../db/db'
import type { ProductGroup } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { assignProductToGroup, ProductError, saveProductGroup } from '../../services/products'
import type { ProductRow } from './useProductData'

interface Props {
  open: boolean
  row?: ProductRow
  groups: ProductGroup[]
  onClose: () => void
}

export function AssignToGroupModal({ open, row, groups, onClose }: Props) {
  const toast = useToast()
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [selectedGroupId, setSelectedGroupId] = useState<number | undefined>(groups[0]?.id)
  const [newGroupName, setNewGroupName] = useState('')
  const [variantName, setVariantName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!open || !row) return null

  const handleSubmit = async () => {
    setError('')
    const cleanVariant = variantName.trim()
    if (!cleanVariant) {
      setError('Nama varian rasa (mis. "Jeruk Manis", "Ayam Bawang") wajib diisi.')
      return
    }

    setIsSubmitting(true)
    try {
      let targetGroupId = selectedGroupId
      if (mode === 'new') {
        const cleanGroupName = newGroupName.trim()
        if (!cleanGroupName) {
          setError('Nama grup produk baru wajib diisi (mis. "NutriSari", "Indomie").')
          setIsSubmitting(false)
          return
        }
        targetGroupId = await saveProductGroup(db, {
          name: cleanGroupName,
          categoryId: row.product.categoryId,
        })
      }

      if (!targetGroupId) {
        setError('Pilih grup tujuan atau buat grup baru.')
        setIsSubmitting(false)
        return
      }

      await assignProductToGroup(db, row.product.id!, targetGroupId, cleanVariant)
      toast.show(`Produk "${row.product.name}" berhasil digabungkan ke dalam grup!`, 'success')
      onClose()
    } catch (e) {
      setError(e instanceof ProductError ? e.message : 'Gagal memasukkan produk ke grup.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      open
      title="Masukkan Produk ke Grup Varian"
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
            id="btn-konfirmasi-masuk-grup"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan ke Grup'}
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

        <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
          <div className="cell-sub">Produk yang akan digabungkan:</div>
          <div className="cell-main" style={{ fontSize: '15px', fontWeight: 700 }}>
            {row.product.name}
          </div>
          <div className="cell-sub">
            Stok saat ini: {row.product.stock} {row.product.baseUnit} · Data stok, HPP, dan riwayat transaksi tetap utuh.
          </div>
        </div>

        {/* Pilihan: Grup yang ada vs Baru */}
        <div className="field">
          <label className="field-label">Grup Produk Tujuan</label>
          <div className="segmented" style={{ marginBottom: 8 }}>
            <button
              type="button"
              className={mode === 'existing' ? 'active' : ''}
              onClick={() => setMode('existing')}
              disabled={groups.length === 0}
            >
              Pilih Grup yang Sudah Ada ({groups.length})
            </button>
            <button
              type="button"
              className={mode === 'new' ? 'active' : ''}
              onClick={() => setMode('new')}
            >
              + Buat Grup Baru
            </button>
          </div>

          {mode === 'existing' && groups.length > 0 ? (
            <select
              className="select"
              value={selectedGroupId ?? ''}
              onChange={(e) => setSelectedGroupId(Number(e.target.value))}
              id="select-grup-tujuan"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="input"
              placeholder="mis. NutriSari, Indomie, Pop Ice"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              autoFocus={mode === 'new'}
              id="input-nama-grup-baru"
            />
          )}
        </div>

        {/* Nama Varian Rasa */}
        <div className="field">
          <label className="field-label">
            Nama Varian / Rasa untuk Produk Ini <span style={{ color: 'var(--danger)' }}>*</span>
          </label>
          <input
            className="input"
            placeholder="mis. Jeruk Manis, Ayam Bawang, Coklat"
            value={variantName}
            onChange={(e) => setVariantName(e.target.value)}
            id="input-nama-varian-produk"
          />
          <span className="field-hint">
            Nama pembeda di dalam grup tersebut.
          </span>
        </div>
      </div>
    </Modal>
  )
}
