import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  ArrowLeft,
  Camera,
  Check,
  Minus,
  Plus,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react'
import { useFinance } from '../store'
import { findProductByBarcode } from '../utils/scan'
import { productInventory, todayIso, topProducts } from '../utils/calc'
import { autoCategoryForItems } from '../utils/category'
import { categoryIcon, productCategoryColor } from '../components/tx'
import { fmtMoney } from '../utils/format'
import { loadWechatQr } from '../lib/paymentQr'
import type { Route } from '../App'
import type { PaymentMethod, Product, TxItem } from '../lib/types'

interface CartLine {
  productId: string
  unitPrice: number
  qty: number
}

const PAY_METHODS: Array<{ key: PaymentMethod; label: string }> = [
  { key: 'cash', label: '现金' },
  { key: 'wechat', label: '微信' },
  { key: 'alipay', label: '支付宝' },
]

/** 语音播报：项目里原本没有，这里新增；不可用时静默跳过。 */
function speak(text: string) {
  try {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'zh-CN'
    u.rate = 1
    window.speechSynthesis.speak(u)
  } catch {
    /* ignore */
  }
}

export default function Pos({ navigate }: { navigate: (r: Route) => void }) {
  const { state, addTx } = useFinance()

  const products = useMemo(() => state.products.filter((p) => p.active), [state.products])
  const customers = useMemo(() => state.partners.filter((p) => p.type === 'customer'), [state.partners])
  const productById = useMemo(() => {
    const m = new Map<string, Product>()
    for (const p of products) m.set(p.id, p)
    return m
  }, [products])

  const [cart, setCart] = useState<CartLine[]>([])
  const [scan, setScan] = useState('')
  const [payment, setPayment] = useState<PaymentMethod>('cash')
  const [isCredit, setIsCredit] = useState(false)
  const [partnerId, setPartnerId] = useState<string | null>(null)
  const [notFound, setNotFound] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [priceEdit, setPriceEdit] = useState<{ productId: string; value: string } | null>(null)
  const [wechatQr, setWechatQr] = useState('')

  const scanRef = useRef<HTMLInputElement>(null)
  const bufferRef = useRef('')
  const lastKeyRef = useRef(0)
  const holdRef = useRef<number | null>(null)

  // 库存一次性算好（避免每个商品各算一遍）
  const inventory = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of state.products) m.set(p.id, productInventory(p.id, state))
    return m
  }, [state])

  // 商品墙排序：销量降序（卖得多的排前面），新商品/未售的按原顺序跟在后面
  const ranked = useMemo(() => {
    const order = new Map<string, number>()
    topProducts(state.transactions).forEach((r, i) => order.set(r.productId, i))
    return [...products].sort((a, b) => {
      const ao = order.has(a.id) ? order.get(a.id)! : Number.MAX_SAFE_INTEGER
      const bo = order.has(b.id) ? order.get(b.id)! : Number.MAX_SAFE_INTEGER
      return ao - bo
    })
  }, [products, state.transactions])

  const categories = useMemo(() => {
    const s = new Set<string>()
    for (const p of products) if (p.category) s.add(p.category)
    return Array.from(s)
  }, [products])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return ranked.filter((p) => {
      if (category && p.category !== category) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || (p.barcode ?? '').toLowerCase().includes(q)
    })
  }, [ranked, search, category])

  const total = Math.round(cart.reduce((s, l) => s + l.qty * l.unitPrice, 0) * 100) / 100

  const addProduct = useCallback(
    (id: string) => {
      setCart((prev) => {
        const i = prev.findIndex((l) => l.productId === id)
        if (i >= 0) return prev.map((l, idx) => (idx === i ? { ...l, qty: l.qty + 1 } : l))
        const p = productById.get(id)
        return [...prev, { productId: id, unitPrice: p?.prices.retail ?? 0, qty: 1 }]
      })
    },
    [productById],
  )

  const changeQty = useCallback((id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.productId === id ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    )
  }, [])

  const removeLine = useCallback((id: string) => {
    setCart((prev) => prev.filter((l) => l.productId !== id))
  }, [])

  function startHold(e: ReactPointerEvent<HTMLElement>, line: CartLine) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (holdRef.current) window.clearTimeout(holdRef.current)
    holdRef.current = window.setTimeout(() => {
      holdRef.current = null
      if ('vibrate' in navigator) navigator.vibrate(15)
      setPriceEdit({ productId: line.productId, value: String(line.unitPrice) })
    }, 1200)
  }
  function cancelHold() {
    if (holdRef.current) {
      window.clearTimeout(holdRef.current)
      holdRef.current = null
    }
  }
  function confirmPriceEdit() {
    if (!priceEdit) return
    const val = Number(priceEdit.value)
    if (!Number.isFinite(val) || val < 0) return
    const rounded = Math.round(val * 100) / 100
    setCart((prev) =>
      prev.map((l) => (l.productId === priceEdit.productId ? { ...l, unitPrice: rounded } : l)),
    )
    setPriceEdit(null)
  }

  // 扫码（或摄像头扫码）结果统一入口
  const handleCodeRef = useRef<(code: string) => void>(() => {})
  handleCodeRef.current = (code: string) => {
    const raw = code.trim()
    if (!raw) return
    const found = findProductByBarcode(products, raw)
    if (found) {
      addProduct(found.id)
      speak(`${found.name}，${fmtMoney(found.prices.retail)}`)
      setScan('')
      requestAnimationFrame(() => scanRef.current?.focus())
    } else {
      setScan('')
      setNotFound(raw)
      requestAnimationFrame(() => scanRef.current?.focus())
    }
  }

  // 扫码枪 = 外接键盘：即便焦点不在条码框，也通过页面级监听收码
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (e.key === 'Enter') {
        e.preventDefault()
        const code = bufferRef.current
        bufferRef.current = ''
        if (code) handleCodeRef.current(code)
        return
      }
      if (e.key.length === 1) {
        e.preventDefault()
        const now = Date.now()
        if (now - lastKeyRef.current > 300) bufferRef.current = ''
        lastKeyRef.current = now
        bufferRef.current += e.key
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  useEffect(() => {
    scanRef.current?.focus()
  }, [])

  useEffect(() => {
    setWechatQr(loadWechatQr())
  }, [payment])

  function onScanKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleCodeRef.current(scan)
    }
  }

  function confirmSale() {
    if (cart.length === 0) return
    if (isCredit && !partnerId) {
      setSuccess(null)
      speak('赊账请先选择客户')
      return
    }
    const items: TxItem[] = cart.map((l) => {
      const p = productById.get(l.productId)
      return {
        productId: l.productId,
        productName: p?.name ?? '',
        qty: l.qty,
        unitPrice: l.unitPrice,
        amount: Math.round(l.qty * l.unitPrice * 100) / 100,
      }
    })
    const partner = customers.find((c) => c.id === partnerId) ?? null
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')

    addTx({
      type: 'sale',
      category: autoCategoryForItems(items, products),
      amount: total,
      date: todayIso(),
      time: `${hh}:${mm}`,
      items,
      productId: items[0].productId,
      productName: items.map((i) => i.productName).join('、'),
      qty: items.reduce((s, i) => s + (i.qty ?? 0), 0),
      paymentMethod: payment,
      partnerId: partner?.id,
      partnerName: partner?.name,
      isCredit,
    })

    const msg = isCredit
      ? `赊账成功，${partner?.name ?? '客户'}欠款 ${fmtMoney(total)}`
      : `收款成功，${fmtMoney(total)}`
    setSuccess(msg)
    speak(msg)
    setCart([])
    setPartnerId(null)
    setIsCredit(false)
    requestAnimationFrame(() => scanRef.current?.focus())
  }

  return (
    <div className="flex flex-col gap-4">
      {/* 顶部：扫码框 */}
      <div className="rounded-2xl border border-brand/30 bg-brand/5 p-4">
        <div className="flex items-center gap-2">
          <ScanLine className="h-5 w-5 shrink-0 text-brand" />
          <div className="relative flex-1">
            <input
              ref={scanRef}
              value={scan}
              onChange={(e) => setScan(e.target.value)}
              onKeyDown={onScanKeyDown}
              inputMode="none"
              enterKeyHint="done"
              autoFocus
              placeholder="扫码枪对着条码扫一下…"
              aria-label="扫码枪输入"
              className="w-full rounded-xl border border-brand/40 bg-white px-4 py-3 pr-12 text-lg font-mono text-ink outline-none focus:ring-2 focus:ring-brand/30"
            />
            {scan && (
              <button
                type="button"
                aria-label="清空扫码框"
                onClick={() => {
                  setScan('')
                  scanRef.current?.focus()
                }}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-slate-500 active:scale-95 dark:bg-slate-700 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          扫码后自动加入下方清单；扫错了点框右边的 × 清空
        </p>
      </div>

      {/* 搜索 + 分类筛选 */}
      <div className="flex flex-col gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              requestAnimationFrame(() => scanRef.current?.focus())
            }
          }}
          placeholder="搜商品名 / 条码…"
          aria-label="搜索商品"
          className="field-input"
        />
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCategory(null)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                category === null
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              全部
            </button>
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(category === c ? null : c)}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                  category === c
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 商品墙 */}
      <section>
        <h2 className="mb-2 text-sm font-bold text-slate-500">商品 · 点一下加 1 件</h2>
        {shown.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-400 dark:bg-slate-800">
            {ranked.length === 0 ? '还没有商品，请先到「商品」页添加' : '没找到匹配的商品'}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {shown.map((p) => {
              const Icon = categoryIcon(p.category)
              const color = productCategoryColor(p.category)
              const stock = inventory.get(p.id) ?? 0
              const low = stock <= p.lowStock
              return (
                <button
                  key={p.id}
                  onClick={() => addProduct(p.id)}
                  className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-transform active:scale-95 dark:border-slate-700 dark:bg-slate-900"
                >
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ background: `${color}1a`, color }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="line-clamp-2 text-sm font-semibold leading-tight text-ink dark:text-white">
                    {p.name}
                  </span>
                  <span className="font-mono text-base font-bold text-brand">
                    {fmtMoney(p.prices.retail)}
                  </span>
                  <span className={`text-[11px] ${low ? 'font-semibold text-danger' : 'text-slate-400'}`}>
                    {low ? `库存 ${stock}（少）` : `库存 ${stock}`}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* 购物车 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-500">已选商品</h2>
          {cart.length > 0 && (
            <button
              onClick={() => setCart([])}
              className="flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" /> 清空
            </button>
          )}
        </div>
        {cart.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-400">扫一下，或点上面的商品</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {cart.map((l) => {
              const p = productById.get(l.productId)
              const name = p?.name ?? l.productId
              const line = Math.round(l.qty * l.unitPrice * 100) / 100
              return (
                <li key={l.productId} className="flex items-center gap-2 py-2.5">
                  <div
                    className="min-w-0 flex-1 select-none"
                    onPointerDown={(e) => startHold(e, l)}
                    onPointerUp={cancelHold}
                    onPointerLeave={cancelHold}
                    onPointerCancel={cancelHold}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <div className="truncate text-sm font-semibold text-ink dark:text-white">{name}</div>
                    <div className="font-mono text-xs text-slate-400">
                      {fmtMoney(l.unitPrice)} × {l.qty} = {fmtMoney(line)}
                    </div>
                    <div className="text-[10px] text-slate-300">长按改价</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => changeQty(l.productId, -1)}
                      aria-label="减少"
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 active:scale-95 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center font-mono text-base font-bold text-ink dark:text-white">
                      {l.qty}
                    </span>
                    <button
                      onClick={() => changeQty(l.productId, 1)}
                      aria-label="增加"
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 active:scale-95 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => removeLine(l.productId)}
                      aria-label="移除"
                      className="ml-1 flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:text-danger dark:text-slate-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="text-sm font-semibold text-slate-500">合计</span>
          <span className="font-mono text-2xl font-bold text-brand">{fmtMoney(total)}</span>
        </div>
      </section>

      {/* 收款 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h2 className="mb-2 text-sm font-bold text-slate-500">收款方式</h2>
        <div className="grid grid-cols-4 gap-2">
          {PAY_METHODS.map((m) => (
            <button
              key={m.key}
              onClick={() => {
                setPayment(m.key)
                setIsCredit(false)
              }}
              className={`rounded-xl border px-2 py-3 text-sm font-semibold transition-colors ${
                payment === m.key && !isCredit
                  ? 'border-brand bg-brand text-white'
                  : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {m.label}
            </button>
          ))}
          <button
            onClick={() => setIsCredit((v) => !v)}
            className={`rounded-xl border px-2 py-3 text-sm font-semibold transition-colors ${
              isCredit
                ? 'border-brand bg-brand text-white'
                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            赊账
          </button>
        </div>

        {payment === 'wechat' && !isCredit && (
          <div className="mt-3 rounded-xl border border-brand/30 bg-brand/5 p-3 text-center">
            {wechatQr ? (
              <>
                <img
                  src={wechatQr}
                  alt="店铺微信收款码"
                  className="mx-auto h-56 w-56 rounded-xl bg-white object-contain p-1"
                />
                <p className="mt-2 text-sm font-semibold text-ink dark:text-white">请顾客扫上面的码付款</p>
                <p className="mt-1 text-xs text-slate-500">看到微信到账提示后，再点下面的「确认收款」</p>
              </>
            ) : (
              <>
                <p className="text-sm text-slate-500">还没有设置微信收款码</p>
                <button
                  onClick={() => navigate('settings')}
                  className="mt-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
                >
                  去设置微信收款码
                </button>
              </>
            )}
          </div>
        )}

        {isCredit && (
          <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <div className="mb-2 text-xs font-semibold text-slate-500">赊账必须选客户：</div>
            {customers.length === 0 ? (
              <p className="text-sm text-slate-400">
                还没有客户，请先到「资产」页添加（点底部「资产」）。
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {customers.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setPartnerId(c.id)}
                    className={`rounded-full border px-3 py-2 text-sm font-medium ${
                      partnerId === c.id
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          onClick={confirmSale}
          disabled={cart.length === 0 || (isCredit && !partnerId)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-4 text-lg font-bold text-white shadow-lg shadow-brand/25 transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          <Check className="h-6 w-6" strokeWidth={3} />
          确认收款 {cart.length > 0 ? fmtMoney(total) : ''}
        </button>
      </section>

      <div className="pb-2 text-center text-xs text-slate-400">
        <button
          onClick={() => navigate('home')}
          className="inline-flex items-center gap-1 font-medium text-slate-500"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> 返回首页
        </button>
      </div>

      {/* 未找到条码弹窗 */}
      {notFound && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl dark:bg-slate-900">
            <div className="mb-2 text-base font-bold text-ink dark:text-white">没找到这个条码</div>
            <div className="mb-4 font-mono text-sm text-slate-500">{notFound}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setNotFound(null)
                  navigate('products')
                }}
                className="rounded-xl bg-brand py-3 text-sm font-semibold text-white"
              >
                去新增商品
              </button>
              <button
                onClick={() => {
                  setNotFound(null)
                  requestAnimationFrame(() => scanRef.current?.focus())
                }}
                className="rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                忽略
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 收款成功提示 */}
      {success && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl dark:bg-slate-900">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-brand/10">
              <Check className="h-8 w-8 text-brand" strokeWidth={3} />
            </div>
            <div className="text-lg font-bold text-ink dark:text-white">{success}</div>
            <button
              onClick={() => setSuccess(null)}
              className="mt-5 w-full rounded-xl bg-brand py-3 text-base font-semibold text-white"
            >
              继续下一单
            </button>
          </div>
        </div>
      )}

      {/* 改单价（只改这一单，不改商品原价） */}
      {priceEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="mb-1 text-base font-bold text-ink dark:text-white">改这一件的单价</div>
            <p className="mb-3 text-xs text-slate-400">只改这一单，商品原来的价格不变</p>
            <input
              value={priceEdit.value}
              onChange={(e) => setPriceEdit({ ...priceEdit, value: e.target.value })}
              inputMode="decimal"
              autoFocus
              type="number"
              step="0.01"
              min="0"
              className="field-input mb-4 text-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setPriceEdit(null)}
                className="rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                取消
              </button>
              <button
                onClick={confirmPriceEdit}
                className="rounded-xl bg-brand py-3 text-sm font-semibold text-white"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
