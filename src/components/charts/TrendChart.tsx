import { useId } from 'react'
import { formatRupiah } from '../../domain/money'
import type { TrendPoint } from '../../services/reports'

interface Props {
  points: TrendPoint[]
  /** Nama seri utama (batang) */
  valueLabel: string
  /** Nama seri kedua, opsional */
  secondaryLabel?: string
  ariaLabel: string
  /** Tampilkan garis tren di atas grafik batang (default: false) */
  showLine?: boolean
}

const W = 720
const H = 260
const PAD = { top: 16, right: 12, bottom: 34, left: 54 }

function formatCompact(n: number): string {
  const abs = Math.abs(n)
  const fmt = (v: number, unit: string) =>
    `${(Math.round(v * 10) / 10).toString().replace('.', ',')} ${unit}`
  if (abs >= 1_000_000_000) return fmt(n / 1_000_000_000, 'M')
  if (abs >= 1_000_000) return fmt(n / 1_000_000, 'jt')
  if (abs >= 1_000) return fmt(n / 1_000, 'rb')
  return String(Math.round(n))
}

function niceMax(max: number): number {
  if (max <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(max))
  const n = max / pow
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
  return step * pow
}

export function TrendChart({ points, valueLabel, secondaryLabel, ariaLabel, showLine = false }: Props) {
  const uid = useId()
  const hasSecondary = Boolean(secondaryLabel)
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom

  const maxVal = Math.max(0, ...points.map((p) => p.value))
  const top = niceMax(maxVal)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top)

  const slot = innerW / Math.max(points.length, 1)
  const barW = Math.min(36, Math.max(3, slot * 0.62))
  const x = (i: number) => PAD.left + slot * i + slot / 2
  const y = (v: number) => PAD.top + innerH - (Math.max(v, 0) / top) * innerH

  const labelEvery = Math.max(1, Math.ceil(points.length / 8))
  const linePath = showLine
    ? points
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
        .join(' ')
    : ''

  const pointTooltip = (p: TrendPoint) =>
    `${p.label}: ${valueLabel} ${formatRupiah(p.value)}${
      hasSecondary ? `, ${secondaryLabel} ${formatRupiah(p.secondary)}` : ''
    } (${p.count} transaksi)`

  return (
    <figure className="chart" aria-labelledby={`${uid}-cap`}>
      <div className="chart-legend" id={`${uid}-cap`}>
        <span className="chart-key">
          <i className="chart-swatch bar" /> {valueLabel}
        </span>
        {showLine && (
          <span className="chart-key">
            <i className="chart-swatch line" /> Garis Tren {valueLabel}
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="chart-svg">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              className="chart-grid"
            />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="chart-axis">
              {formatCompact(t)}
            </text>
          </g>
        ))}

        {points.map((p, i) => (
          <g key={p.key}>
            <rect
              x={x(i) - barW / 2}
              y={y(p.value)}
              width={barW}
              height={Math.max(0, PAD.top + innerH - y(p.value))}
              rx={Math.min(4, barW / 2)}
              className="chart-bar"
            >
              <title>{pointTooltip(p)}</title>
            </rect>
            {i % labelEvery === 0 && (
              <text x={x(i)} y={H - 12} textAnchor="middle" className="chart-axis">
                {p.label}
              </text>
            )}
          </g>
        ))}

        {showLine && points.length > 0 && (
          <>
            <path d={linePath} className="chart-line" fill="none" />
            {points.length <= 31 &&
              points.map((p, i) => (
                <circle key={p.key} cx={x(i)} cy={y(p.value)} r={3.5} className="chart-dot">
                  <title>{pointTooltip(p)}</title>
                </circle>
              ))}
          </>
        )}
      </svg>

      <table className="visually-hidden">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Periode</th>
            <th scope="col">{valueLabel}</th>
            {hasSecondary && <th scope="col">{secondaryLabel}</th>}
            <th scope="col">Transaksi</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <td>{p.label}</td>
              <td>{formatRupiah(p.value)}</td>
              {hasSecondary && <td>{formatRupiah(p.secondary)}</td>}
              <td>{p.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
