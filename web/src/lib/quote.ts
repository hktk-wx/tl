// 报价单草稿：通过 sessionStorage 在「报价」与「打印」页间传递。
import type { Partner, Product, Tx } from './types'
import { makeDocNo } from '../utils/format'

export interface QuoteLine {
  productId?: string
  name: string
  unit: string
  qty: number
  price: number
}

export interface QuoteDraft {
  customer: string
  phone: string
  address: string
  note: string
  lines: QuoteLine[]
  visibility: 'sales' | 'management'
  docNo?: string
  date?: string
}

const KEY = 'qingqi-quote-draft'

export function emptyQuote(): QuoteDraft {
  return { customer: '', phone: '', address: '', note: '', lines: [], visibility: 'sales' }
}

export function loadQuote(): QuoteDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as QuoteDraft) : null
  } catch {
    return null
  }
}

export function saveQuote(q: QuoteDraft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(q))
  } catch {
    /* ignore */
  }
}

// 由一笔销售流水生成打印草稿（A4 两联销售清单）。
export function quoteFromTx(tx: Tx, partners: Partner[], products: Product[], allTxs: Tx[]): QuoteDraft {
  const items =
    tx.items && tx.items.length > 0
      ? tx.items
      : tx.productId || tx.productName
        ? [{ productId: tx.productId, productName: tx.productName, qty: tx.qty, unitPrice: tx.unitPrice }]
        : []
  const partner = partners.find((p) => p.id === tx.partnerId)
  const daySales = allTxs
    .filter((t) => t.type === 'sale' && t.date === tx.date)
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  const seq = daySales.findIndex((t) => t.id === tx.id) + 1
  return {
    customer: tx.partnerName ?? '',
    phone: partner?.phone ?? '',
    address: partner?.address ?? '',
    note: tx.note ?? '',
    lines: items.map((it) => ({
      productId: it.productId,
      name: it.productName ?? '',
      unit: products.find((p) => p.id === it.productId)?.unit ?? '',
      qty: it.qty ?? 0,
      price: it.unitPrice ?? 0,
    })),
    visibility: 'sales',
    docNo: makeDocNo(tx.date, seq > 0 ? seq : daySales.length + 1),
    date: tx.date,
  }
}
