import { useMemo, useState } from 'react'
import { content } from '../content'
import { useFinance } from '../store'
import {
  categoryTotals,
  last7Days,
  topProducts,
} from '../utils/calc'
import { fmtDateShort, fmtMoney, fmtPercent } from '../utils/format'
import { Card, PageHeader } from '../components/ui'
import { BarChart, DonutChart, type DonutSlice } from '../components/charts'
import { categoryColor } from '../components/tx'
import { categoryLabel } from '../utils/category'

type Mode = 'sales' | 'expense'

export default function Stats() {
  const { state } = useFinance()
  const [mode, setMode] = useState<Mode>('sales')
  const [active, setActive] = useState(-1)

  const all = state.transactions

  const slices: DonutSlice[] = useMemo(() => {
    const types = mode === 'sales' ? (['sale'] as const) : (['purchase', 'expense'] as const)
    return categoryTotals(all, [...types]).map((s) => ({
      label: categoryLabel(s.category),
      value: s.amount,
      color: categoryColor(s.category),
    }))
  }, [all, mode])

  const total = slices.reduce((s, x) => s + x.value, 0)

  const bars = useMemo(() => last7Days(all), [all])
  const avgExpense = bars.reduce((s, b) => s + b.expense, 0) / bars.length
  const peakIdx = bars.reduce((best, b, i) => (b.sales > bars[best].sales ? i : best), 0)
  const barData = bars.map((b, i) => ({
    label: fmtDateShort(b.date),
    sales: b.sales,
    expense: b.expense,
    isPeak: i === peakIdx && b.sales > 0,
  }))

  const top = useMemo(() => topProducts(all).slice(0, 5), [all])

  return (
    <div>
      <PageHeader title={content.stats.title} sub={content.stats.sub} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-ink dark:text-white">{content.stats.categoryRing}</h3>
            <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['sales', 'expense'] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    mode === m ? 'bg-white text-ink shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500'
                  }`}
                >
                  {content.txTypes[m === 'sales' ? 'sale' : 'expense']}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <DonutChart slices={slices} onHover={setActive} center={active >= 0 && slices[active] ? (
              <div className="text-center">
                <div className="text-xs text-slate-400">{slices[active].label}</div>
                <div className="font-mono text-lg font-semibold text-ink dark:text-white">{fmtMoney(slices[active].value)}</div>
              </div>
            ) : (
              <div className="text-center">
                <div className="text-xs text-slate-400">{content.stats.amount}</div>
                <div className="font-mono text-lg font-semibold text-ink dark:text-white">{fmtMoney(total)}</div>
              </div>
            )} />
            <div className="w-full flex-1 space-y-2">
              {slices.length === 0 && <p className="text-sm text-slate-400">暂无数据</p>}
              {slices.map((s, i) => (
                <div key={i} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${active === i ? 'bg-slate-50 dark:bg-slate-800' : ''}`}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1 text-sm text-slate-600 dark:text-slate-300">{s.label}</span>
                  <span className="font-mono text-sm font-medium text-ink dark:text-white">{fmtMoney(s.value)}</span>
                  <span className="w-11 text-right text-xs text-slate-400">{fmtPercent(s.value / (total || 1))}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 text-base font-bold text-ink dark:text-white">{content.stats.weekBars}</h3>
          <div className="mb-3 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-brand" />销售</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-danger" />支出</span>
            <span className="ml-auto font-mono">{content.stats.dailyAvg} {fmtMoney(Math.round(avgExpense))}</span>
          </div>
          <BarChart data={barData} avg={avgExpense} height={190} />
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 text-base font-bold text-ink dark:text-white">{content.stats.topProducts}</h3>
          {top.length === 0 ? (
            <p className="text-sm text-slate-400">暂无销售记录</p>
          ) : (
            <div className="space-y-2.5">
              {top.map((p, i) => {
                const max = top[0]?.qty || 1
                return (
                  <div key={p.productId} className="flex items-center gap-3">
                    <span className="w-5 text-center font-mono text-sm text-slate-400">{i + 1}</span>
                    <span className="w-32 truncate text-sm font-medium text-ink dark:text-white">{p.name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${(p.qty / max) * 100}%` }} />
                    </div>
                    <span className="font-mono text-sm text-slate-500 dark:text-slate-400">{p.qty}</span>
                  </div>
                )
              })}
            </div>
          )}
        </Card>

      </div>
    </div>
  )
}
