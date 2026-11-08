import { useState } from 'react'
import { db } from '../db/db'
import { Modal } from './Modal'
import { Icon } from './Icon'
import { useToast } from './toastContext'
import {
  exportData,
  DATASET_LABELS,
  type ExportDataset,
  type ExportFormat,
} from '../services/exportData'
import { endOfDayISO, startOfDayISO } from '../domain/date'

interface Props {
  open: boolean
  onClose: () => void
  initialDataset?: ExportDataset
}

type PeriodOption = 'all' | 'today' | '7days' | '30days' | 'this_month'

export function ExportModal({ open, onClose, initialDataset = 'products' }: Props) {
  if (!open) return null
  return <ExportModalInner initialDataset={initialDataset} onClose={onClose} />
}

function ExportModalInner({
  initialDataset,
  onClose,
}: {
  initialDataset: ExportDataset
  onClose: () => void
}) {
  const toast = useToast()
  const [dataset, setDataset] = useState<ExportDataset>(initialDataset)
  const [format, setFormat] = useState<ExportFormat>('xlsx')
  const [period, setPeriod] = useState<PeriodOption>('all')
  const [isExporting, setIsExporting] = useState(false)

  const hasDateFilter = ['sales', 'purchases', 'movements', 'write_offs', 'all'].includes(dataset)

  const handleRunExport = async () => {
    setIsExporting(true)
    try {
      let startDate: string | undefined
      let endDate: string | undefined

      const now = new Date()
      if (period === 'today') {
        startDate = startOfDayISO(now)
        endDate = endOfDayISO(now)
      } else if (period === '7days') {
        const past = new Date(now)
        past.setDate(past.getDate() - 7)
        startDate = startOfDayISO(past)
        endDate = endOfDayISO(now)
      } else if (period === '30days') {
        const past = new Date(now)
        past.setDate(past.getDate() - 30)
        startDate = startOfDayISO(past)
        endDate = endOfDayISO(now)
      } else if (period === 'this_month') {
        startDate = startOfDayISO(new Date(now.getFullYear(), now.getMonth(), 1))
        endDate = endOfDayISO(now)
      }

      const res = await exportData(db, {
        dataset,
        format,
        startDate,
        endDate,
      })

      toast.show(
        `Berhasil mengekspor ${res.rowsCount} data ke berkas ${res.filename}`,
        'success',
      )
      onClose()
    } catch {
      toast.show('Gagal mengekspor data.', 'error')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Modal
      open
      large
      title="Ekspor Data Toko"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={isExporting}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleRunExport}
            disabled={isExporting}
            id="btn-konfirmasi-ekspor"
          >
            <Icon name="download" size={16} />
            {isExporting
              ? 'Menyiapkan berkas…'
              : `Unduh Berkas .${format.toUpperCase()}`}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: '18px' }}>
        <div className="notice notice-info">
          <Icon name="download" size={18} />
          <div>
            Pilih jenis data dan format yang diinginkan. Berkas hasil ekspor dapat dibuka langsung di{' '}
            <strong>Microsoft Excel, Google Sheets, WPS Office,</strong> maupun aplikasi spreadsheet lainnya.
          </div>
        </div>

        {/* 1. Pilih Format Berkas */}
        <div className="field">
          <span className="field-label" style={{ fontWeight: 700 }}>
            Format File Ekspor *
          </span>
          <div className="segmented" style={{ width: '100%' }}>
            <button
              type="button"
              className={format === 'xlsx' ? 'active' : ''}
              onClick={() => setFormat('xlsx')}
              id="opt-format-xlsx"
            >
              📊 Excel Spreadsheet (.xlsx)
            </button>
            <button
              type="button"
              className={format === 'csv' ? 'active' : ''}
              onClick={() => {
                setFormat('csv')
                if (dataset === 'all') setDataset('products')
              }}
              id="opt-format-csv"
            >
              📄 Comma-Separated Values (.csv)
            </button>
          </div>
          <span className="field-hint">
            {format === 'xlsx'
              ? 'Format .xlsx mendukung kolom rapi berformat teks/angka dan multi-sheet jika memilih Semua Data.'
              : 'Format .csv berstandar UTF-8 BOM, kompatibel dengan segala perangkat dan sistem eksternal.'}
          </span>
        </div>

        {/* 2. Pilih Dataset */}
        <div className="field">
          <label className="field-label" htmlFor="select-dataset" style={{ fontWeight: 700 }}>
            Data yang Ingin Diekspor *
          </label>
          <select
            id="select-dataset"
            className="select"
            value={dataset}
            onChange={(e) => setDataset(e.target.value as ExportDataset)}
          >
            <option value="products">📦 {DATASET_LABELS.products}</option>
            <option value="sales">🛒 {DATASET_LABELS.sales}</option>
            <option value="purchases">🚚 {DATASET_LABELS.purchases}</option>
            <option value="customers">👥 {DATASET_LABELS.customers}</option>
            <option value="suppliers">🏢 {DATASET_LABELS.suppliers}</option>
            <option value="movements">📋 {DATASET_LABELS.movements}</option>
            <option value="write_offs">🗑️ {DATASET_LABELS.write_offs}</option>
            {format === 'xlsx' && (
              <option value="all">📚 {DATASET_LABELS.all} (Multi-Sheet Excel)</option>
            )}
          </select>
        </div>

        {/* 3. Filter Rentang Waktu (jika dataset berkaitan dengan tanggal) */}
        {hasDateFilter && (
          <div className="field">
            <span className="field-label" style={{ fontWeight: 700 }}>
              Periode Waktu
            </span>
            <div className="segmented" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className={period === 'all' ? 'active' : ''}
                onClick={() => setPeriod('all')}
              >
                Semua Waktu
              </button>
              <button
                type="button"
                className={period === 'today' ? 'active' : ''}
                onClick={() => setPeriod('today')}
              >
                Hari Ini
              </button>
              <button
                type="button"
                className={period === '7days' ? 'active' : ''}
                onClick={() => setPeriod('7days')}
              >
                7 Hari Terakhir
              </button>
              <button
                type="button"
                className={period === '30days' ? 'active' : ''}
                onClick={() => setPeriod('30days')}
              >
                30 Hari Terakhir
              </button>
              <button
                type="button"
                className={period === 'this_month' ? 'active' : ''}
                onClick={() => setPeriod('this_month')}
              >
                Bulan Ini
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

