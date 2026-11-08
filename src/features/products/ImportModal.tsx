import { useState, type ChangeEvent } from 'react'
import { db } from '../../db/db'
import { Modal } from '../../components/Modal'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import { CSV_TEMPLATE, parseProductCsv, type ImportParseResult } from '../../domain/csv'
import { importProducts, type ImportResult } from '../../services/products'

interface Props {
  open: boolean
  onClose: () => void
}

function downloadTemplate() {
  const blob = new Blob(['\uFEFF' + CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'template-produk.csv'
  a.click()
  URL.revokeObjectURL(url)
}

export function ImportModal({ open, onClose }: Props) {
  const toast = useToast()
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState<ImportParseResult>()
  const [result, setResult] = useState<ImportResult>()
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setFileName('')
    setParsed(undefined)
    setResult(undefined)
  }
  const close = () => {
    reset()
    onClose()
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setResult(undefined)
    setFileName(file.name)
    setParsed(parseProductCsv(await file.text()))
  }

  const run = async () => {
    if (!parsed || parsed.rows.length === 0) return
    setBusy(true)
    try {
      const r = await importProducts(db, parsed.rows)
      setResult(r)
      toast.show(`${r.created} produk diimpor`)
    } catch {
      toast.show('Impor gagal', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      large
      title="Impor Produk dari CSV"
      onClose={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            {result ? 'Selesai' : 'Batal'}
          </button>
          {!result && (
            <button
              className="btn btn-primary"
              onClick={run}
              disabled={busy || !parsed || parsed.rows.length === 0}
              id="btn-jalankan-impor"
            >
              {busy ? 'Mengimpor…' : `Impor ${parsed?.rows.length ?? 0} produk`}
            </button>
          )}
        </>
      }
    >
      <div className="stack">
        <div className="notice notice-info">
          <Icon name="upload" size={18} />
          <div>
            Satu baris = satu produk dengan satu satuan dasar. Kolom wajib: <strong>nama</strong> dan{' '}
            <strong>harga satuan</strong>. Kolom lain: kategori, satuan, modal, harga semi, harga grosir, stok, stok min,
            barcode. Produk atau barcode yang sudah ada akan dilewati.
          </div>
        </div>

        <div className="dropzone">
          <input type="file" accept=".csv,text/csv" onChange={onFile} id="input-file-csv" />
          <p style={{ marginTop: 10 }}>
            {fileName ? `File: ${fileName}` : 'Pilih file CSV (pemisah koma atau titik koma)'}
          </p>
          <button className="btn btn-sm btn-ghost" onClick={downloadTemplate}>
            <Icon name="download" size={14} /> Unduh template
          </button>
        </div>

        {parsed && !result && (
          <>
            <div className="row">
              <span className="badge badge-success">{parsed.rows.length} baris siap diimpor</span>
              {parsed.errors.length > 0 && <span className="badge badge-danger">{parsed.errors.length} baris bermasalah</span>}
            </div>
            {parsed.errors.length > 0 && (
              <div className="notice notice-error">
                <ul>
                  {parsed.errors.slice(0, 8).map((er) => (
                    <li key={`${er.line}-${er.message}`}>
                      Baris {er.line}: {er.message}
                    </li>
                  ))}
                  {parsed.errors.length > 8 && <li>…dan {parsed.errors.length - 8} lainnya</li>}
                </ul>
              </div>
            )}
          </>
        )}

        {result && (
          <div className="stack">
            <span className="badge badge-success">{result.created} produk berhasil dibuat</span>
            {result.skipped.length > 0 && (
              <div className="notice notice-warning">
                <ul>
                  {result.skipped.slice(0, 10).map((s) => (
                    <li key={s.line}>
                      Baris {s.line} ({s.name}): {s.reason}
                    </li>
                  ))}
                  {result.skipped.length > 10 && <li>…dan {result.skipped.length - 10} lainnya dilewati</li>}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
