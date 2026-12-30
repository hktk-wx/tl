// 纯数据变更函数 —— 供 store 与自动化测试复用，保证口径唯一。
import type {
  Credit,
  FinanceState,
  Partner,
  PriceChange,
  PriceType,
  Product,
  StockAdjustment,
  Tx,
  TxInput,
  ProductInput,
} from './types'
import { todayIso } from '../utils/calc'
import { nextInternalBarcode } from '../utils/barcode'

let uidSeq = 0
export function uid(p: string) {
  return `${p}-${Date.now().toString(36)}-${(uidSeq++).toString(36)}`
}

// 收款/还款：按伙伴方向从最早的一笔未结清欠款开始依次冲销，返回实际冲销额。
export function applySettlement(
  draft: FinanceState,
  direction: Credit['direction'],
  partnerId: string,
  amount: number,
  alloc?: Array<{ creditId: string; amount: number }>,
): number {
  let remaining = amount
  let applied = 0
  const targets = draft.credits
    .map((credit, index) => ({ credit, index }))
    .filter(
      ({ credit }) =>
        credit.partnerId === partnerId &&
        credit.direction === direction &&
        credit.amount - credit.settled > 0,
    )
    .sort(
      (a, b) =>
        a.credit.date.localeCompare(b.credit.date) || a.index - b.index,
    )
  for (const { credit: c } of targets) {
    if (remaining <= 0) break
    const open = c.amount - c.settled
    if (open > 0) {
      const pay = Math.min(open, remaining)
      c.settled += pay
      alloc?.push({ creditId: c.id, amount: pay })
      remaining -= pay
      applied += pay
    }
  }
  return applied
}

// 赊账销售/赊购是否应生成欠款
function creditDirection(type: Tx['type']): Credit['direction'] | null {
  if (type === 'sale') return 'receivable'
  if (type === 'purchase') return 'payable'
  return null
}

export function addTx(d: FinanceState, tx: TxInput): Tx {
  const full: Tx = { ...tx, id: uid('tx') }
  d.transactions.unshift(full)
  if ((tx.type === 'collection' || tx.type === 'repayment') && tx.partnerId) {
    const alloc: Array<{ creditId: string; amount: number }> = []
    applySettlement(
      d,
      tx.type === 'collection' ? 'receivable' : 'payable',
      tx.partnerId,
      tx.amount,
      alloc,
    )
    if (alloc.length > 0) full.settleAlloc = alloc
  }
  // 赊账销售/赊购：自动生成应收/应付
  const dir = creditDirection(tx.type)
  if (tx.isCredit && tx.partnerId && dir) {
    d.credits.push({
      id: uid('cr'),
      partnerId: tx.partnerId,
      direction: dir,
      amount: tx.amount,
      settled: 0,
      date: tx.date,
      note: tx.note,
      txId: full.id,
    })
  }
  if (tx.type === 'purchase') syncLatestPurchaseCosts(d)
  return full
}

export function updateTx(d: FinanceState, id: string, patch: Partial<Tx>): Tx | undefined {
  const i = d.transactions.findIndex((t) => t.id === id)
  if (i < 0) return undefined
  const before = d.transactions[i]
  const next: Tx = { ...d.transactions[i], ...patch }
  d.transactions[i] = next
  // 维护本交易关联的欠款（txId 关联）：现金↔赊账切换、金额/对象变更均同步。
  const linked = d.credits.filter((c) => c.txId === id)
  const dir = creditDirection(next.type)
  const shouldCredit = !!next.isCredit && !!next.partnerId && !!dir
  if (!shouldCredit) {
    d.credits = d.credits.filter((c) => c.txId !== id)
  } else if (linked.length === 0) {
    d.credits.push({
      id: uid('cr'),
      partnerId: next.partnerId!,
      direction: dir!,
      amount: next.amount,
      settled: 0,
      date: next.date,
      note: next.note,
      txId: next.id,
    })
  } else {
    const c = linked[0]
    c.partnerId = next.partnerId!
    c.direction = dir!
    c.amount = next.amount
    c.settled = Math.min(c.settled, next.amount)
    c.date = next.date
    c.note = next.note
  }
  if (before.type === 'purchase' || next.type === 'purchase') syncLatestPurchaseCosts(d)
  return next
}

export function deleteTx(d: FinanceState, id: string): boolean {
  const tx = d.transactions.find((t) => t.id === id)
  if (!tx) return false
  const wasPurchase = tx.type === 'purchase'
  // 删除收款/还款流水：把实际核销掉的欠款金额加回去。
  if ((tx.type === 'collection' || tx.type === 'repayment') && tx.partnerId) {
    if (tx.settleAlloc?.length) {
      for (const a of tx.settleAlloc) {
        const c = d.credits.find((x) => x.id === a.creditId)
        if (c) c.settled = Math.max(0, c.settled - a.amount)
      }
    } else {
      // 兼容旧数据：没有核销明细时按同对象同方向的已核销额回滚。
      const direction = tx.type === 'collection' ? 'receivable' : 'payable'
      let remaining = tx.amount
      for (const c of d.credits) {
        if (remaining <= 0) break
        if (c.partnerId === tx.partnerId && c.direction === direction && c.settled > 0) {
          const take = Math.min(c.settled, remaining)
          c.settled -= take
          remaining -= take
        }
      }
    }
  }
  // 这笔销售/进货生成的欠款随流水一起删除。
  d.credits = d.credits.filter((c) => c.txId !== id)
  d.transactions = d.transactions.filter((t) => t.id !== id)
  if (wasPurchase) syncLatestPurchaseCosts(d)
  return true
}

export function addProduct(d: FinanceState, p: ProductInput): Product {
  const full: Product = {
    ...p,
    id: uid('p'),
    barcode: (p.barcode ?? '').trim() || nextInternalBarcode(d.products),
    priceHistory: [],
  }
  d.products.push(full)
  return full
}

export function addProductCategory(d: FinanceState, name: string): void {
  const n = name.trim()
  if (n && !d.productCategories.includes(n)) d.productCategories.push(n)
}

export function updateProduct(
  d: FinanceState,
  id: string,
  patch: Partial<Product>,
): Product | undefined {
  const i = d.products.findIndex((p) => p.id === id)
  if (i < 0) return undefined
  const next = { ...d.products[i], ...patch }
  if ('barcode' in patch) {
    next.barcode = (patch.barcode ?? '').trim() || nextInternalBarcode(d.products)
  }
  d.products[i] = next
  return d.products[i]
}

/**
 * 按「发生日期 + 时间」找每个商品最近一次进货，自动把当前进价同步为最新进货单价，
 * 并把变动写入 priceHistory。商品里手工改过的售价/进价不受影响。
 */
export function syncLatestPurchaseCosts(d: FinanceState): void {
  const latest = new Map<string, { date: string; time: string; price: number }>()
  for (const t of d.transactions) {
    if (t.type !== 'purchase') continue
    const items =
      t.items && t.items.length > 0
        ? t.items
        : t.productId && t.unitPrice != null
          ? [{ productId: t.productId, unitPrice: t.unitPrice }]
          : []
    for (const it of items) {
      if (!it.productId || it.unitPrice == null || it.unitPrice <= 0) continue
      const time = t.time ?? ''
      const prev = latest.get(it.productId)
      if (!prev || `${t.date} ${time}` > `${prev.date} ${prev.time}`) {
        latest.set(it.productId, { date: t.date, time, price: it.unitPrice })
      }
    }
  }
  for (const [productId, info] of latest) {
    const p = d.products.find((x) => x.id === productId)
    if (!p || p.prices.cost === info.price) continue
    const from = p.prices.cost
    p.prices = { ...p.prices, cost: info.price }
    p.priceHistory = [{ type: 'cost', from, to: info.price, date: info.date }, ...p.priceHistory]
  }
}

export function saveProductPrices(
  d: FinanceState,
  id: string,
  prices: Record<PriceType, number>,
): PriceChange[] {
  const p = d.products.find((x) => x.id === id)
  if (!p) return []
  const today = todayIso()
  const changes: PriceChange[] = (Object.keys(prices) as PriceType[])
    .filter((k) => p.prices[k] !== prices[k])
    .map((k) => ({ type: k, from: p.prices[k], to: prices[k], date: today }))
  p.prices = { ...prices }
  p.priceHistory = [...changes, ...p.priceHistory]
  return changes
}

export function toggleProductActive(d: FinanceState, id: string): void {
  const p = d.products.find((x) => x.id === id)
  if (p) p.active = !p.active
}

export function deleteProduct(d: FinanceState, id: string): boolean {
  const before = d.products.length
  d.products = d.products.filter((p) => p.id !== id)
  if (d.products.length === before) return false
  // 该商品的盘点记录一并清理；历史流水保留商品名称快照。
  d.stockAdjustments = d.stockAdjustments.filter((a) => a.productId !== id)
  return true
}

export function addAdjustment(
  d: FinanceState,
  adj: Omit<StockAdjustment, 'id'>,
): StockAdjustment {
  const full: StockAdjustment = { ...adj, id: uid('adj') }
  d.stockAdjustments.push(full)
  return full
}

export function deleteAdjustment(d: FinanceState, id: string): boolean {
  const before = d.stockAdjustments.length
  d.stockAdjustments = d.stockAdjustments.filter((a) => a.id !== id)
  return d.stockAdjustments.length < before
}

export function addPartner(d: FinanceState, p: Omit<Partner, 'id'>): Partner {
  const full: Partner = { ...p, id: uid('pt') }
  d.partners.push(full)
  return full
}

export function updatePartner(
  d: FinanceState,
  id: string,
  patch: Partial<Partner>,
): Partner | undefined {
  const i = d.partners.findIndex((p) => p.id === id)
  if (i < 0) return undefined
  d.partners[i] = { ...d.partners[i], ...patch }
  return d.partners[i]
}

export function deletePartner(d: FinanceState, id: string): boolean {
  const before = d.partners.length
  d.partners = d.partners.filter((p) => p.id !== id)
  if (d.partners.length === before) return false
  d.credits = d.credits.filter((c) => c.partnerId !== id)
  return true
}

export function addCredit(d: FinanceState, c: Omit<Credit, 'id'>): Credit {
  const full: Credit = { ...c, id: uid('cr') }
  d.credits.push(full)
  return full
}

export function deleteCredit(d: FinanceState, id: string): boolean {
  const c = d.credits.find((x) => x.id === id)
  if (!c) return false
  d.credits = d.credits.filter((x) => x.id !== id)
  if (c.txId) {
    const tx = d.transactions.find((t) => t.id === c.txId)
    if (tx) tx.isCredit = false
  }
  return true
}

// 核销欠款：永不超额，返回实际核销额。
export function settleCredit(d: FinanceState, id: string, amount: number): number {
  const c = d.credits.find((x) => x.id === id)
  if (!c) return 0
  const open = c.amount - c.settled
  const pay = Math.min(open, amount)
  if (pay <= 0) return 0
  c.settled += pay
  const partner = d.partners.find((p) => p.id === c.partnerId)
  d.transactions.unshift({
    id: uid('tx'),
    type: c.direction === 'receivable' ? 'collection' : 'repayment',
    category: 'paint',
    amount: pay,
    date: todayIso(),
    time: new Date().toTimeString().slice(0, 5),
    partnerId: c.partnerId,
    partnerName: partner?.name,
    paymentMethod: 'cash',
    note: '核销欠款',
    settleAlloc: [{ creditId: c.id, amount: pay }],
  })
  return pay
}

// 按「人 + 方向」合并收款/还款：从最早的一笔欠款开始自动核销，生成一笔带分配明细的流水。
export function settlePartnerDebts(
  d: FinanceState,
  partnerId: string,
  direction: Credit['direction'],
  amount: number,
): number {
  const alloc: Array<{ creditId: string; amount: number }> = []
  const applied = applySettlement(d, direction, partnerId, amount, alloc)
  if (applied <= 0) return 0
  const partner = d.partners.find((p) => p.id === partnerId)
  d.transactions.unshift({
    id: uid('tx'),
    type: direction === 'receivable' ? 'collection' : 'repayment',
    category: 'paint',
    amount: applied,
    date: todayIso(),
    time: new Date().toTimeString().slice(0, 5),
    partnerId,
    partnerName: partner?.name,
    paymentMethod: 'cash',
    note: '核销欠款',
    settleAlloc: alloc,
  })
  return applied
}

export function toggleBill(d: FinanceState, id: string): void {
  const b = d.bills.find((x) => x.id === id)
  if (b) b.paid = !b.paid
}

export function updateSettings(
  d: FinanceState,
  patch: Partial<FinanceState['settings']>,
): void {
  d.settings = { ...d.settings, ...patch }
}
