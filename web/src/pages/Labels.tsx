import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Minus, Plus, Printer, Search } from 'lucide-react'
import JsBarcode from 'jsbarcode'
import { content } from '../content'
import { useFinance } from '../store'
import type { Route } from '../App'
import type { Product } from '../lib/types'
import { Card, PageHeader } from '../components/ui'

const PER_PAGE = 32 // A4：4 列 × 8 行
const COLS = 4
const ROWS = 8

export default function Labels({ navigate }: { navigate: (r: Route) => void }) {
  const { state } = useFinance()
  const [q, setQ] = useState('')
  const [copies, setCopies] = useState<Record<string, number>>({})

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return state.products.filter(
      (p) =>
        p.active &&
        (!s ||
          `${p.name}${p.brand}${p.spec}${p.barcode ?? ''}`.toLowerCase().includes(s)),
    )
  }, [state.products, q])

  const labels = useMemo(
    () =>
      state.products.flatMap((p) =>
        Array.from({ length: copies[p.id] ?? 0 }, () => p),
      ),
    [state.products, copies],
  )
  const pages = useMemo(() => {
    const out: Product[][] = []
    for (let i = 0; i < labels.length; i += PER_PAGE) out.push(labels.slice(i, i + PER_PAGE))
    return out
  }, [labels])

  const setCount = (id: string, n: number) =>
    setCopies((c) => ({ ...c, [id]: Math.max(0, Math.min(99, Math.floor(n) || 0)) }))

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <button
          onClick={() => navigate('products')}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" /> 返回商品
        </button>
        <button
          onClick={() => window.print()}
          disabled={labels.length === 0}
          className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          <Printer className="h-4 w-4" /> 打印标签（{labels.length} 张）
        </button>
      </div>

      <PageHeader
        title="条码标签打印"
        sub="A4 一页 32 张（4 列 × 8 行），每张约 50.5 × 36 mm，商品名称在条码下方"
      />

      <Card className="mb-4 p-4">
        <p className="mb-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          勾选需要打印的商品，可分别调整份数；没勾选的商品不会打印。打印时请选择 A4、缩放 100%，并在浏览器打印设置中关闭「页眉和页脚」。
        </p>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索商品名 / 品牌 / 条码"
              className="w-full bg-transparent py-2 text-sm outline-none"
            />
          </div>
          <button
            onClick={() =>
              setCopies((c) => {
                const next = { ...c }
                for (const p of list) if (!next[p.id]) next[p.id] = 1
                return next
              })
            }
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
          >
            全部选 1 张
          </button>
          <button
            onClick={() => setCopies({})}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
          >
            清空选择
          </button>
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {list.map((p) => {
            const n = copies[p.id] ?? 0
            return (
              <div
                key={p.id}
                className="flex items-center gap-2 rounded-lg border border-slate-100 px-2 py-2 dark:border-slate-800"
              >
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={n > 0}
                    onChange={(e) => setCount(p.id, e.target.checked ? Math.max(1, n) : 0)}
                    className="h-5 w-5 shrink-0 accent-[#059669]"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink dark:text-white">{p.name}</span>
                    <span className="block truncate font-mono text-[11px] text-slate-400">{p.barcode || '无条码'}</span>
                  </span>
                </label>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="少印一张"
                    onClick={() => setCount(p.id, n - 1)}
                    disabled={n <= 0}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-7 text-center font-mono text-sm">{n}</span>
                  <button
                    type="button"
                    aria-label="多印一张"
                    onClick={() => setCount(p.id, n + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )
          })}
          {list.length === 0 && (
            <p className="py-4 text-center text-sm text-slate-400">没有匹配的在售商品</p>
          )}
        </div>
      </Card>

      {labels.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400 dark:bg-slate-800">
          先在上面勾选商品和份数，再点右上角「打印标签」
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-slate-200/70 p-2 dark:bg-slate-800 md:p-4">
          <div className="print-area mx-auto bg-white" style={{ width: '202mm' }}>
            {pages.map((page, pi) => (
              <div
                key={pi}
                className="label-page"
                style={{
                  width: '202mm',
                  height: '289mm',
                  display: 'grid',
                  gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
                  background: '#ffffff',
                  color: '#000000',
                }}
              >
                {Array.from({ length: PER_PAGE }).map((_, i) =>
                  page[i] ? (
                    <LabelCell key={`${page[i].id}-${i}`} product={page[i]} />
                  ) : (
                    <div
                      key={`empty-${i}`}
                      style={{ border: '0.2mm dashed #e2e8f0', boxSizing: 'border-box' }}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function LabelCell({ product }: { product: Product }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.1mm',
        padding: '1.2mm',
        overflow: 'hidden',
        border: '0.2mm dashed #cbd5e1',
        boxSizing: 'border-box',
        minWidth: 0,
      }}
    >
      <LabelBarcode value={product.barcode ?? ''} />
      <div
        title={product.name}
        style={{
          fontSize: '11px',
          lineHeight: 1.25,
          fontWeight: 700,
          textAlign: 'center',
          width: '100%',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {product.name}
      </div>
    </div>
  )
}

function LabelBarcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!ref.current || !value) {
      setFailed(true)
      return
    }
    try {
      JsBarcode(ref.current, value, {
        format: 'CODE128',
        width: 1.15,
        height: 42,
        displayValue: false,
        margin: 0,
        background: '#ffffff',
        lineColor: '#000000',
      })
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [value])

  return (
    <>
      <svg
        ref={ref}
        aria-label={value}
        style={{
          display: failed ? 'none' : 'block',
          width: '100%',
          maxWidth: '46mm',
          height: 'auto',
        }}
      />
      {failed && <span style={{ fontSize: '10px', color: '#b91c1c' }}>条码无法生成</span>}
    </>
  )
}
