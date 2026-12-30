import type { Credit, FinanceState, Product, Tx, TxItem, TxType } from '../lib/types'

const toDate = (iso: string) => new Date(`${iso}T00:00:00`)

export function isToday(iso: string): boolean {
  return iso === todayIso()
}

export function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function isThisMonth(iso: string): boolean {
  const d = toDate(iso)
  const now = new Date()
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
}

export function sumBy(txs: Tx[], types: TxType[]): number {
  return txs.reduce((s, t) => (types.includes(t.type) ? s + t.amount : s), 0)
}

export interface PeriodStats {
  sales: number
  cost: number
  expense: number
  profit: number
}

export function periodStats(txs: Tx[]): PeriodStats {
  const sales = sumBy(txs, ['sale'])
  const cost = sumBy(txs, ['purchase'])
  const expense = sumBy(txs, ['expense'])
  return { sales, cost, expense, profit: sales - cost - expense }
}

export function todayStats(state: FinanceState): PeriodStats {
  return periodStats(state.transactions.filter((t) => isToday(t.date)))
}

export function monthStats(state: FinanceState): PeriodStats {
  return periodStats(state.transactions.filter((t) => isThisMonth(t.date)))
}

export function budgetInfo(state: FinanceState): {
  left: number
  usedPct: number
  over: boolean
} {
  const used = monthStats(state).expense
  const left = state.budget - used
  return { left, usedPct: state.budget > 0 ? Math.min(used / state.budget, 1) : 0, over: left < 0 }
}

// 库存 = 累计进货 − 累计销售 + 盘点调整
// 统一把一笔交易拆成商品明细（兼容旧的单商品字段）
export function txItems(t: Tx): TxItem[] {
  if (t.items && t.items.length > 0) return t.items
  if (t.productId || t.productName) {
    return [{ productId: t.productId, productName: t.productName, qty: t.qty, unitPrice: t.unitPrice, amount: t.amount }]
  }
  return []
}

export function productInventory(productId: string, state: FinanceState): number {
  let inQty = 0
  let outQty = 0
  for (const t of state.transactions) {
    if (t.type !== 'purchase' && t.type !== 'sale') continue
    for (const it of txItems(t)) {
      if (it.productId !== productId) continue
      if (t.type === 'purchase') inQty += it.qty ?? 0
      else outQty += it.qty ?? 0
    }
  }
  const adjQty = state.stockAdjustments
    .filter((a) => a.productId === productId)
    .reduce((s, a) => s + a.qty, 0)
  return inQty - outQty + adjQty
}

export function openBalance(c: Credit): number {
  return Math.max(c.amount - c.settled, 0)
}

export function receivableTotal(credits: Credit[]): number {
  return credits.filter((c) => c.direction === 'receivable').reduce((s, c) => s + openBalance(c), 0)
}

export function payableTotal(credits: Credit[]): number {
  return credits.filter((c) => c.direction === 'payable').reduce((s, c) => s + openBalance(c), 0)
}

export interface CategorySlice {
  category: string
  amount: number
  count: number
}

export function categoryTotals(txs: Tx[], types: TxType[]): CategorySlice[] {
  const map = new Map<string, { amount: number; count: number }>()
  for (const t of txs) {
    if (!types.includes(t.type)) continue
    const cur = map.get(t.category) ?? { amount: 0, count: 0 }
    cur.amount += t.amount
    cur.count += 1
    map.set(t.category, cur)
  }
  return [...map.entries()]
    .map(([category, v]) => ({ category, amount: v.amount, count: v.count }))
    .sort((a, b) => b.amount - a.amount)
}

export interface DayBar {
  date: string
  sales: number
  expense: number
}

export function last7Days(txs: Tx[]): DayBar[] {
  const days: DayBar[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const dayTxs = txs.filter((t) => t.date === iso)
    days.push({
      date: iso,
      sales: sumBy(dayTxs, ['sale']),
      expense: sumBy(dayTxs, ['purchase', 'expense']),
    })
  }
  return days
}

export interface ProductRank {
  productId: string
  name: string
  qty: number
  amount: number
}

export function topProducts(txs: Tx[]): ProductRank[] {
  const map = new Map<string, { name: string; qty: number; amount: number }>()
  for (const t of txs) {
    if (t.type !== 'sale') continue
    for (const it of txItems(t)) {
      if (!it.productId) continue
      const cur = map.get(it.productId) ?? { name: it.productName ?? '', qty: 0, amount: 0 }
      cur.qty += it.qty ?? 0
      cur.amount += it.amount
      map.set(it.productId, cur)
    }
  }
  return [...map.entries()]
    .map(([productId, v]) => ({ productId, name: v.name, qty: v.qty, amount: v.amount }))
    .sort((a, b) => b.qty - a.qty)
}

export function findProduct(products: Product[], id?: string): Product | undefined {
  return products.find((p) => p.id === id)
}

export function visiblePriceTypes(visibility: 'sales' | 'management'): Array<'cost' | 'retail'> {
  return visibility === 'sales' ? ['retail'] : ['cost', 'retail']
}
