import type { Tx, TxItem, TxType } from '../lib/types'
import { Eye, Hammer, Layers, Package, Paintbrush, Printer, Truck, Wrench, Zap, Pencil, Trash2, type LucideIcon } from 'lucide-react'
import { content } from '../content'
import { fmtMoney, friendlyDate } from '../utils/format'
import { categoryLabel, FIXED_CATEGORY_COLORS, normalizeCategory } from '../utils/category'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  油漆: Paintbrush,
  腻子粉: Layers,
  辅料: Wrench,
  工具: Hammer,
  房租水电: Zap,
  运费工资: Truck,
}

// 商品分类颜色：分类名为用户自定义字符串，按名称哈希取固定颜色。
const PRODUCT_CAT_PALETTE = ['#059669', '#0EA5E9', '#F59E0B', '#8B5CF6', '#E11D48', '#14B8A6', '#6366F1', '#D97706']
export function productCategoryColor(name: string): string {
  const normalized = normalizeCategory(name)
  if (!normalized) return '#64748B'
  if (FIXED_CATEGORY_COLORS[normalized]) return FIXED_CATEGORY_COLORS[normalized]
  let h = 0
  for (let i = 0; i < normalized.length; i++) h = (h * 31 + normalized.charCodeAt(i)) >>> 0
  return PRODUCT_CAT_PALETTE[h % PRODUCT_CAT_PALETTE.length]
}

export function categoryColor(category: string): string {
  return productCategoryColor(category)
}

export function categoryIcon(category: string): LucideIcon {
  return CATEGORY_ICONS[normalizeCategory(category)] ?? Package
}

export function isIncome(t: TxType): boolean {
  return t === 'sale' || t === 'collection'
}

export function TxRow({
  tx,
  onEdit,
  onView,
  onPrint,
  onDelete,
}: {
  tx: Tx
  onEdit?: () => void
  onView?: () => void
  onPrint?: () => void
  onDelete?: () => void
}) {
  const Icon = categoryIcon(tx.category)
  const color = categoryColor(tx.category)
  const income = isIncome(tx.type)
  const items: TxItem[] =
    tx.items && tx.items.length > 0
      ? tx.items
      : tx.productId || tx.productName
        ? [{ productId: tx.productId, productName: tx.productName, qty: tx.qty, unitPrice: tx.unitPrice, amount: tx.amount }]
        : []
  const title =
    items.length > 1
      ? `${items[0].productName} 等${items.length}项`
      : items[0]?.productName || tx.partnerName || categoryLabel(tx.category)
  const itemsSummary = items.length > 1 ? items.map((i) => `${i.productName}×${i.qty}`).join('、') : ''
  return (
    <div className="flex items-center gap-3 py-3">
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        style={{ background: `${color}1a`, color }}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-ink dark:text-white">{title}</div>
        <div className="truncate text-xs text-slate-400">
          {content.txTypes[tx.type]} · {friendlyDate(tx.date)} {tx.time}
          {itemsSummary ? ` · ${itemsSummary}` : ''}
          {tx.note ? ` · ${tx.note}` : ''}
        </div>
      </div>
      {(onPrint || onEdit || onView || onDelete) && (
        <div className="flex shrink-0 gap-0.5">
          {onView && (
            <button
              onClick={onView}
              aria-label={content.bookkeeping.detail}
              title={content.bookkeeping.detail}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-brand/10 hover:text-brand dark:text-slate-400"
            >
              <Eye className="h-4 w-4" />
            </button>
          )}
          {onPrint && (
            <button
              onClick={onPrint}
              aria-label={content.bookkeeping.print}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-brand/10 hover:text-brand dark:text-slate-400"
            >
              <Printer className="h-4 w-4" />
            </button>
          )}
          {onEdit && (
            <button
              onClick={onEdit}
              aria-label={content.bookkeeping.edit}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={onDelete}
              aria-label={content.bookkeeping.delete}
              title={content.bookkeeping.delete}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      <div className={`shrink-0 font-mono text-sm font-semibold ${income ? 'text-brand' : 'text-danger'}`}>
        {income ? '+' : '-'}
        {fmtMoney(tx.amount)}
      </div>
    </div>
  )
}
