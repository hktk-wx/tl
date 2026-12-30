import { useMemo } from 'react'
import { ArrowLeft, Printer } from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import type { Route } from '../App'
import { loadQuote } from '../lib/quote'
import { fmtMoney, makeDocNo, toChineseUpper } from '../utils/format'

interface ReceiptLine {
  name: string
  unit: string
  qty: number
  price: number
}

export default function PrintBill({ navigate }: { navigate: (r: Route) => void }) {
  const { state } = useFinance()
  const draft = useMemo(() => loadQuote(), [])
  const docNo =
    draft?.docNo ??
    makeDocNo(
      new Date().toISOString().slice(0, 10),
      state.transactions.filter((t) => t.type === 'sale').length + 1,
    )
  const dateStr = draft?.date ?? new Date().toISOString().slice(0, 10)
  const lines = draft?.lines ?? []
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0)

  return (
    <div>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <button
          onClick={() => navigate('bookkeeping')}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" /> 返回账单
        </button>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Printer className="h-4 w-4" /> {content.quote.print}
        </button>
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <div className="print-area mx-auto w-[760px] max-w-none bg-white p-4 text-black shadow-sm print:w-full print:p-0 print:shadow-none">
          <Receipt
            copyLabel={content.print.customerCopy}
            docNo={docNo}
            date={dateStr}
            customer={draft?.customer ?? ''}
            phone={draft?.phone ?? ''}
            address={draft?.address ?? ''}
            note={draft?.note ?? ''}
            lines={lines}
            total={total}
          />
          <div className="cut-line my-2 flex items-center gap-3 text-[10px] text-slate-400 print:text-black">
            <div className="h-px flex-1 border-t border-dashed border-slate-300 print:border-black" />
            <span>{content.print.cutLine}</span>
            <div className="h-px flex-1 border-t border-dashed border-slate-300 print:border-black" />
          </div>
          <Receipt
            copyLabel={content.print.stubCopy}
            docNo={docNo}
            date={dateStr}
            customer={draft?.customer ?? ''}
            phone={draft?.phone ?? ''}
            address={draft?.address ?? ''}
            note={draft?.note ?? ''}
            lines={lines}
            total={total}
          />
        </div>
      </div>
    </div>
  )
}

function Receipt({
  copyLabel,
  docNo,
  date,
  customer,
  phone,
  address,
  note,
  lines,
  total,
}: {
  copyLabel: string
  docNo: string
  date: string
  customer: string
  phone: string
  address: string
  note: string
  lines: ReceiptLine[]
  total: number
}) {
  const [y, m, d] = date.split('-').map(Number)
  const shop = content.shop
  const rowCount = Math.max(13, lines.length)

  return (
    <div className="receipt-sheet relative border border-black px-3 pb-2 pr-10 pt-1.5 text-black">
      <div className="text-center">
        <h1 className="text-[26px] font-black leading-tight tracking-[1px]">{shop.name}</h1>
        <div className="relative mt-0.5 flex items-center justify-center">
          <span className="text-[22px] font-bold tracking-[0.4em]">销售清单</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2 whitespace-nowrap font-mono text-[18px] font-semibold text-red-600">
            № {docNo}
          </span>
        </div>
      </div>

      <div className="mt-2 text-[13px]">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <span>客户：</span>
            <span className="inline-block min-w-[7rem] max-w-[72%] truncate border-b border-black px-1 align-bottom">
              {customer || phone || '\u00a0'}
            </span>
            {phone && customer ? <span className="ml-2">电话：{phone}</span> : null}
          </div>
          <div className="shrink-0 font-mono">
            {y} 年 {m} 月 {d} 日
          </div>
        </div>
        {address && <div className="mt-0.5 truncate text-[12px]">地址：{address}</div>}
      </div>

      <table className="mt-1 w-full table-fixed border-collapse border border-black text-[13px]">
        <colgroup>
          <col style={{ width: 36 }} />
          <col />
          <col style={{ width: 48 }} />
          <col style={{ width: 48 }} />
          <col style={{ width: 64 }} />
          <col style={{ width: 84 }} />
        </colgroup>
        <thead>
          <tr>
            <th className="border border-black px-1 py-0.5 text-center font-semibold">序号</th>
            <th className="border border-black px-1 py-0.5 text-center font-semibold">产品名称</th>
            <th className="border border-black px-1 py-0.5 text-center font-semibold">单位</th>
            <th className="border border-black px-1 py-0.5 text-center font-semibold">数量</th>
            <th className="border border-black px-1 py-0.5 text-center font-semibold">单价</th>
            <th className="border border-black px-1 py-0.5 text-center font-semibold">金额</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }).map((_, i) => {
            const l = lines[i]
            return (
              <tr key={i} className="h-[22px]">
                <td className="border border-black px-1 text-center font-mono">{i + 1}</td>
                <td className="truncate border border-black px-1.5">{l?.name ?? ''}</td>
                <td className="border border-black px-1 text-center">{l?.unit ?? ''}</td>
                <td className="border border-black px-1 text-center font-mono">{l ? l.qty : ''}</td>
                <td className="border border-black px-1 text-right font-mono">
                  {l ? fmtMoney(l.price, '') : ''}
                </td>
                <td className="border border-black px-1 text-right font-mono">
                  {l ? fmtMoney(l.qty * l.price, '') : ''}
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="border border-black px-1.5 py-1 text-left">
              合计金额（大写）：{toChineseUpper(total)}
            </td>
            <td colSpan={2} className="border border-black px-1.5 py-1 text-right font-mono">
              ¥{fmtMoney(total, '')}
            </td>
          </tr>
        </tfoot>
      </table>

      {note && <div className="mt-1 truncate text-[11px]">备注：{note}</div>}

      <div className="mt-1 text-[11.5px] leading-[1.5]">
        <div>地址：{shop.address}</div>
        <div>
          电话：{shop.phone}
          {shop.slogan ? `　${shop.slogan}` : ''}
        </div>
      </div>

      <div
        className="absolute right-2 top-24 whitespace-nowrap text-[11px] tracking-[0.2em]"
        style={{ writingMode: 'vertical-rl' }}
      >
        {copyLabel}
      </div>
    </div>
  )
}
