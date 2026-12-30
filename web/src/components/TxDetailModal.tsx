import { X } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import type { Tx, TxItem } from '../lib/types'
import { fmtMoney } from '../utils/format'
import { categoryLabel } from '../utils/category'

/** 只读的「记录详情」弹窗：只提供查看和关闭；删除入口统一放在列表的删除模式中。 */
export default function TxDetailModal({ tx, onClose }: { tx: Tx | null; onClose: () => void }) {
  const { state } = useFinance()
  if (!tx) return null

  const income = tx.type === 'sale' || tx.type === 'collection'
  const partner = tx.partnerId ? state.partners.find((p) => p.id === tx.partnerId) : undefined
  const items: TxItem[] =
    tx.items && tx.items.length > 0
      ? tx.items
      : tx.productId || tx.productName
        ? [
            {
              productId: tx.productId,
              productName: tx.productName,
              qty: tx.qty,
              unitPrice: tx.unitPrice,
              amount: tx.amount,
            },
          ]
        : []

  const Row = ({ label, value }: { label: string; value: string }) => (
    <div className="flex items-start justify-between gap-3 px-4 py-2.5">
      <span className="shrink-0 text-slate-400">{label}</span>
      <span className="text-right font-medium text-ink dark:text-slate-100">{value}</span>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={content.bookkeeping.detailTitle}>
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[90vh] overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink dark:text-white">{content.bookkeeping.detailTitle}</h2>
          <button
            onClick={onClose}
            aria-label={content.bookkeeping.cancel}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className={`mt-2 font-mono text-3xl font-semibold ${income ? 'text-brand' : 'text-danger'}`}>
          {income ? '+' : '-'}
          {fmtMoney(tx.amount)}
        </div>
        <div className="mt-1 text-sm text-slate-500">
          {content.txTypes[tx.type]} · {tx.date} {tx.time}
        </div>

        <div className="mt-4 divide-y divide-slate-100 rounded-xl bg-slate-50 text-sm dark:divide-slate-800 dark:bg-slate-800/60">
          <Row label="类型" value={content.txTypes[tx.type]} />
          <Row label="分类" value={categoryLabel(tx.category)} />
          <Row label="往来对象" value={tx.partnerName || partner?.name || content.bookkeeping.walkIn} />
          {partner?.phone && <Row label={content.partners.phone || '电话'} value={partner.phone} />}
          {partner?.address && <Row label={content.partners.address || '地址'} value={partner.address} />}
          <Row
            label={content.bookkeeping.payment}
            value={tx.paymentMethod ? content.paymentMethods[tx.paymentMethod] : '—'}
          />
          <Row label={content.bookkeeping.credit} value={tx.isCredit ? '是' : '否'} />
          {tx.note && <Row label={content.bookkeeping.note} value={tx.note} />}
        </div>

        {items.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 text-xs font-medium text-slate-400">{content.bookkeeping.items}</div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-400 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2 text-left">商品</th>
                    <th className="px-2 py-2 text-center">数量</th>
                    <th className="px-2 py-2 text-right">单价</th>
                    <th className="px-3 py-2 text-right">金额</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((it, i) => {
                    const p = state.products.find((x) => x.id === it.productId)
                    return (
                      <tr key={i}>
                        <td className="px-3 py-2">
                          {it.productName ?? p?.name ?? '—'}
                          {p?.spec ? <span className="text-slate-400">（{p.spec}）</span> : null}
                        </td>
                        <td className="px-2 py-2 text-center font-mono">
                          {it.qty ?? '—'}
                          {p?.unit ?? ''}
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          {it.unitPrice != null ? fmtMoney(it.unitPrice) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{fmtMoney(it.amount)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <button
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600"
        >
          {content.bookkeeping.cancel}
        </button>
      </div>
    </div>
  )
}
