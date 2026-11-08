import { forwardRef } from 'react'
import { formatNumber, parseRupiah } from '../domain/money'

interface InputRupiahProps {
  value: number
  onChange: (value: number) => void
  id?: string
  placeholder?: string
  autoFocus?: boolean
  disabled?: boolean
  className?: string
  style?: React.CSSProperties
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
}

/** Input uang: tampil "12.500", nilai yang dilaporkan integer 12500. */
export const InputRupiah = forwardRef<HTMLInputElement, InputRupiahProps>(function InputRupiah(
  { value, onChange, onKeyDown, ...rest },
  ref,
) {
  return (
    <div className="input-rupiah">
      <span className="prefix">Rp</span>
      <input
        ref={ref}
        inputMode="numeric"
        value={value === 0 ? '' : formatNumber(value)}
        onChange={(e) => onChange(parseRupiah(e.target.value))}
        onFocus={(e) => e.target.select()}
        onKeyDown={onKeyDown}
        placeholder="0"
        {...rest}
      />
    </div>
  )
})

