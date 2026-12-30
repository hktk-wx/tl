import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { content } from '../content'
import type { Product } from '../lib/types'
import { productCategoryColor } from './tx'

// 商品选择器：按分类分组、可折叠，支持「新建分类」。
export default function ProductPicker({
  products,
  productCategories,
  value,
  onChange,
  onAddCategory,
  onCreateProduct,
  placeholder,
}: {
  products: Product[]
  productCategories: string[]
  value: string
  onChange: (id: string) => void
  onAddCategory: (name: string) => void
  onCreateProduct?: () => void
  placeholder: string
}) {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const isCollapsed = (key: string) => collapsed[key] !== false
  // 默认收起（undefined 视为收起）；点击分类头时真正取反。
  const toggle = (key: string) => setCollapsed((c) => ({ ...c, [key]: c[key] === false }))
  const [adding, setAdding] = useState(false)
  const [newCat, setNewCat] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const selected = products.find((p) => p.id === value)

  const groups = useMemo(() => {
    const cats = [...productCategories]
    products.forEach((p) => {
      if (p.category && !cats.includes(p.category)) cats.push(p.category)
    })
    return cats
  }, [products, productCategories])

  const byCat = (cat: string) => products.filter((p) => p.category === cat)
  const uncategorized = products.filter((p) => !p.category)

  return (
    <div ref={ref} className="relative flex-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="field-select flex items-center justify-between gap-2 text-left"
      >
        <span className="truncate">{selected ? `${selected.name}（${selected.spec}）` : placeholder}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {groups.map((cat) => {
            const list = byCat(cat)
            if (list.length === 0) return null
            const closed = isCollapsed(cat)
            return (
              <div key={cat}>
                <button
                  type="button"
                  onClick={() => toggle(cat)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: productCategoryColor(cat) }} />
                  <span>{cat}</span>
                  <span className="text-slate-300 dark:text-slate-600">{list.length}</span>
                  <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${closed ? '' : 'rotate-180'}`} />
                </button>
                {!closed && (
                  <div className="mb-1 pl-3">
                    {list.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onChange(p.id)
                          setOpen(false)
                        }}
                        className={`w-full rounded-lg px-2 py-2 text-left ${
                          value === p.id
                            ? 'bg-brand/10 text-brand'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="block truncate text-sm font-medium">{p.name}</span>
                        <span className="text-xs text-slate-400">{p.spec}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          {uncategorized.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => toggle('__none')}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400" />
                <span>{content.bookkeeping.uncategorized}</span>
                <span className="text-slate-300 dark:text-slate-600">{uncategorized.length}</span>
                <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${isCollapsed('__none') ? '' : 'rotate-180'}`} />
              </button>
              {!isCollapsed('__none') && (
                <div className="mb-1 pl-3">
                  {uncategorized.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onChange(p.id)
                        setOpen(false)
                      }}
                      className={`w-full rounded-lg px-2 py-2 text-left text-sm ${
                        value === p.id ? 'bg-brand/10 text-brand' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="block truncate">{p.name}</span>
                      <span className="text-xs text-slate-400">{p.spec}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="mt-1 border-t border-slate-100 pt-1 dark:border-slate-800">
            {onCreateProduct && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onCreateProduct()
                }}
                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-brand hover:bg-brand/5"
              >
                <Plus className="h-4 w-4" /> 新增商品
              </button>
            )}
            {adding ? (
              <div className="flex items-center gap-1 px-1 py-1">
                <input
                  autoFocus
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  placeholder={content.bookkeeping.categoryName}
                  className="field-input flex-1 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newCat.trim()) onAddCategory(newCat.trim())
                    setNewCat('')
                    setAdding(false)
                  }}
                  className="rounded-lg bg-brand px-2.5 py-1.5 text-xs font-semibold text-white"
                >
                  确定
                </button>
                <button type="button" onClick={() => { setAdding(false); setNewCat('') }} className="text-slate-400">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-brand hover:bg-brand/5"
              >
                <Plus className="h-4 w-4" /> {content.bookkeeping.newCategory}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
