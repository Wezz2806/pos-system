import { useState } from 'react'
import { Modal } from '../../components/Modal'
import { InputRupiah } from '../../components/InputRupiah'
import { Icon } from '../../components/Icon'
import { formatRupiah } from '../../domain/money'
import { isBelowCost } from '../../domain/pricing'
import type { CartItemDraft } from '../../services/sales'

interface Props {
  item?: CartItemDraft
  onSave: (newPrice: number, isCustom: boolean) => void
  onClose: () => void
}

export function CustomPriceModal(props: Props) {
  if (!props.item) return null
  return <CustomPriceInner key={`${props.item.productId}-${props.item.productUnitId}`} item={props.item} onSave={props.onSave} onClose={props.onClose} />
}

function CustomPriceInner({
  item,
  onSave,
  onClose,
}: {
  item: CartItemDraft
  onSave: (newPrice: number, isCustom: boolean) => void
  onClose: () => void
}) {
  const [price, setPrice] = useState(item.price)

  const modalCost = item.costPerBase * item.conversion
  const belowCost = isBelowCost(price, item.costPerBase, item.conversion)
  const isChangedFromList = price !== item.listPrice

  const handleReset = () => {
    onSave(item.listPrice, false)
    onClose()
  }

  const handleApply = () => {
    onSave(price, isChangedFromList)
    onClose()
  }

  return (
    <Modal
      open
      title={`Atur Harga Khusus: ${item.productName}`}
      onClose={onClose}
      footer={
        <>
          {item.isCustomPrice && (
            <button className="btn btn-ghost" onClick={handleReset}>
              Kembalikan ke Harga Normal ({formatRupiah(item.listPrice)})
            </button>
          )}
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn btn-primary" onClick={handleApply}>
            Terapkan
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
          <div className="row">
            <div>
              <div className="cell-main">{item.productName}</div>
              <div className="cell-sub">Satuan: {item.unitName} (isi {item.conversion})</div>
            </div>
            <span className="spacer" />
            <div className="text-right">
              <div className="cell-sub">Harga Normal ({item.unitName})</div>
              <div className="cell-main num">{formatRupiah(item.listPrice)}</div>
            </div>
          </div>
        </div>

        <div className="field">
          <label className="field-label">Harga Satuan yang Dikenakan</label>
          <InputRupiah value={price} onChange={setPrice} autoFocus />
          <span className="field-hint">
            Harga modal (HPP): <strong>{formatRupiah(modalCost)}</strong> per {item.unitName}
          </span>
        </div>

        {belowCost && (
          <div className="notice notice-warning">
            <Icon name="alert" size={18} />
            <div>
              <strong>Peringatan Rugi:</strong> Harga jual ({formatRupiah(price)}) lebih rendah dari harga modal ({formatRupiah(modalCost)}).
            </div>
          </div>
        )}

        {isChangedFromList && (
          <div className="notice notice-info">
            <Icon name="tag" size={18} />
            <div>Item ini akan ditandai dengan harga khusus dan tidak terpengaruh jika tier harga transaksi diubah.</div>
          </div>
        )}
      </div>
    </Modal>
  )
}
