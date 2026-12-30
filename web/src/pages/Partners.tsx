import { useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Plus, ShoppingBag, Trash2, Truck, User, X } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import type { Credit, Partner } from '../lib/types'
import { openBalance, payableTotal, receivableTotal, txItems } from '../utils/calc'
import { fmtDate, fmtMoney } from '../utils/format'
import { Card, PageHeader, Pill } from '../components/ui'
import ConfirmDialog from '../components/ConfirmDialog'

type Tab = 'partners' | 'debts'

interface DebtGroup {
  partnerId: string
  direction: Credit['direction']
  credits: Credit[]
  open: number
  settled: number
  openCount: number
  earliestOpenDate: string
  latestDate: string
}

export default function Partners() {
  const { state, addPartner, settlePartnerDebts, deletePartner, deleteCredit } = useFinance()
  const [tab, setTab] = useState<Tab>('partners')
  const [add, setAdd] = useState(false)
  const [settle, setSettle] = useState<{
    partnerId: string
    direction: Credit['direction']
  } | null>(null)
  const [pendingPartner, setPendingPartner] = useState<Partner | null>(null)
  const [pendingCredit, setPendingCredit] = useState<Credit | null>(null)
  const [historyPartnerId, setHistoryPartnerId] = useState<string | null>(null)
  const deleteMode = !!state.settings.deleteMode

  const partners = state.partners
  const debtGroups = useMemo<DebtGroup[]>(() => {
    const map = new Map<string, Credit[]>()
    for (const c of state.credits) {
      const key = `${c.partnerId}::${c.direction}`
      const list = map.get(key)
      if (list) list.push(c)
      else map.set(key, [c])
    }
    return [...map.values()]
      .map((list) => {
        const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date))
        const openCredits = sorted.filter((c) => openBalance(c) > 0)
        return {
          partnerId: sorted[0].partnerId,
          direction: sorted[0].direction,
          credits: sorted,
          open: openCredits.reduce((sum, c) => sum + openBalance(c), 0),
          settled: sorted.reduce((sum, c) => sum + Math.min(c.settled, c.amount), 0),
          openCount: openCredits.length,
          earliestOpenDate: openCredits[0]?.date ?? '',
          latestDate: sorted[sorted.length - 1]?.date ?? '',
        }
      })
      .sort((a, b) => {
        const openDiff = Number(a.open <= 0) - Number(b.open <= 0)
        if (openDiff !== 0) return openDiff
        if (a.direction !== b.direction) return a.direction === 'receivable' ? -1 : 1
        return b.latestDate.localeCompare(a.latestDate) || a.partnerId.localeCompare(b.partnerId)
      })
  }, [state.credits])

  return (
    <div>
      <PageHeader
        title={content.partners.title}
        sub={content.partners.sub}
        right={
          <button
            onClick={() => setAdd(true)}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} /> {content.partners.add}
          </button>
        }
      />

      <div className="mb-5 flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
        <button onClick={() => setTab('partners')} className={`flex-1 rounded-md py-2.5 text-sm font-medium ${tab === 'partners' ? 'bg-white text-ink shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500'}`}>
          {content.partners.tabPartners}
        </button>
        <button onClick={() => setTab('debts')} className={`flex-1 rounded-md py-2.5 text-sm font-medium ${tab === 'debts' ? 'bg-white text-ink shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500'}`}>
          {content.partners.tabDebts}
        </button>
      </div>
      <p className="mb-3 text-xs text-slate-400">点一下卡片，可以查看每一笔欠款和什么时候还了多少钱。</p>

      {tab === 'partners' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {partners.map((p) => (
            <PartnerCard
              key={p.id}
              partner={p}
              canDelete={deleteMode}
              onDelete={() => setPendingPartner(p)}
              onOpen={() => setHistoryPartnerId(p.id)}
            />
          ))}
          {partners.length === 0 && <p className="text-sm text-slate-400">{content.partners.noPartner}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4">
              <div className="text-xs text-slate-400">{content.partners.receivable}</div>
              <div className="mt-1 font-mono text-xl font-bold text-brand">{fmtMoney(receivableTotal(state.credits))}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-slate-400">{content.partners.payable}</div>
              <div className="mt-1 font-mono text-xl font-bold text-danger">{fmtMoney(payableTotal(state.credits))}</div>
            </Card>
          </div>

          {debtGroups.map((group) => {
            const bal = group.open
            const p = partners.find((x) => x.id === group.partnerId)
            const isReceivable = group.direction === 'receivable'
            const partial = bal > 0 && group.settled > 0
            const status = bal === 0
              ? content.partners.statusDone
              : partial
                ? content.partners.statusPartial
                : content.partners.statusOpen
            return (
              <Card
                key={`${group.partnerId}-${group.direction}`}
                className="cursor-pointer p-4 transition-colors hover:border-brand/30"
                onClick={() => setHistoryPartnerId(group.partnerId)}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-ink dark:text-white">{p?.name ?? '未知'}</div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {isReceivable ? content.partners.receivable : content.partners.payable}
                      {' · '}
                      {group.openCount > 0 ? `${group.openCount} 笔未结` : `${group.credits.length} 笔`}
                      {group.earliestOpenDate ? ` · 最早 ${fmtDate(group.earliestOpenDate)}` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono text-sm font-bold ${isReceivable ? 'text-brand' : 'text-danger'}`}>
                      {fmtMoney(bal)}
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${bal === 0 ? 'bg-slate-100 text-slate-500 dark:bg-slate-800' : partial ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30' : 'bg-amber-100 text-amber-600'}`}>
                      {status}
                    </span>
                  </div>
                </div>
                {(bal !== 0 || deleteMode) && (
                  <div className="mt-3 flex gap-2">
                    {bal !== 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setSettle({ partnerId: group.partnerId, direction: group.direction })
                        }}
                        className="flex-1 rounded-lg bg-brand/10 py-2.5 text-sm font-semibold text-brand hover:bg-brand/15"
                      >
                        {content.partners.settle}
                      </button>
                    )}
                    {deleteMode && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          if (group.credits.length === 1) setPendingCredit(group.credits[0])
                          else setHistoryPartnerId(group.partnerId)
                        }}
                        aria-label={group.credits.length === 1 ? '删除欠款记录' : '查看明细并删除某一笔欠款'}
                        title={group.credits.length === 1 ? '删除欠款记录' : '查看明细并删除某一笔欠款'}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-danger/30 text-danger hover:bg-danger/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {add && (
        <PartnerForm
          onClose={() => setAdd(false)}
          onSave={(data) => {
            addPartner(data)
            setAdd(false)
          }}
        />
      )}
      {settle && (
        <SettleDialog
          partnerId={settle.partnerId}
          direction={settle.direction}
          partnerName={partners.find((p) => p.id === settle.partnerId)?.name ?? ''}
          onClose={() => setSettle(null)}
          onSave={(amount) => {
            settlePartnerDebts(settle.partnerId, settle.direction, amount)
            setSettle(null)
          }}
        />
      )}
      {pendingPartner && (
        <ConfirmDialog
          title="删除往来单位？"
          message={`确定删除「${pendingPartner.name}」吗？\n该单位的欠款记录会一并删除，相关历史流水仍会保留。删除后无法恢复。`}
          onCancel={() => setPendingPartner(null)}
          onConfirm={() => {
            deletePartner(pendingPartner.id)
            setPendingPartner(null)
          }}
        />
      )}
      {pendingCredit && (
        <ConfirmDialog
          title="删除欠款记录？"
          message={`确定删除「${partners.find((p) => p.id === pendingCredit.partnerId)?.name ?? '未知'}」的这笔${pendingCredit.direction === 'receivable' ? '应收' : '应付'}欠款 ${fmtMoney(pendingCredit.amount)} 吗？\n已收款/还款流水不会自动删除，删除后无法恢复。`}
          onCancel={() => setPendingCredit(null)}
          onConfirm={() => {
            deleteCredit(pendingCredit.id)
            setPendingCredit(null)
          }}
        />
      )}
      {historyPartnerId && (
        <PartnerLedgerModal
          partnerId={historyPartnerId}
          onClose={() => setHistoryPartnerId(null)}
          onRequestDeleteCredit={(credit) => setPendingCredit(credit)}
        />
      )}
    </div>
  )
}

function PartnerCard({
  partner,
  canDelete,
  onDelete,
  onOpen,
}: {
  partner: Partner
  canDelete: boolean
  onDelete: () => void
  onOpen: () => void
}) {
  const Icon = partner.type === 'customer' ? User : Truck
  return (
    <Card
      className="cursor-pointer p-4 transition-colors hover:border-brand/30"
      onClick={onOpen}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
          <Icon className="h-5 w-5 text-slate-500" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold text-ink dark:text-white">{partner.name}</div>
          <div className="text-xs text-slate-400">{partner.type === 'customer' ? content.partners.customer : content.partners.supplier}</div>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
        {canDelete && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              onDelete()
            }}
            aria-label="删除往来单位"
            title="删除往来单位"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      {partner.phone && <div className="mt-2 text-xs text-slate-400">{content.partners.phone}：{partner.phone}</div>}
      {partner.address && <div className="text-xs text-slate-400">{content.partners.address}：{partner.address}</div>}
    </Card>
  )
}

function PartnerLedgerModal({
  partnerId,
  onClose,
  onRequestDeleteCredit,
}: {
  partnerId: string
  onClose: () => void
  onRequestDeleteCredit: (credit: Credit) => void
}) {
  const { state } = useFinance()
  const deleteMode = !!state.settings.deleteMode
  const partner = state.partners.find((p) => p.id === partnerId)
  const credits = useMemo(
    () =>
      state.credits
        .filter((c) => c.partnerId === partnerId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.credits, partnerId],
  )
  const payments = useMemo(
    () =>
      state.transactions
        .filter(
          (t) =>
            t.partnerId === partnerId && (t.type === 'collection' || t.type === 'repayment'),
        )
        .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),
    [state.transactions, partnerId],
  )
  const goodsTxs = useMemo(() => {
    const type = partner?.type === 'supplier' ? 'purchase' : 'sale'
    const creditTxIds = new Set(
      state.credits
        .filter((c) => c.partnerId === partnerId && c.txId)
        .map((c) => c.txId as string),
    )
    return state.transactions
      .filter(
        (t) =>
          t.partnerId === partnerId &&
          t.type === type &&
          (t.isCredit || creditTxIds.has(t.id)),
      )
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
  }, [state.credits, state.transactions, partnerId, partner?.type])
  const [goodsOpen, setGoodsOpen] = useState(false)

  const receivable = credits
    .filter((c) => c.direction === 'receivable')
    .reduce((sum, c) => sum + openBalance(c), 0)
  const payable = credits
    .filter((c) => c.direction === 'payable')
    .reduce((sum, c) => sum + openBalance(c), 0)
  const collected = payments
    .filter((t) => t.type === 'collection')
    .reduce((sum, t) => sum + t.amount, 0)
  const repaid = payments
    .filter((t) => t.type === 'repayment')
    .reduce((sum, t) => sum + t.amount, 0)

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="往来明细">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[90vh] overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-ink dark:text-white">
              {partner?.name ?? '未知'}
              <span className="ml-2 text-sm font-normal text-slate-400">往来明细</span>
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {[
                partner?.type === 'customer' ? '客户' : partner?.type === 'supplier' ? '供应商' : '',
                partner?.phone ? `${content.partners.phone}：${partner.phone}` : '',
                partner?.address ? `${content.partners.address}：${partner.address}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-brand/10 p-3">
            <div className="text-xs text-brand">未结应收（他欠我）</div>
            <div className="mt-1 font-mono text-xl font-semibold text-brand">{fmtMoney(receivable)}</div>
          </div>
          <div className="rounded-xl bg-danger/10 p-3">
            <div className="text-xs text-danger">未结应付（我欠他）</div>
            <div className="mt-1 font-mono text-xl font-semibold text-danger">{fmtMoney(payable)}</div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>收款合计 {fmtMoney(collected)}</span>
          <span>还款合计 {fmtMoney(repaid)}</span>
        </div>

        <button
          type="button"
          onClick={() => setGoodsOpen((v) => !v)}
          aria-expanded={goodsOpen}
          className="mt-5 flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left dark:border-slate-700 dark:bg-slate-800/60"
        >
          <span className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink dark:text-white">
            <ShoppingBag className="h-4 w-4 shrink-0 text-brand" />
            <span className="truncate">
              {partner?.type === 'supplier' ? '赊账进的货' : '他赊账买了什么'}
            </span>
            <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-normal text-slate-500 dark:bg-slate-700 dark:text-slate-300">
              {goodsTxs.length} 笔
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs text-slate-400">
            {goodsOpen ? '收起' : '点开查看'}
            <ChevronDown
              className={`h-4 w-4 transition-transform ${goodsOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>
        {goodsOpen && (
          <div className="mt-2 space-y-2">
            {goodsTxs.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-400 dark:bg-slate-800/60">
                还没有{partner?.type === 'supplier' ? '赊账进货' : '赊账购买'}记录
              </p>
            ) : (
              goodsTxs.map((t) => {
                const items = txItems(t)
                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-ink dark:text-white">
                        {t.date} {t.time}
                      </span>
                      <span className="shrink-0 font-mono text-sm font-semibold text-ink dark:text-white">
                        {fmtMoney(t.amount)}
                      </span>
                    </div>
                    {items.length === 0 ? (
                      <p className="mt-1.5 text-xs text-slate-400">这笔没有填商品明细</p>
                    ) : (
                      <div className="mt-2 space-y-1.5">
                        {items.map((it, idx) => {
                          const p = it.productId
                            ? state.products.find((x) => x.id === it.productId)
                            : undefined
                          return (
                            <div
                              key={idx}
                              className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="break-words text-sm text-ink dark:text-slate-100">
                                  {it.productName ?? p?.name ?? '商品'}
                                </div>
                                <div className="mt-0.5 text-xs text-slate-400">
                                  {it.qty ?? '—'}
                                  {p?.unit ?? ''} ×{' '}
                                  {it.unitPrice != null ? fmtMoney(it.unitPrice) : '—'}
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-sm text-ink dark:text-slate-100">
                                {fmtMoney(it.amount)}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}

        <h3 className="mb-2 mt-5 text-sm font-bold text-ink dark:text-white">收款 / 还款记录</h3>
        {payments.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-400 dark:bg-slate-800/60">
            还没有还款 / 收款记录
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {payments.map((t) => {
              const isCollection = t.type === 'collection'
              return (
                <div key={t.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          isCollection ? 'bg-brand/10 text-brand' : 'bg-danger/10 text-danger'
                        }`}
                      >
                        {content.txTypes[t.type]}
                      </span>
                      <span className="text-sm font-medium text-ink dark:text-white">
                        {t.date} {t.time}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {t.paymentMethod ? content.paymentMethods[t.paymentMethod] : '—'}
                      {t.note ? ` · ${t.note}` : ''}
                    </div>
                  </div>
                  <div
                    className={`shrink-0 font-mono text-base font-semibold ${
                      isCollection ? 'text-brand' : 'text-danger'
                    }`}
                  >
                    {isCollection ? '+' : '-'}
                    {fmtMoney(t.amount)}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <h3 className="mb-2 mt-5 text-sm font-bold text-ink dark:text-white">欠款记录</h3>
        {credits.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-400 dark:bg-slate-800/60">
            暂无欠款记录
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {credits.map((c) => {
              const remaining = openBalance(c)
              const settled = Math.min(c.settled, c.amount)
              const status =
                remaining === 0
                  ? content.partners.statusDone
                  : settled > 0
                    ? content.partners.statusPartial
                    : content.partners.statusOpen
              return (
                <div key={c.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          c.direction === 'receivable'
                            ? 'bg-brand/10 text-brand'
                            : 'bg-danger/10 text-danger'
                        }`}
                      >
                        {c.direction === 'receivable' ? '应收（他欠我）' : '应付（我欠他）'}
                      </span>
                      <div className="mt-1 text-xs text-slate-400">
                        {c.date}
                        {c.note ? ` · ${c.note}` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-start gap-2">
                      <div className="text-right">
                        <div
                          className={`font-mono text-sm font-semibold ${
                            c.direction === 'receivable' ? 'text-brand' : 'text-danger'
                          }`}
                        >
                          {fmtMoney(remaining)}
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            remaining === 0
                              ? 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                              : settled > 0
                                ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30'
                                : 'bg-amber-100 text-amber-600'
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      {deleteMode && (
                        <button
                          type="button"
                          onClick={() => onRequestDeleteCredit(c)}
                          aria-label="删除这笔欠款"
                          title="删除这笔欠款"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-danger/30 text-danger hover:bg-danger/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>欠款金额 {fmtMoney(c.amount)}</span>
                    <span>已结清 {fmtMoney(settled)}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function PartnerForm({
  onClose,
  onSave,
}: {
  onClose: () => void
  onSave: (data: { name: string; type: 'customer' | 'supplier'; phone?: string; address?: string }) => void
}) {
  const [name, setName] = useState('')
  const [type, setType] = useState<'customer' | 'supplier'>('customer')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [err, setErr] = useState('')
  const submittedRef = useRef(false)

  function submit() {
    if (!name.trim()) {
      setErr('请输入名称')
      return
    }
    if (type === 'customer' && !phone.trim()) {
      setErr(content.bookkeeping.customerPhoneRequired)
      return
    }
    if (type === 'customer' && !address.trim()) {
      setErr(content.bookkeeping.customerAddressRequired)
      return
    }
    if (submittedRef.current) return
    submittedRef.current = true
    onSave({ name: name.trim(), type, phone: phone.trim() || undefined, address: address.trim() || undefined })
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-[fade-in_0.2s_ease] bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-5 animate-[sheet-up_0.3s_ease] dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-md md:rounded-2xl md:animate-[modal-in_0.25s_ease_forwards]">
        <h3 className="mb-4 text-lg font-bold text-ink dark:text-white">{content.partners.add} · {content.partners.title}</h3>
        <div className="mb-3 flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          <button onClick={() => setType('customer')} className={`flex-1 rounded-md py-2 text-sm font-medium ${type === 'customer' ? 'bg-white text-brand shadow-sm dark:bg-slate-700' : 'text-slate-500'}`}>
            {content.partners.customer}
          </button>
          <button onClick={() => setType('supplier')} className={`flex-1 rounded-md py-2 text-sm font-medium ${type === 'supplier' ? 'bg-white text-brand shadow-sm dark:bg-slate-700' : 'text-slate-500'}`}>
            {content.partners.supplier}
          </button>
        </div>
        <div className="space-y-3">
          <input value={name} onChange={(e) => setName(e.target.value)} className="field-input" placeholder="名称" />
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="field-input" placeholder={type === 'customer' ? `${content.partners.phone} *` : content.partners.phone} />
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="field-input" placeholder={type === 'customer' ? `${content.partners.address} *` : content.partners.address} />
        </div>
        {err && <p className="mt-2 text-sm text-danger">{err}</p>}
        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
            {content.bookkeeping.cancel}
          </button>
          <button onClick={submit} className="flex-1 rounded-xl bg-brand py-3 text-sm font-semibold text-white">
            {content.bookkeeping.save}
          </button>
        </div>
      </div>
    </div>
  )
}

function SettleDialog({
  partnerId,
  direction,
  partnerName,
  onClose,
  onSave,
}: {
  partnerId: string
  direction: Credit['direction']
  partnerName: string
  onClose: () => void
  onSave: (amount: number) => void
}) {
  const { state } = useFinance()
  const openCredits = state.credits.filter(
    (c) =>
      c.partnerId === partnerId &&
      c.direction === direction &&
      openBalance(c) > 0,
  )
  const bal = openCredits.reduce((sum, c) => sum + openBalance(c), 0)
  const [amount, setAmount] = useState(String(Math.abs(bal)))
  const [err, setErr] = useState('')
  const submittedRef = useRef(false)

  function submit() {
    const n = parseFloat(amount)
    if (isNaN(n) || n <= 0) {
      setErr('请输入大于 0 的金额')
      return
    }
    if (n > Math.abs(bal)) {
      setErr(`超过待结金额，最多可结 ${fmtMoney(Math.abs(bal))}`)
      return
    }
    if (submittedRef.current) return
    submittedRef.current = true
    onSave(n)
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-[fade-in_0.2s_ease] bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-5 animate-[sheet-up_0.3s_ease] dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-md md:rounded-2xl md:animate-[modal-in_0.25s_ease_forwards]">
        <h3 className="mb-1 text-lg font-bold text-ink dark:text-white">{content.partners.settle}</h3>
        <p className="mb-1 text-sm text-slate-400">
          {partnerName} · {direction === 'receivable' ? '应收' : '应付'}待结 {fmtMoney(Math.abs(bal))}（{openCredits.length} 笔）
        </p>
        <p className="mb-4 text-xs text-slate-400">
          会从最早的一笔欠款开始依次抵扣
        </p>
        <div className="mb-3">
          <div className="mb-1.5 text-xs font-medium text-slate-400">{content.bookkeeping.amount}（{content.currency}）</div>
          <input value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} className="field-input" />
        </div>
        {err && <p className="mb-2 text-sm text-danger">{err}</p>}
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
            {content.bookkeeping.cancel}
          </button>
          <button onClick={submit} className="flex-1 rounded-xl bg-brand py-3 text-sm font-semibold text-white">
            {content.bookkeeping.save}
          </button>
        </div>
      </div>
    </div>
  )
}
