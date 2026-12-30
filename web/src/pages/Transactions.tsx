import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import { useUi } from '../lib/ui'
import type { Tx, TxType } from '../lib/types'
import type { Route } from '../App'
import { quoteFromTx, saveQuote } from '../lib/quote'
import { categoryLabel, FIXED_TX_CATEGORIES, normalizeCategory } from '../utils/category'
import { Card, PageHeader, Pill } from '../components/ui'
import { TxRow } from '../components/tx'
import TxDetailModal from '../components/TxDetailModal'
import ConfirmDialog from '../components/ConfirmDialog'

const TYPES: TxType[] = ['sale', 'purchase', 'expense', 'collection', 'repayment']

export default function Transactions({ navigate }: { navigate: (r: Route) => void }) {
  const { state, deleteTx } = useFinance()
  const { openAdd } = useUi()
  const [q, setQ] = useState('')
  const [type, setType] = useState<TxType | 'all'>('all')
  const [cat, setCat] = useState<string>('all')
  const [detail, setDetail] = useState<Tx | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Tx | null>(null)
  const deleteMode = !!state.settings.deleteMode
  const categoryOptions = useMemo(() => {
    const options = new Set<string>(FIXED_TX_CATEGORIES)
    for (const c of state.productCategories) if (c.trim()) options.add(normalizeCategory(c.trim()))
    for (const t of state.transactions) if (t.category) options.add(categoryLabel(t.category))
    return [...options]
  }, [state.productCategories, state.transactions])

  const list = useMemo(() => {
    return state.transactions.filter((t) => {
      if (type !== 'all' && t.type !== type) return false
      if (cat !== 'all' && categoryLabel(t.category) !== cat) return false
      if (q.trim()) {
        const s = q.trim().toLowerCase()
        const itemNames = (t.items ?? []).map((i) => i.productName ?? '').join('')
        const hay = `${t.productName ?? ''}${itemNames}${t.partnerName ?? ''}${t.note ?? ''}${categoryLabel(t.category)}`.toLowerCase()
        if (!hay.includes(s)) return false
      }
      return true
    })
  }, [state.transactions, q, type, cat])

  function onPrint(tx: Tx) {
    saveQuote(quoteFromTx(tx, state.partners, state.products, state.transactions))
    navigate('print')
  }

  return (
    <div>
      <PageHeader
        title={content.bookkeeping.title}
        sub={content.bookkeeping.sub}
        right={
          <button
            onClick={() => openAdd()}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            {content.bookkeeping.new}
          </button>
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={content.bookkeeping.search}
          className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-400"
        />
      </div>

      <div className="mb-2 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <Pill active={type === 'all'} onClick={() => setType('all')}>全部</Pill>
        {TYPES.map((t) => (
          <Pill key={t} active={type === t} onClick={() => setType(type === t ? 'all' : t)}>
            {content.txTypes[t]}
          </Pill>
        ))}
      </div>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <Pill active={cat === 'all'} onClick={() => setCat('all')}>全部分类</Pill>
        {categoryOptions.map((c) => (
          <Pill key={c} active={cat === c} onClick={() => setCat(cat === c ? 'all' : c)}>
            {c}
          </Pill>
        ))}
      </div>

      <Card className="px-5">
        {list.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">{content.home.empty}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map((tx) => (
              <TxRow
                key={tx.id}
                tx={tx}
                onView={() => setDetail(tx)}
                onEdit={() => openAdd(tx)}
                onPrint={tx.type === 'sale' ? () => onPrint(tx) : undefined}
                onDelete={deleteMode ? () => setPendingDelete(tx) : undefined}
              />
            ))}
          </div>
        )}
      </Card>

      <TxDetailModal tx={detail} onClose={() => setDetail(null)} />
      {pendingDelete && (
        <ConfirmDialog
          title={`删除${content.txTypes[pendingDelete.type]}记录？`}
          message={`确定删除这笔 ${content.txTypes[pendingDelete.type]} ¥${pendingDelete.amount} 吗？\n删除后库存和关联欠款会自动回滚，且无法恢复。`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteTx(pendingDelete.id)
            if (detail?.id === pendingDelete.id) setDetail(null)
            setPendingDelete(null)
          }}
        />
      )}
    </div>
  )
}
