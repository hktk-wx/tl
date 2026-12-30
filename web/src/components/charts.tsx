import { useState, type ReactNode } from 'react'

// 通用圆环进度
export function Ring({
  ratio,
  color,
  size = 120,
  stroke = 12,
  track = 'text-slate-200 dark:text-slate-700',
  children,
}: {
  ratio: number
  color: string
  size?: number
  stroke?: number
  track?: string
  children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(ratio, 1))
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={track} stroke="currentColor" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          style={{ transition: 'stroke-dashoffset 0.6s ease, stroke 0.3s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

export interface DonutSlice {
  label: string
  value: number
  color: string
}

const PALETTE = ['#059669', '#0EA5E9', '#E11D48', '#F59E0B', '#8B5CF6', '#14B8A6', '#64748B', '#F97316']

export function DonutChart({
  slices,
  size = 180,
  stroke = 26,
  center,
  palette = PALETTE,
  onHover,
}: {
  slices: DonutSlice[]
  size?: number
  stroke?: number
  center?: ReactNode
  palette?: string[]
  onHover?: (i: number) => void
}) {
  const [active, setActive] = useState(-1)
  const total = slices.reduce((s, x) => s + x.value, 0) || 1
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  let acc = 0
  const colored = slices.map((s, i) => ({ ...s, color: s.color || palette[i % palette.length] }))

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="text-slate-100 dark:text-slate-800" stroke="currentColor" />
        {colored.map((s, i) => {
          const frac = s.value / total
          const len = Math.max(frac * c, 0.001)
          const startLen = acc * c
          acc += frac
          const isActive = active === i
          return (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={isActive ? stroke + 7 : stroke}
              strokeDasharray={`${len} ${c}`}
              strokeDashoffset={-startLen}
              className="cursor-pointer transition-all duration-200"
              onMouseEnter={() => {
                setActive(i)
                onHover?.(i)
              }}
              onMouseLeave={() => {
                setActive(-1)
                onHover?.(-1)
              }}
              onClick={() => setActive(active === i ? -1 : i)}
            />
          )
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">{center}</div>
    </div>
  )
}

export interface BarDatum {
  label: string
  sales: number
  expense: number
  isPeak?: boolean
}

export function BarChart({
  data,
  avg,
  height = 180,
}: {
  data: BarDatum[]
  avg: number
  height?: number
}) {
  const max = Math.max(avg, ...data.map((d) => Math.max(d.sales, d.expense)), 1)
  const slot = 52
  const width = data.length * slot
  const barW = 12
  const padTop = 18
  const chartH = height - 30

  const y = (v: number) => height - padTop - (v / max) * chartH

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ maxHeight: height }}>
      {/* 日均支出虚线 */}
      <line
        x1={0}
        x2={width}
        y1={y(avg)}
        y2={y(avg)}
        stroke="#E11D48"
        strokeWidth="1.2"
        strokeDasharray="4 4"
        opacity={0.6}
      />
      <text x={width - 2} y={y(avg) - 4} textAnchor="end" fontSize="9" fill="#E11D48" opacity={0.8}>
        日均
      </text>
      {data.map((d, i) => {
        const cx = i * slot + slot / 2
        return (
          <g key={i}>
            <rect x={cx - barW - 1} y={y(d.sales)} width={barW} height={height - padTop - y(d.sales)} rx={3} fill="#059669" />
            <rect x={cx + 1} y={y(d.expense)} width={barW} height={height - padTop - y(d.expense)} rx={3} fill="#E11D48" opacity={0.85} />
            {d.isPeak && (
              <g>
                <circle cx={cx - barW / 2} cy={y(d.sales) - 4} r={2.5} fill="#F59E0B" />
                <text x={cx} y={y(d.sales) - 8} textAnchor="middle" fontSize="8" fill="#F59E0B" fontWeight="600">
                  峰值
                </text>
              </g>
            )}
            <text x={cx} y={height - 6} textAnchor="middle" fontSize="9" className="fill-slate-400">
              {d.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
