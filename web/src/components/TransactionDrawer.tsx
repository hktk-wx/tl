import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import { todayIso } from '../utils/calc'
import { autoCategoryForItems } from '../utils/category'
import { fmtMoney } from '../utils/format'
import type { PaymentMethod, Tx, TxItem, TxType } from '../lib/types'
import { NumPad, type NumPadKey } from './NumPad'
import ProductPicker from './ProductPicker'
import { ProductForm } from '../pages/Products'

const TYPES: TxType[] = ['sale', 'purchase', 'expense', 'collection', 'repayment']
const PMETHODS: PaymentMethod[] = ['cash', 'wechat', 'alipay', 'card', 'transfer']

const DEFAULT_CAT: Record<TxType, string> = {
  sale: '其他',
  purchase: '其他',
  expense: '其他支出',
  collection: '其他',
  repayment: '其他',
}

const DEFAULT_PM: Record<TxType, PaymentMethod> = {
  sale: 'wechat',
  purchase: 'transfer',
  expense: 'cash',
  collection: 'cash',
  repayment: 'cash',
}

function partnerTypeFor(type: TxType): 'customer' | 'supplier' {
  return type === 'purchase' || type === 'repayment' ? 'supplier' : 'customer'
}

// 商品明细行：选商品 → 自动带出价格，数量和单价都可改
interface ItemRow {
  key: string
  productId: string
  qty: string
  unitPrice: string
}

let rowSeq = 0
const newRowKey = () => `row-${Date.now().toString(36)}-${rowSeq++}`

function itemsFromTx(tx: Tx): ItemRow[] {
  const list: TxItem[] =
    tx.items && tx.items.length > 0
      ? tx.items
      : tx.productId || tx.productName
        ? [{ productId: tx.productId, productName: tx.productName, qty: tx.qty, unitPrice: tx.unitPrice, amount: tx.amount }]
        : []
  return list.map((it) => ({
    key: newRowKey(),
    productId: it.productId ?? '',
    qty: String(it.qty ?? 1),
    unitPrice: it.unitPrice != null ? String(it.unitPrice) : '',
  }))
}

interface FormState {
  type: TxType
  amount: string
  category: string
  items: ItemRow[]
  partnerId: string
  customerName: string
  customerPhone: string
  customerAddress: string
  paymentMethod: PaymentMethod
  isCredit: boolean
  note: string
  date: string
  time: string
}

function emptyForm(): FormState {
  return {
    type: 'sale',
    amount: '',
    category: '油漆',
    items: [],
    partnerId: '',
    customerName: '',
    customerPhone: '',
    customerAddress: '',
    paymentMethod: 'wechat',
    isCredit: false,
    note: '',
    date: todayIso(),
    time: new Date().toTimeString().slice(0, 5),
  }
}

export default function TransactionDrawer({
  open,
  tx,
  onClose,
}: {
  open: boolean
  tx?: Tx
  onClose: () => void
}) {
  const { state, addTx, updateTx, addProduct, addProductCategory, addPartner, updatePartner } = useFinance()
  const [form, setForm] = useState<FormState>(emptyForm)
  const [error, setError] = useState('')
  const [newProductRow, setNewProductRow] = useState<string | null>(null)
  const savingRef = useRef(false)

  useEffect(() => {
    if (!open) return
    if (tx) {
      const p = state.partners.find((x) => x.id === tx.partnerId)
      setForm({
        type: tx.type,
        amount: String(tx.amount),
        category: tx.category,
        items: tx.type === 'sale' || tx.type === 'purchase' ? itemsFromTx(tx) : [],
        partnerId: tx.partnerId ?? '',
        customerName: p?.name ?? tx.partnerName ?? '',
        customerPhone: p?.phone ?? '',
        customerAddress: p?.address ?? '',
        paymentMethod: tx.paymentMethod ?? 'cash',
        isCredit: !!tx.isCredit,
        note: tx.note ?? '',
        date: tx.date,
        time: tx.time ?? new Date().toTimeString().slice(0, 5),
      })
    } else {
      setForm(emptyForm())
    }
    setError('')
    setNewProductRow(null)
    savingRef.current = false
  }, [open, tx])

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const partners = useMemo(() => {
    // 按最近一次交易时间倒序：最近用过的客户/供应商排最前
    const lastUsed = new Map<string, string>()
    for (const t of state.transactions) {
      if (!t.partnerId) continue
      const k = `${t.date} ${t.time ?? ''}`
      if (!lastUsed.has(t.partnerId) || k > (lastUsed.get(t.partnerId) ?? '')) {
        lastUsed.set(t.partnerId, k)
      }
    }
    return state.partners
      .filter((p) => p.type === partnerTypeFor(form.type))
      .slice()
      .sort((a, b) => (lastUsed.get(b.id) ?? '').localeCompare(lastUsed.get(a.id) ?? ''))
  }, [state.partners, state.transactions, form.type])
  const products = useMemo(() => state.products.filter((p) => p.active), [state.products])
  const autoCategory = useMemo(() => autoCategoryForItems(form.items, products), [form.items, products])

  useEffect(() => {
    if (!autoCategory) return
    setForm((f) => (f.category === autoCategory ? f : { ...f, category: autoCategory }))
  }, [autoCategory])

  const isGoods = form.type === 'sale' || form.type === 'purchase'
  const usingItems = isGoods && form.items.length > 0
  const itemsTotal = form.items.reduce(
    (s, r) => s + (parseFloat(r.qty) || 0) * (parseFloat(r.unitPrice) || 0),
    0,
  )

  function switchType(t: TxType) {
    setForm((f) => ({
      ...f,
      type: t,
      category: DEFAULT_CAT[t],
      paymentMethod: DEFAULT_PM[t],
      partnerId: '',
      customerName: '',
      customerPhone: '',
      customerAddress: '',
      isCredit: false,
      items: [],
      amount: '',
    }))
  }

  function addRow() {
    setForm((f) => ({
      ...f,
      items: [...f.items, { key: newRowKey(), productId: '', qty: '1', unitPrice: '' }],
    }))
  }

  function removeRow(key: string) {
    setForm((f) => ({ ...f, items: f.items.filter((r) => r.key !== key) }))
    setNewProductRow((k) => (k === key ? null : k))
  }

  /** 进货时直接新增商品：先补一行空明细，再打开商品建档表单。 */
  function openNewProduct() {
    const key = newRowKey()
    setForm((f) => ({
      ...f,
      items: [...f.items, { key, productId: '', qty: '1', unitPrice: '' }],
    }))
    setNewProductRow(key)
  }

  function setRow(key: string, patch: Partial<ItemRow>) {
    setForm((f) => ({ ...f, items: f.items.map((r) => (r.key === key ? { ...r, ...patch } : r)) }))
  }

  function pickProduct(key: string, id: string) {
    const p = products.find((x) => x.id === id)
    const price = p ? (form.type === 'purchase' ? p.prices.cost : p.prices.retail) : ''
    setRow(key, { productId: id, unitPrice: price === '' ? '' : String(price) })
  }

  function pickCustomer(id: string) {
    const p = state.partners.find((x) => x.id === id)
    setForm((f) => ({
      ...f,
      partnerId: id,
      customerName: p?.name ?? '',
      customerPhone: p?.phone ?? '',
      customerAddress: p?.address ?? '',
    }))
  }

  function onNumKey(k: NumPadKey) {
    setForm((f) => {
      let a = f.amount
      if (k === 'clear') a = ''
      else if (k === 'back') a = a.slice(0, -1)
      else if (k === '.') {
        if (a.includes('.')) return f
        a = a === '' ? '0.' : a + '.'
      } else a = a + k
      if (a.includes('.')) {
        const [i, d] = a.split('.')
        a = i + '.' + (d ?? '').slice(0, 2)
      }
      if (a.length > 9) a = a.slice(0, 9)
      return { ...f, amount: a }
    })
  }

  function save() {
    if (savingRef.current) return
    const goods = form.type === 'sale' || form.type === 'purchase'
    let amount = 0
    let items: TxItem[] | undefined

    if (goods && form.items.length > 0) {
      items = form.items.map((r) => {
        const p = products.find((x) => x.id === r.productId)
        const qty = parseFloat(r.qty)
        const unitPrice = parseFloat(r.unitPrice)
        return {
          productId: r.productId || undefined,
          productName: p?.name,
          qty: isNaN(qty) ? 0 : qty,
          unitPrice: isNaN(unitPrice) ? 0 : unitPrice,
          amount: (isNaN(qty) ? 0 : qty) * (isNaN(unitPrice) ? 0 : unitPrice),
        }
      })
      if (items.some((it) => !it.productId)) {
        setError(content.bookkeeping.pickProductError)
        return
      }
      if (items.some((it) => !it.qty || it.qty <= 0)) {
        setError(content.bookkeeping.qtyError)
        return
      }
      amount = Math.round(items.reduce((s, it) => s + it.amount, 0) * 100) / 100
    } else {
      amount = parseFloat(form.amount)
    }

    if (!amount || amount <= 0) {
      setError(content.bookkeeping.amountError)
      return
    }

    let partnerId = form.partnerId || undefined
    let partnerName = state.partners.find((p) => p.id === form.partnerId)?.name
    if (form.type === 'sale') {
      const name = form.customerName.trim()
      const phone = form.customerPhone.trim()
      const address = form.customerAddress.trim()
      if (!name) {
        setError(content.bookkeeping.customerNameRequired)
        return
      }
      if (!phone) {
        setError(content.bookkeeping.customerPhoneRequired)
        return
      }
      if (!address) {
        setError(content.bookkeeping.customerAddressRequired)
        return
      }
      const matched =
        state.partners.find((p) => p.id === form.partnerId && p.type === 'customer') ??
        state.partners.find((p) => p.type === 'customer' && p.phone === phone)
      if (matched) {
        if (matched.name !== name || (matched.phone ?? '') !== phone || (matched.address ?? '') !== address) {
          updatePartner(matched.id, { name, phone, address })
        }
        partnerId = matched.id
        partnerName = name
      } else {
        partnerId = addPartner({ name, type: 'customer', phone, address })
        partnerName = name
      }
    }
    if (form.isCredit && !partnerId) {
      setError(content.bookkeeping.creditNeedPartner)
      return
    }
    savingRef.current = true
    const first = items?.[0]
    const payload = {
      type: form.type,
      category: form.category,
      amount,
      date: form.date,
      time: form.time,
      items,
      productId: first?.productId,
      productName: items
        ? items.map((it) => it.productName ?? '').filter(Boolean).join('、')
        : undefined,
      qty: items ? (items.length === 1 ? first?.qty : items.reduce((s, it) => s + (it.qty ?? 0), 0)) : undefined,
      unitPrice: items && items.length === 1 ? first?.unitPrice : undefined,
      paymentMethod: form.type === 'expense' ? undefined : form.paymentMethod,
      partnerId,
      partnerName,
      isCredit: form.isCredit || undefined,
      note: form.note.trim() || undefined,
    }
    if (tx) updateTx(tx.id, payload)
    else addTx(payload)
    onClose()
  }

  if (!open) return null

  const newProductRowData = newProductRow ? form.items.find((r) => r.key === newProductRow) : undefined
  const amountDisplay = usingItems
    ? String(Math.round(itemsTotal * 100) / 100)
    : form.amount === ''
      ? '0'
      : form.amount

  return (
    <>
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-[fade-in_0.2s_ease] bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92vh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl animate-[sheet-up_0.3s_ease] dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-xl md:rounded-2xl md:animate-[modal-in_0.25s_ease_forwards]">
        {/* 头部 */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div className="mx-auto h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700 md:hidden" />
          <h2 className="hidden text-base font-bold text-ink dark:text-white md:block">
            {tx ? content.bookkeeping.edit : content.bookkeeping.new}
          </h2>
          <button
            onClick={onClose}
            aria-label={content.bookkeeping.cancel}
            className="ml-auto flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 md:ml-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* 类型切换 */}
          <div className="mb-4 grid grid-cols-5 gap-1.5">
            {TYPES.map((t) => (
              <button
                key={t}
                onClick={() => switchType(t)}
                className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                  form.type === t ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {content.txTypes[t]}
              </button>
            ))}
          </div>

          {/* 商品明细（销售/进货，可添加多种商品） */}
          {isGoods && (
            <div className="mb-4">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{content.bookkeeping.items}</span>
                <div className="flex items-center gap-1.5">
                  {form.type === 'purchase' && (
                    <button
                      type="button"
                      onClick={openNewProduct}
                      className="flex items-center gap-1 rounded-lg bg-brand/10 px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand/20"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
                      新增商品
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addRow}
                    className="flex items-center gap-1 rounded-lg bg-brand/10 px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand/20"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
                    {content.bookkeeping.addItem}
                  </button>
                </div>
              </div>

              {form.items.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-400 dark:bg-slate-800">
                  {content.bookkeeping.itemsHint}
                </p>
              ) : (
                <div className="space-y-2">
                  {form.items.map((r, idx) => {
                    const line = (parseFloat(r.qty) || 0) * (parseFloat(r.unitPrice) || 0)
                    return (
                      <div key={r.key} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] text-slate-500 dark:bg-slate-800">
                            {idx + 1}
                          </span>
                          <ProductPicker
                            products={products}
                            productCategories={state.productCategories}
                            value={r.productId}
                            onChange={(id) => pickProduct(r.key, id)}
                            onAddCategory={addProductCategory}
                            onCreateProduct={form.type === 'purchase' ? () => setNewProductRow(r.key) : undefined}
                            placeholder={content.bookkeeping.selectProduct}
                          />
                          <button
                            type="button"
                            onClick={() => removeRow(r.key)}
                            aria-label={content.bookkeeping.delete}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-danger/10 hover:text-danger"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                          <div>
                            <div className="mb-1 text-[11px] text-slate-400">{content.bookkeeping.qty}</div>
                            <input
                              value={r.qty}
                              inputMode="decimal"
                              onChange={(e) => setRow(r.key, { qty: e.target.value })}
                              className="field-input w-full text-center font-mono"
                              aria-label={content.bookkeeping.qty}
                            />
                          </div>
                          <div>
                            <div className="mb-1 text-[11px] text-slate-400">{content.bookkeeping.unitPrice}</div>
                            <input
                              value={r.unitPrice}
                              inputMode="decimal"
                              placeholder="0"
                              onChange={(e) => setRow(r.key, { unitPrice: e.target.value })}
                              className="field-input w-full text-center font-mono"
                              aria-label={content.bookkeeping.unitPrice}
                            />
                          </div>
                          <div className="text-right">
                            <div className="mb-1 text-[11px] text-slate-400">{content.bookkeeping.amount}</div>
                            <div className="font-mono text-sm font-semibold text-ink dark:text-white">{fmtMoney(line)}</div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* 金额读数 + 键盘 */}
          <div className="mb-3 rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-800">
            <div className="text-xs text-slate-400">
              {usingItems ? content.bookkeeping.total : content.bookkeeping.amount}
            </div>
            <div className="font-mono text-4xl font-semibold text-ink dark:text-white">
              {content.currency}
              {amountDisplay}
            </div>
          </div>

          {!usingItems && (
            <div className="mb-4">
              <NumPad onKey={onNumKey} />
            </div>
          )}

          {form.type === 'sale' ? (
            <div className="mb-4 space-y-3">
              <Field label={content.bookkeeping.customerPick}>
                <select
                  value={form.partnerId}
                  onChange={(e) => pickCustomer(e.target.value)}
                  className="field-select"
                >
                  <option value="">{content.bookkeeping.customerNew}</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}{p.phone ? ` · ${p.phone}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={`${content.bookkeeping.customerName} *`}>
                  <input
                    value={form.customerName}
                    onChange={(e) => set('customerName', e.target.value)}
                    className="field-input"
                    placeholder={content.bookkeeping.customerName}
                  />
                </Field>
                <Field label={`${content.bookkeeping.customerPhone} *`}>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={form.customerPhone}
                    onChange={(e) => set('customerPhone', e.target.value)}
                    className="field-input"
                    placeholder={content.bookkeeping.customerPhone}
                  />
                </Field>
              </div>
              <Field label={`${content.bookkeeping.customerAddress} *`}>
                <input
                  value={form.customerAddress}
                  onChange={(e) => set('customerAddress', e.target.value)}
                  className="field-input"
                  placeholder={content.bookkeeping.customerAddress}
                />
              </Field>
            </div>
          ) : (
            <div className="mb-4">
              <Field label={content.bookkeeping.partner}>
                <select
                  value={form.partnerId}
                  onChange={(e) => set('partnerId', e.target.value)}
                  className="field-select"
                >
                  <option value="">选择往来对象</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}

          {form.type !== 'expense' && (
            <div className="mb-4">
              <div className="mb-1.5 text-xs font-medium text-slate-400">{content.bookkeeping.payment}</div>
              <div className="flex flex-wrap gap-1.5">
                {PMETHODS.map((m) => (
                  <button
                    key={m}
                    onClick={() => set('paymentMethod', m)}
                    className={`rounded-lg px-3 py-1.5 text-sm ${
                      form.paymentMethod === m
                        ? 'bg-brand/10 text-brand ring-1 ring-brand'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {content.paymentMethods[m]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(form.type === 'sale' || form.type === 'purchase') && (
            <label className="mb-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800">
              <span className="text-sm font-medium text-ink dark:text-white">{content.bookkeeping.credit}</span>
              <input
                type="checkbox"
                checked={form.isCredit}
                onChange={(e) => set('isCredit', e.target.checked)}
                className="h-5 w-5 accent-[#059669]"
              />
            </label>
          )}

          <div className="mb-2 grid grid-cols-2 gap-3">
            <Field label={content.bookkeeping.date}>
              <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} className="field-input" />
            </Field>
            <Field label="时间">
              <input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} className="field-input" />
            </Field>
          </div>

          {error && <p className="mb-2 text-sm text-danger">{error}</p>}
        </div>

        <div className="border-t border-slate-100 p-4 dark:border-slate-800">
          <button
            onClick={save}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-brand text-base font-semibold text-white shadow-sm hover:bg-brand-600 active:scale-[0.99]"
          >
            {content.bookkeeping.save}
          </button>
        </div>
      </div>
    </div>
    {newProductRow && newProductRowData && (
      <ProductForm
        products={state.products}
        categories={state.productCategories}
        initialCost={parseFloat(newProductRowData.unitPrice) || undefined}
        onAddCategory={addProductCategory}
        onClose={() => setNewProductRow(null)}
        onSave={(data) => {
          const { prices, lowStock, ...fields } = data
          const id = addProduct({ ...fields, prices, active: true, lowStock })
          setRow(newProductRow, { productId: id, unitPrice: String(prices.cost) })
          setNewProductRow(null)
        }}
      />
    )}
    </>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-slate-400">{label}</div>
      {children}
    </div>
  )
}
