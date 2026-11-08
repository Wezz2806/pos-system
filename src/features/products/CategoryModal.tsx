import { useState } from 'react'
import { db } from '../../db/db'
import type { Category } from '../../db/types'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { addCategory, deleteCategory, renameCategory } from '../../services/products'

interface Props {
  open: boolean
  categories: Category[]
  /** Jumlah produk per kategori */
  counts: Map<number, number>
  onClose: () => void
}

export function CategoryModal({ open, categories, counts, onClose }: Props) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<number>()
  const [editName, setEditName] = useState('')

  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    try {
      await fn()
      if (okMsg) toast.show(okMsg)
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Terjadi kesalahan', 'error')
    }
  }

  return (
    <Modal open={open} title="Kelola Kategori" onClose={onClose}>
      <div className="stack">
        <div className="row">
          <input
            className="input"
            placeholder="Nama kategori baru"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && name.trim()) run(() => addCategory(db, name).then(() => setName('')), 'Kategori ditambahkan')
            }}
          />
          <button
            className="btn btn-primary"
            disabled={!name.trim()}
            onClick={() => run(() => addCategory(db, name).then(() => setName('')), 'Kategori ditambahkan')}
          >
            Tambah
          </button>
        </div>

        <div>
          {categories.length === 0 && <p className="muted">Belum ada kategori.</p>}
          {categories.map((c) => (
            <div key={c.id} className="cat-row">
              {editingId === c.id ? (
                <>
                  <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => run(() => renameCategory(db, c.id!, editName).then(() => setEditingId(undefined)), 'Kategori diubah')}
                  >
                    Simpan
                  </button>
                  <button className="btn btn-sm" onClick={() => setEditingId(undefined)}>
                    Batal
                  </button>
                </>
              ) : (
                <>
                  <strong>{c.name}</strong>
                  <span className="badge">{counts.get(c.id!) ?? 0} produk</span>
                  <span className="spacer" />
                  <button
                    className="btn btn-ghost btn-sm"
                    aria-label={`Ubah ${c.name}`}
                    onClick={() => {
                      setEditingId(c.id)
                      setEditName(c.name)
                    }}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    aria-label={`Hapus ${c.name}`}
                    onClick={() => run(() => deleteCategory(db, c.id!), 'Kategori dihapus')}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
