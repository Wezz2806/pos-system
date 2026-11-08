import { formatRupiah } from '../../domain/money'

export interface RankBarItem {
  id: string | number
  label: string
  value: number
  hint?: string
}

interface Props {
  items: RankBarItem[]
  ariaLabel: string
}

/** Peringkat horizontal (HTML/CSS) — mudah diakses & responsif. */
export function RankBars({ items, ariaLabel }: Props) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <ol className="rank-bars" aria-label={ariaLabel}>
      {items.map((it, idx) => (
        <li key={it.id} className="rank-row">
          <span className="rank-pos num">{idx + 1}</span>
          <div className="rank-main">
            <div className="rank-head">
              <span className="rank-label">{it.label}</span>
              <span className="rank-value num">{formatRupiah(it.value)}</span>
            </div>
            <div className="rank-track" aria-hidden="true">
              <div className="rank-fill" style={{ inlineSize: `${(it.value / max) * 100}%` }} />
            </div>
            {it.hint && <div className="cell-sub">{it.hint}</div>}
          </div>
        </li>
      ))}
    </ol>
  )
}
