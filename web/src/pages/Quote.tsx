import { useState } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import type { Route } from '../App'
import { fmtMoney } from '../utils/format'
import { emptyQuote, loadQuote, saveQuote } from '../lib/quote'
import { Card, PageHeader } from '../components/ui'

export default function Quote({ navigate }: { navigate: (r: Route) => void }) {
  const { state } = useFinance()
  const initial = loadQuote() ?? emptyQuote()
  const [draft, setDraft] = useState(() => ({ ...initial, visibility: 'sales' as const }))
  const [selProduct, setSelProduct] = useState('')

  function addLine() {
    const p = state.products.find((x) => x.id === selProduct)
    if (!p) return
    setDraft((d) => ({
      ...d,
      lines: [...d.lines, { productId: p.id, name: p.name, unit: p.unit, qty: 1, price: p.prices.retail }],
    }))
    setSelProduct('')
  }

  function updateLine(i: number, patch: Partial<{ qty: number; price: number }>) {
    setDraft((d) => ({
      ...d,
      lines: d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)),
    }))
  }

  function removeLine(i: number) {
    setDraft((d) => ({ ...d, lines: d.lines.filter((_, j) => j !== i) }))
  }

  const total = draft.lines.reduce((s, l) => s + l.qty * l.price, 0)

  function generate() {
    if (draft.lines.length === 0) {
      alert('请先添加商品明细')
      return
    }
    saveQuote(draft)
    navigate('print')
  }

  return (
    <div>
      <PageHeader
        title={content.quote.title}
        sub={content.quote.sub}
        right={
          <button onClick={generate} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
            <Printer className="h-4 w-4" /> {content.quote.generate}
          </button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <h3 className="text-sm font-bold text-ink dark:text-white">{content.quote.customer}</h3>
            </div>
            <div className="space-y-3">
              <input value={draft.customer} onChange={(e) => setDraft({ ...draft, customer: e.target.value })} className="field-input" placeholder="客户名称（如：张师傅）" />
              <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className="field-input" placeholder={content.quote.contact} />
              <input value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} className="field-input" placeholder={content.partners.address} />
              <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} className="field-input" placeholder={content.quote.note} />
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <h3 className="text-sm font-bold text-ink dark:text-white">{content.quote.product}</h3>
            </div>
            <div className="mb-4 flex gap-2">
              <select value={selProduct} onChange={(e) => setSelProduct(e.target.value)} className="field-select flex-1">
                <option value="">选择商品…</option>
                {state.products.filter((p) => p.active).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.spec}</option>
                ))}
              </select>
              <button onClick={addLine} disabled={!selProduct} className="flex items-center gap-1 rounded-lg bg-brand/10 px-3 text-sm font-semibold text-brand disabled:opacity-40">
                <Plus className="h-4 w-4" /> {content.quote.addItem}
              </button>
            </div>

            {draft.lines.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">还没有明细行</p>
            ) : (
              <div className="space-y-2">
                {draft.lines.map((l, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink dark:text-white">{l.name}</div>
                      <div className="text-xs text-slate-400">{l.unit}</div>
                    </div>
                    <input
                      type="number" min={0} value={l.qty}
                      onChange={(e) => updateLine(i, { qty: parseFloat(e.target.value) || 0 })}
                      className="w-14 rounded border border-slate-200 bg-white px-1.5 py-1 text-center font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                      aria-label={content.quote.qty}
                    />
                    <PriceSelect
                      value={l.price}
                      onChange={(v) => updateLine(i, { price: v })}
                    />
                    <div className="w-20 text-right font-mono text-sm font-semibold text-ink dark:text-white">
                      {fmtMoney(l.qty * l.price)}
                    </div>
                    <button onClick={() => removeLine(i)} className="text-slate-300 hover:text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card className="h-fit p-5 lg:sticky lg:top-6">
          <div className="text-sm text-slate-400">{content.quote.total}</div>
          <div className="mt-1 font-mono text-3xl font-bold text-ink dark:text-white">{fmtMoney(total)}</div>
          <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-400 dark:border-slate-800">
            {content.visibility.salesHint}
          </div>
          <button onClick={generate} className="mt-4 w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white">
            {content.quote.generate}
          </button>
        </Card>
      </div>
    </div>
  )
}

function PriceSelect({
  value,
  onChange,
}: {
  value: number
  onChange: (v: number) => void
}) {
  return (
    <input
      type="number" min={0} value={value}
      onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      className="w-20 rounded border border-slate-200 bg-white px-1.5 py-1 text-right font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
      aria-label={content.quote.price}
    />
  )
}
