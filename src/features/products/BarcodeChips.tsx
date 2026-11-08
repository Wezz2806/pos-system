import { useState, type KeyboardEvent } from 'react'
import { normalizeBarcode } from '../../domain/barcode'
import { Icon } from '../../components/Icon'

interface Props {
  codes: string[]
  onChange: (codes: string[]) => void
  placeholder?: string
}

/** Input banyak barcode. Scan atau ketik lalu Enter untuk menambah. */
export function BarcodeChips({ codes, onChange, placeholder = 'Scan atau ketik barcode, lalu Enter' }: Props) {
  const [text, setText] = useState('')

  const commit = () => {
    const code = normalizeBarcode(text)
    if (code && !codes.includes(code)) onChange([...codes, code])
    setText('')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault() // jangan kirim form saat scanner menekan Enter
      commit()
    } else if (e.key === 'Backspace' && text === '' && codes.length > 0) {
      onChange(codes.slice(0, -1))
    }
  }

  return (
    <div className="chips">
      {codes.map((c) => (
        <span key={c} className="chip">
          {c}
          <button type="button" aria-label={`Hapus barcode ${c}`} onClick={() => onChange(codes.filter((x) => x !== c))}>
            <Icon name="close" size={12} />
          </button>
        </span>
      ))}
      <input
        data-barcode-input="true"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={commit}
        placeholder={codes.length === 0 ? placeholder : 'Tambah barcode…'}
      />

    </div>
  )
}
