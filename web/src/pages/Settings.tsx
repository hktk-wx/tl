import { useState } from 'react'
import { Database, Download, Moon, Sun, Trash2, Type, User } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import { Card, PageHeader } from '../components/ui'
import ConfirmDialog from '../components/ConfirmDialog'
import { categoryLabel } from '../utils/category'

export default function Settings() {
  const { state, updateSettings } = useFinance()
  const s = state.settings
  const deleteMode = !!s.deleteMode
  const [askDeleteOn, setAskDeleteOn] = useState(false)

  const storageBytes = new Blob([JSON.stringify(state)]).size
  const storageLabel = storageBytes > 1024 ? `${(storageBytes / 1024).toFixed(1)} KB` : `${storageBytes} B`

  function exportCsv() {
    const header = ['日期', '时间', '类型', '分类', '金额', '商品', '数量', '单价', '往来对象', '收款方式', '备注']
    const rows = state.transactions.map((t) => {
      const items =
        t.items && t.items.length > 0
          ? t.items
          : t.productId || t.productName
            ? [{ productId: t.productId, productName: t.productName, qty: t.qty, unitPrice: t.unitPrice, amount: t.amount }]
            : []
      const multi = items.length > 1
      const qty = items.length > 0 ? items.reduce((s, i) => s + (i.qty ?? 0), 0) : t.qty ?? ''
      return [
        t.date,
        t.time,
        content.txTypes[t.type],
        categoryLabel(t.category),
        t.amount,
        multi ? items.map((i) => `${i.productName}×${i.qty}`).join('；') : t.productName ?? '',
        qty,
        multi ? '' : t.unitPrice ?? '',
        t.partnerName ?? '',
        t.paymentMethod ? content.paymentMethods[t.paymentMethod] : '',
        t.note ?? '',
      ]
    })
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'paint-shop-ledger.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={content.settings.title} sub={content.settings.sub} />

      <div className="space-y-5">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand/10">
              <User className="h-6 w-6 text-brand" />
            </div>
            <div>
              <div className="text-base font-bold text-ink dark:text-white">{content.userName}</div>
              <div className="text-sm text-slate-500 dark:text-slate-400">{content.shop.name}</div>
            </div>
          </div>
          <div className="text-sm text-slate-400">
            {content.shop.address} · {content.shop.phone}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-slate-400">{content.settings.appearance}</h3>
          <div className="space-y-3">
            <ToggleRow
              icon={s.darkMode ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
              label={content.settings.dark}
              on={s.darkMode}
              onToggle={() => updateSettings({ darkMode: !s.darkMode })}
            />
            <ToggleRow
              icon={<Type className="h-5 w-5" />}
              label={content.settings.elder}
              hint={content.settings.elderHint}
              on={s.elderMode}
              onToggle={() => updateSettings({ elderMode: !s.elderMode })}
            />
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-400">
            <Database className="h-4 w-4" /> {content.settings.data}
          </h3>
          <div className="space-y-3">
            <button
              onClick={exportCsv}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-ink"
            >
              <Download className="h-4 w-4" />
              {content.settings.exportCsv}
            </button>
            <p className="text-center text-xs text-slate-400">{content.settings.exportHint}</p>
            <div className="rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800">
              <div className="mb-1 font-medium text-ink dark:text-white">{content.settings.storage}</div>
              <div className="text-xs text-slate-400">
                交易 {state.transactions.length} · 商品 {state.products.length} · 往来 {state.partners.length} ·
                赊账 {state.credits.length} · 约 {storageLabel}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-danger">
            <Trash2 className="h-4 w-4" /> 删除模式
          </h3>
          <ToggleRow
            icon={<Trash2 className={`h-5 w-5 ${deleteMode ? 'text-danger' : ''}`} />}
            label="开启删除模式"
            hint="默认关闭；开启后账单、商品、往来、欠款、盘点记录才会显示删除按钮"
            on={deleteMode}
            onToggle={() => {
              if (deleteMode) updateSettings({ deleteMode: false })
              else setAskDeleteOn(true)
            }}
          />
          <div
            className={`mt-4 rounded-xl p-3 text-center text-xs ${
              deleteMode
                ? 'bg-danger/10 font-medium text-danger'
                : 'bg-slate-50 text-slate-400 dark:bg-slate-800'
            }`}
          >
            {deleteMode
              ? '删除模式已开启：各列表已显示删除按钮，删除后无法恢复，用完请关闭。'
              : '删除按钮默认隐藏，防止误触；确需删除时请开启上方开关。'}
          </div>
        </Card>

        <p className="pb-4 text-center text-xs text-slate-400">{content.footer.hint}</p>
      </div>
      {askDeleteOn && (
        <ConfirmDialog
          title="开启删除模式？"
          message={'开启后，账单流水、商品、往来、欠款和盘点记录旁会显示删除按钮。\n删除后无法恢复，请谨慎操作；用完请及时关闭。'}
          confirmText="确认开启"
          onCancel={() => setAskDeleteOn(false)}
          onConfirm={() => {
            updateSettings({ deleteMode: true })
            setAskDeleteOn(false)
          }}
        />
      )}
    </div>
  )
}

function ToggleRow({
  icon,
  label,
  hint,
  on,
  onToggle,
}: {
  icon?: React.ReactNode
  label: string
  hint?: string
  on: boolean
  onToggle: () => void
}) {
  return (
    <button onClick={onToggle} className="flex w-full items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="text-slate-500">{icon}</span>}
        <span>
          <span className="block text-sm font-medium text-ink dark:text-white">{label}</span>
          {hint && <span className="block text-xs text-slate-400">{hint}</span>}
        </span>
      </span>
      <span
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-brand' : 'bg-slate-200 dark:bg-slate-700'}`}
      >
        <span
          className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </span>
    </button>
  )
}
