import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Barcode, Camera, FileText, History, Package, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import type { Route } from '../App'
import type { PriceType, Product } from '../lib/types'
import { productInventory, visiblePriceTypes } from '../utils/calc'
import { fmtDate, fmtMoney } from '../utils/format'
import { Card, PageHeader } from '../components/ui'
import { productCategoryColor } from '../components/tx'
import PhotoPriceModal from '../components/PhotoPriceModal'
import BarcodeInput from '../components/BarcodeInput'
import ConfirmDialog from '../components/ConfirmDialog'

const PRICES: PriceType[] = ['cost', 'retail']

export default function Products({ navigate }: { navigate: (r: Route) => void }) {
  const { state, addProduct, updateProduct, saveProductPrices, toggleProductActive, addProductCategory, deleteProduct } = useFinance()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string | 'all'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [form, setForm] = useState<null | { editing?: Product }>(null)
  const [ownerMode, setOwnerMode] = useState(false)
  const [scanOpen, setScanOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null)
  const deleteMode = !!state.settings.deleteMode
  const holdTimer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (holdTimer.current) window.clearTimeout(holdTimer.current)
    },
    [],
  )

  function startOwnerHold() {
    if (ownerMode) return
    if (holdTimer.current) window.clearTimeout(holdTimer.current)
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null
      setOwnerMode(true)
    }, 1200)
  }

  function cancelOwnerHold() {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  const list = useMemo(() => {
    return state.products.filter((p) => {
      if (cat !== 'all' && p.category !== cat) return false
      if (q.trim()) {
        const s = q.trim().toLowerCase()
        const hay = `${p.name}${p.brand}${p.colorCode ?? ''}${p.barcode ?? ''}${p.note ?? ''}`.toLowerCase()
        if (!hay.includes(s)) return false
      }
      return true
    })
  }, [state.products, q, cat])

  return (
    <div>
      <PageHeader
        title={content.products.title}
        sub={content.products.sub}
        titleProps={{
          onPointerDown: startOwnerHold,
          onPointerUp: cancelOwnerHold,
          onPointerLeave: cancelOwnerHold,
          onPointerCancel: cancelOwnerHold,
          onContextMenu: (e) => e.preventDefault(),
          className: 'select-none',
        }}
        right={ownerMode ? (
          <button
            onClick={() => setForm({})}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            {content.products.add}
          </button>
        ) : undefined}
      />

      {ownerMode && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <span>个人视角已解锁：可查看和修改进价，离开本页后自动恢复为仅显示售价。</span>
          <button
            onClick={() => {
              setOwnerMode(false)
              setForm(null)
            }}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
          >
            退出个人视角
          </button>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          onClick={() => setScanOpen(true)}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <Camera className="h-4 w-4" /> {content.products.scanPrice}
        </button>
        <button
          onClick={() => navigate('quote')}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <FileText className="h-4 w-4" /> {content.products.genQuote}
        </button>
        <button
          onClick={() => navigate('labels')}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <Barcode className="h-4 w-4" /> {content.products.printLabels}
        </button>
      </div>

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={content.products.search}
          className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-400"
        />
      </div>
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <Chip active={cat === 'all'} onClick={() => setCat('all')}>全部</Chip>
        {state.productCategories.map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? 'all' : c)}>
            {c}
          </Chip>
        ))}
      </div>

      <div className="space-y-3">
        {list.map((p) => {
          const inv = productInventory(p.id, state)
          const open = selectedId === p.id
          return (
            <Fragment key={p.id}>
              <Card
                onClick={() => setSelectedId(open ? null : p.id)}
                className={`cursor-pointer p-4 transition-shadow hover:shadow-md ${open ? 'ring-2 ring-brand' : ''} ${!p.active ? 'opacity-60' : ''}`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg" style={{ background: `${productCategoryColor(p.category)}1a`, color: productCategoryColor(p.category) }}>
                    <Package className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-ink dark:text-white">{p.name}</span>
                      {!p.active && <span className="text-[10px] text-slate-400">已下架</span>}
                    </div>
                    <div className="truncate text-xs text-slate-400">{p.brand} · {p.spec} · {p.unit}{p.colorCode ? ` · ${p.colorCode}` : ''}</div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono text-sm font-semibold ${inv <= p.lowStock ? 'text-danger' : 'text-brand'}`}>{fmtMoney(p.prices.retail)}</div>
                    <StockBadge inv={inv} low={p.lowStock} />
                  </div>
                </div>
              </Card>
              {open && (
                <ProductDetail
                  product={p}
                  ownerMode={ownerMode}
                  inventory={inv}
                  canDelete={deleteMode}
                  onEdit={() => setForm({ editing: p })}
                  onToggleActive={() => toggleProductActive(p.id)}
                  onDelete={() => setPendingDelete(p)}
                  onPrice={(k, v) => saveProductPrices(p.id, { ...p.prices, [k]: v })}
                />
              )}
            </Fragment>
          )
        })}
      </div>

      {form && ownerMode && (
        <ProductForm
          editing={form.editing}
          products={state.products}
          categories={state.productCategories}
          onAddCategory={addProductCategory}
          onClose={() => setForm(null)}
          onSave={(data) => {
            const { prices, lowStock, ...fields } = data
            if (form.editing) {
              updateProduct(form.editing.id, { ...fields, lowStock })
              saveProductPrices(form.editing.id, prices)
              setSelectedId(form.editing.id)
            } else {
              const id = addProduct({ ...fields, prices, active: true, lowStock })
              setSelectedId(id)
              setCat('all')
              setQ('')
            }
            setForm(null)
          }}
        />
      )}

      {scanOpen && <PhotoPriceModal products={state.products} showCost={ownerMode} onClose={() => setScanOpen(false)} />}
      {pendingDelete && (
        <ConfirmDialog
          title="删除商品？"
          message={`确定删除商品「${pendingDelete.name}」吗？\n该商品的盘点记录会一并删除，相关历史流水仍会保留。删除后无法恢复。`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteProduct(pendingDelete.id)
            if (selectedId === pendingDelete.id) setSelectedId(null)
            if (form?.editing?.id === pendingDelete.id) setForm(null)
            setPendingDelete(null)
          }}
        />
      )}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium ${
        active ? 'bg-brand text-white' : 'border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
      }`}
    >
      {children}
    </button>
  )
}

function StockBadge({ inv, low }: { inv: number; low: number }) {
  if (inv <= 0) return <div className="text-[11px] font-medium text-danger">{content.products.outOfStock}</div>
  if (inv <= low) return <div className="text-[11px] font-medium text-amber-500">{content.products.lowStock} · {inv}</div>
  return <div className="text-[11px] text-slate-400">{content.products.inStock} · {inv}</div>
}

function ProductDetail({
  product,
  ownerMode,
  inventory,
  canDelete,
  onEdit,
  onToggleActive,
  onDelete,
  onPrice,
}: {
  product: Product
  ownerMode: boolean
  inventory: number
  canDelete: boolean
  onEdit: () => void
  onToggleActive: () => void
  onDelete: () => void
  onPrice: (k: PriceType, v: number) => void
}) {
  const editable = ownerMode
  const visible = visiblePriceTypes(ownerMode ? 'management' : 'sales')

  return (
    <Card className="h-fit p-5 lg:sticky lg:top-6">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h3 className="text-lg font-bold text-ink dark:text-white">{product.name}</h3>
          <p className="text-xs text-slate-400">{product.brand} · {product.spec} · {product.unit}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {editable && (
            <button onClick={onEdit} aria-label="编辑商品" title="编辑商品" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {canDelete && (
            <button onClick={onDelete} aria-label="删除商品" title="删除商品" className="flex h-9 w-9 items-center justify-center rounded-lg text-danger hover:bg-danger/10">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mb-1 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800">
        当前库存 <span className={`font-mono font-semibold ${inventory <= product.lowStock ? 'text-danger' : 'text-brand'}`}>{inventory} {product.unit}</span>
      </div>
      {product.barcode && (
        <div className="mb-1 text-xs text-slate-400">
          条码：<span className="font-mono text-slate-500 dark:text-slate-300">{product.barcode}</span>
        </div>
      )}

      <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {PRICES.map((k) => {
          if (!visible.includes(k)) return null
          return (
            <PriceRow
              key={k}
              label={content.priceTypes[k]}
              value={product.prices[k]}
              editable={editable}
              onChange={(v) => onPrice(k, v)}
            />
          )
        })}
      </div>

      {editable && (
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-400">
            <History className="h-3.5 w-3.5" /> {content.products.priceHistory}
          </div>
          {product.priceHistory.length === 0 ? (
            <p className="text-xs text-slate-400">{content.products.noHistory}</p>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto text-xs">
              {product.priceHistory.map((h, i) => (
                <div key={i} className="rounded bg-slate-50 px-2 py-1.5 dark:bg-slate-800">
                  <span className="font-medium text-slate-600 dark:text-slate-300">{content.priceTypes[h.type]}</span>{' '}
                  <span className="font-mono text-slate-400">{fmtMoney(h.from)} → {fmtMoney(h.to)}</span>{' '}
                  <span className="text-slate-400">{fmtDate(h.date)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editable && (
        <button
          onClick={onToggleActive}
          className="mt-4 w-full rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
        >
          {product.active ? content.products.offShelf : content.products.onShelf}
        </button>
      )}
    </Card>
  )
}

function PriceRow({
  label,
  value,
  editable,
  onChange,
}: {
  label: string
  value: number
  editable: boolean
  onChange: (v: number) => void
}) {
  const [v, setV] = useState(String(value))
  useEffect(() => setV(String(value)), [value])
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
      {editable ? (
        <input
          value={v}
          inputMode="decimal"
          onChange={(e) => setV(e.target.value)}
          onBlur={() => {
            const n = parseFloat(v)
            if (!isNaN(n) && n !== value) onChange(n)
            else setV(String(value))
          }}
          className="w-28 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-800"
        />
      ) : (
        <span className="font-mono text-sm font-semibold text-ink dark:text-white">{fmtMoney(value)}</span>
      )}
    </div>
  )
}

export function ProductForm({
  editing,
  initialCost,
  products,
  categories,
  onAddCategory,
  onClose,
  onSave,
}: {
  editing?: Product
  initialCost?: number
  products?: Product[]
  categories: string[]
  onAddCategory: (name: string) => void
  onClose: () => void
  onSave: (data: {
    name: string
    brand: string
    category: string
    spec: string
    unit: string
    colorCode?: string
    barcode?: string
    note?: string
    prices: Record<PriceType, number>
    lowStock: number
  }) => void
}) {
  const [name, setName] = useState(editing?.name ?? '')
  const [brand, setBrand] = useState(editing?.brand ?? '')
  const [category, setCategory] = useState(editing?.category ?? categories[0] ?? '')
  const [spec, setSpec] = useState(
    editing ? ((editing.spec ?? '').match(/^\d+(?:\.\d+)?/)?.[0] ?? '') : '',
  )
  const initialUnit = editing?.unit ?? 'L'
  const [unitChoice, setUnitChoice] = useState(initialUnit === 'L' ? 'L' : '其他')
  const [customUnit, setCustomUnit] = useState(initialUnit === 'L' ? '' : initialUnit)
  const COLOR_PRESETS = ['白', '蓝', '红']
  const initialColor = editing ? (editing.colorCode ?? '') : '白'
  const [colorChoice, setColorChoice] = useState(
    COLOR_PRESETS.includes(initialColor) ? initialColor : '其他',
  )
  const [customColor, setCustomColor] = useState(
    COLOR_PRESETS.includes(initialColor) ? '' : initialColor,
  )
  const [barcode, setBarcode] = useState(editing?.barcode ?? '')
  const [note, setNote] = useState(editing?.note ?? '')
  const [err, setErr] = useState('')
  const [addingCat, setAddingCat] = useState(false)
  const [newCat, setNewCat] = useState('')
  const [prices, setPrices] = useState<Record<PriceType, string>>({
    cost: String(editing?.prices.cost ?? initialCost ?? 0),
    retail: String(editing?.prices.retail ?? 0),
  })
  const [lowStock, setLowStock] = useState(String(editing?.lowStock ?? 5))
  const submittedRef = useRef(false)

  const F = content.products.fields

  function submit() {
    if (!name.trim()) {
      setErr('请输入商品名称')
      return
    }
    const cleanSpec = spec.trim()
    if (!/^\d+(\.\d+)?$/.test(cleanSpec)) {
      setErr('规格请输入数字（如 5、20）')
      return
    }
    const finalUnit = unitChoice === 'L' ? 'L' : customUnit.trim()
    if (!finalUnit) {
      setErr('请输入单位，如 桶、袋、公斤')
      return
    }
    const finalColor = colorChoice === '其他' ? customColor.trim() : colorChoice
    const parsed = {} as Record<PriceType, number>
    for (const k of PRICES) {
      const n = parseFloat(prices[k])
      if (isNaN(n) || n < 0) {
        setErr(`${content.priceTypes[k]}：${content.products.priceInvalid}`)
        return
      }
      parsed[k] = Math.round(n * 100) / 100
    }
    if (parsed.retail <= 0) {
      setErr(content.products.retailRequired)
      return
    }
    if (parsed.cost > parsed.retail) {
      setErr('进价不能高于零售价，请检查价格')
      return
    }
    const code = barcode.trim()
    if (
      code &&
      products?.some(
        (p) => p.id !== editing?.id && (p.barcode ?? '').trim().toLowerCase() === code.toLowerCase(),
      )
    ) {
      setErr('这个条码已经被其他商品使用，请换一个')
      return
    }
    const low = parseFloat(lowStock)
    if (isNaN(low) || low < 0) {
      setErr(content.products.lowStockInvalid)
      return
    }
    if (submittedRef.current) return
    submittedRef.current = true
    onSave({
      name: name.trim(),
      brand: brand.trim() || '无',
      category,
      spec: cleanSpec,
      unit: finalUnit,
      colorCode: finalColor || undefined,
      barcode: code || undefined,
      note: note.trim() || undefined,
      prices: parsed,
      lowStock: Math.round(low * 100) / 100,
    })
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-[fade-in_0.2s_ease] bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[90vh] overflow-y-auto rounded-t-2xl bg-white p-5 animate-[sheet-up_0.3s_ease] dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:rounded-2xl md:animate-[modal-in_0.25s_ease_forwards]">
        <h3 className="mb-4 text-lg font-bold text-ink dark:text-white">{editing ? content.products.edit : content.products.add}</h3>
        <div className="space-y-3">
          <Labeled label={F.name}>
            <input value={name} onChange={(e) => setName(e.target.value)} className="field-input" />
          </Labeled>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label={F.brand}>
              <input value={brand} onChange={(e) => setBrand(e.target.value)} className="field-input" />
            </Labeled>
            <Labeled label={F.category}>
              {addingCat ? (
                <div className="flex gap-1.5">
                  <input
                    autoFocus
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    placeholder={content.bookkeeping.categoryName}
                    className="field-input"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const n = newCat.trim()
                      if (n) {
                        onAddCategory(n)
                        setCategory(n)
                      }
                      setNewCat('')
                      setAddingCat(false)
                    }}
                    className="shrink-0 rounded-lg bg-brand px-2.5 text-xs font-semibold text-white"
                  >
                    确定
                  </button>
                  <button type="button" onClick={() => { setAddingCat(false); setNewCat('') }} className="shrink-0 text-slate-400">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="field-select flex-1">
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddingCat(true)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"
                    aria-label={content.bookkeeping.newCategory}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              )}
            </Labeled>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label={F.spec}>
              <input
                value={spec}
                inputMode="decimal"
                onChange={(e) => setSpec(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'))}
                className="field-input"
                placeholder="数字，如 5、20"
                aria-label={F.spec}
              />
            </Labeled>
            <Labeled label={F.unit}>
              <select
                value={unitChoice}
                onChange={(e) => setUnitChoice(e.target.value)}
                className="field-select"
                aria-label={F.unit}
              >
                <option value="L">L</option>
                <option value="其他">其他</option>
              </select>
              {unitChoice === '其他' && (
                <input
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  className="field-input mt-1.5"
                  placeholder="输入单位，如 桶 / 袋 / 公斤"
                  aria-label="自定义单位"
                />
              )}
            </Labeled>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label={F.colorCode}>
              <select
                value={colorChoice}
                onChange={(e) => setColorChoice(e.target.value)}
                className="field-select"
                aria-label={F.colorCode}
              >
                <option value="白">白</option>
                <option value="蓝">蓝</option>
                <option value="红">红</option>
                <option value="其他">其他 / 自己输入</option>
              </select>
              {colorChoice === '其他' && (
                <input
                  value={customColor}
                  onChange={(e) => setCustomColor(e.target.value)}
                  className="field-input mt-1.5"
                  placeholder="输入色号，如 哑光白"
                  aria-label="自定义色号"
                />
              )}
            </Labeled>
            <Labeled label={F.note}>
              <input value={note} onChange={(e) => setNote(e.target.value)} className="field-input" />
            </Labeled>
          </div>
          <Labeled label={F.barcode}>
            <BarcodeInput
              value={barcode}
              onChange={setBarcode}
              placeholder="厂家条码：扫码/输入；留空自动生成店内码"
              ariaLabel={content.products.fields.barcode}
            />
          </Labeled>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <div className="mb-2 text-xs font-semibold text-slate-400">{content.products.priceSection}</div>
            <div className="grid grid-cols-2 gap-3">
              {PRICES.map((k) => (
                <Labeled key={k} label={content.priceTypes[k]}>
                  <input
                    value={prices[k]}
                    inputMode="decimal"
                    onChange={(e) => setPrices((p) => ({ ...p, [k]: e.target.value }))}
                    className="field-input font-mono"
                    aria-label={content.priceTypes[k]}
                  />
                </Labeled>
              ))}
            </div>
            <div className="mt-3">
              <Labeled label={content.products.lowStockField}>
                <input
                  value={lowStock}
                  inputMode="decimal"
                  onChange={(e) => setLowStock(e.target.value)}
                  className="field-input font-mono"
                  aria-label={content.products.lowStockField}
                />
              </Labeled>
            </div>
          </div>
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
              {content.bookkeeping.cancel}
            </button>
            <button onClick={submit} className="flex-1 rounded-xl bg-brand py-3 text-sm font-semibold text-white">
              {content.bookkeeping.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-slate-400">{label}</div>
      {children}
    </div>
  )
}
