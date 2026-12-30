import { useMemo, useRef, useState } from 'react'
import { ClipboardList, Package, Trash2 } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import { productInventory } from '../utils/calc'
import { Card, PageHeader, Pill } from '../components/ui'
import { productCategoryColor } from '../components/tx'
import ConfirmDialog from '../components/ConfirmDialog'
import type { StockAdjustment } from '../lib/types'

export default function Stock() {
  const { state, addAdjustment, deleteAdjustment } = useFinance()
  const [cat, setCat] = useState<string | 'all'>('all')
  const [adjust, setAdjust] = useState<null | { id: string; name: string; unit: string }>(null)
  const [pendingAdjust, setPendingAdjust] = useState<StockAdjustment | null>(null)
  const deleteMode = !!state.settings.deleteMode

  const list = useMemo(
    () => state.products.filter((p) => cat === 'all' || p.category === cat),
    [state.products, cat],
  )
  const adjustments = useMemo(
    () => [...state.stockAdjustments].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')),
    [state.stockAdjustments],
  )

  return (
    <div>
      <PageHeader title={content.stock.title} sub={content.stock.sub} />
      <div className="mb-3 text-xs text-slate-400">{content.stock.formula}</div>
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <Pill active={cat === 'all'} onClick={() => setCat('all')}>{content.stock.filterAll}</Pill>
        {state.productCategories.map((c) => (
          <Pill key={c} active={cat === c} onClick={() => setCat(cat === c ? 'all' : c)}>
            {c}
          </Pill>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {list.map((p) => {
          const inv = productInventory(p.id, state)
          const low = inv <= p.lowStock
          return (
            <Card key={p.id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg" style={{ background: `${productCategoryColor(p.category)}1a`, color: productCategoryColor(p.category) }}>
                  <Package className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-ink dark:text-white">{p.name}</div>
                  <div className="truncate text-xs text-slate-400">{p.brand} · {p.spec}</div>
                </div>
                <button
                  onClick={() => setAdjust({ id: p.id, name: p.name, unit: p.unit })}
                  className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                >
                  <ClipboardList className="h-3.5 w-3.5" /> {content.stock.adjust}
                </button>
              </div>
              <div className="mt-3 flex items-end justify-between">
                <div>
                  <div className="text-xs text-slate-400">{content.stock.current}</div>
                  <div className={`font-mono text-xl font-bold ${low ? 'text-danger' : 'text-brand'}`}>
                    {inv} <span className="text-xs font-normal text-slate-400">{p.unit}</span>
                  </div>
                </div>
                {low && <span className="rounded-full bg-danger/10 px-2 py-1 text-[11px] font-semibold text-danger">{content.stock.filterAll === '' ? '' : (inv <= 0 ? '缺货' : '低库存')}</span>}
              </div>
            </Card>
          )
        })}
      </div>

      <Card className="mt-6 p-5">
        <h2 className="text-base font-bold text-ink dark:text-white">盘点记录</h2>
        <p className="mt-1 text-xs text-slate-400">库存 = 累计进货 − 累计销售 + 盘点调整</p>
        {adjustments.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">暂无盘点记录</p>
        ) : (
          <div className="mt-2 max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {adjustments.map((a) => {
              const p = state.products.find((x) => x.id === a.productId)
              return (
                <div key={a.id} className="flex items-center gap-3 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
                    <ClipboardList className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink dark:text-white">
                      {p?.name ?? '已删除商品'}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      {a.date} · {a.reason}
                    </div>
                  </div>
                  <div className={`shrink-0 font-mono text-sm font-semibold ${a.qty >= 0 ? 'text-brand' : 'text-danger'}`}>
                    {a.qty >= 0 ? '+' : ''}
                    {a.qty} {p?.unit ?? ''}
                  </div>
                  {deleteMode && (
                    <button
                      onClick={() => setPendingAdjust(a)}
                      aria-label="删除盘点记录"
                      title="删除盘点记录"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {adjust && (
        <AdjustDialog
          product={adjust}
          onClose={() => setAdjust(null)}
          onSave={(qty, reason) => {
            addAdjustment({
              productId: adjust.id,
              qty,
              reason,
              date: new Date().toISOString().slice(0, 10),
            })
            setAdjust(null)
          }}
        />
      )}
      {pendingAdjust && (
        <ConfirmDialog
          title="删除盘点记录？"
          message={`确定删除 ${pendingAdjust.date} 的盘点调整（${pendingAdjust.qty >= 0 ? '+' : ''}${pendingAdjust.qty}）吗？\n删除后库存会按剩余记录重新计算，且无法恢复。`}
          onCancel={() => setPendingAdjust(null)}
          onConfirm={() => {
            deleteAdjustment(pendingAdjust.id)
            setPendingAdjust(null)
          }}
        />
      )}
    </div>
  )
}

function AdjustDialog({
  product,
  onClose,
  onSave,
}: {
  product: { id: string; name: string; unit: string }
  onClose: () => void
  onSave: (qty: number, reason: string) => void
}) {
  const [mode, setMode] = useState<'surplus' | 'deficit'>('surplus')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')
  const submittedRef = useRef(false)

  function submit() {
    const n = parseFloat(qty)
    if (isNaN(n) || n <= 0) {
      setErr('请输入大于 0 的数量')
      return
    }
    if (submittedRef.current) return
    submittedRef.current = true
    onSave(mode === 'surplus' ? n : -n, reason.trim() || '盘点调整')
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-[fade-in_0.2s_ease] bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-5 animate-[sheet-up_0.3s_ease] dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-md md:rounded-2xl md:animate-[modal-in_0.25s_ease_forwards]">
        <h3 className="mb-1 text-lg font-bold text-ink dark:text-white">{content.stock.adjust}</h3>
        <p className="mb-4 text-sm text-slate-400">{product.name}</p>
        <div className="mb-3 flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          <button
            onClick={() => setMode('surplus')}
            className={`flex-1 rounded-md py-2 text-sm font-medium ${mode === 'surplus' ? 'bg-white text-brand shadow-sm dark:bg-slate-700' : 'text-slate-500'}`}
          >
            {content.stock.surplus}
          </button>
          <button
            onClick={() => setMode('deficit')}
            className={`flex-1 rounded-md py-2 text-sm font-medium ${mode === 'deficit' ? 'bg-white text-danger shadow-sm dark:bg-slate-700' : 'text-slate-500'}`}
          >
            {content.stock.deficit}
          </button>
        </div>
        <div className="mb-3">
          <div className="mb-1.5 text-xs font-medium text-slate-400">{content.stock.adjustQty}（{product.unit}）</div>
          <input value={qty} inputMode="decimal" onChange={(e) => setQty(e.target.value)} className="field-input" placeholder="0" />
        </div>
        <div className="mb-3">
          <div className="mb-1.5 text-xs font-medium text-slate-400">{content.stock.reason}</div>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className="field-input" placeholder="如：年度盘点 / 破损报废" />
        </div>
        {err && <p className="mb-2 text-sm text-danger">{err}</p>}
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
            {content.bookkeeping.cancel}
          </button>
          <button onClick={submit} className="flex-1 rounded-xl bg-brand py-3 text-sm font-semibold text-white">
            {content.stock.save}
          </button>
        </div>
      </div>
    </div>
  )
}
