import { useState } from 'react'
import { RefreshCw, ScanLine, Search, X } from 'lucide-react'
import { content } from '../content'
import type { Product } from '../lib/types'
import { visiblePriceTypes } from '../utils/calc'
import { fmtMoney } from '../utils/format'
import { findProductByBarcode } from '../utils/scan'
import BarcodeScannerModal from './BarcodeScannerModal'

type ScanStatus = 'idle' | 'found' | 'nomatch'

/**
 * 扫码识价：打开后直接用摄像头实时取景扫码，识别到条码 / 二维码后匹配商品并显示价格。
 * 全部在本机浏览器完成，不上传图片、不调用云端 AI，不产生调用费用；默认只显示售价。
 */
export default function PhotoPriceModal({
  products,
  showCost,
  onClose,
}: {
  products: Product[]
  showCost: boolean
  onClose: () => void
}) {
  const [scanOpen, setScanOpen] = useState(true)
  const [status, setStatus] = useState<ScanStatus>('idle')
  const [code, setCode] = useState('')
  const [manual, setManual] = useState('')
  const [match, setMatch] = useState<Product | null>(null)

  function lookup(raw: string) {
    const value = raw.trim()
    if (!value) return
    setCode(value)
    setManual(value)
    const found = findProductByBarcode(products, value)
    setMatch(found ?? null)
    setStatus(found ? 'found' : 'nomatch')
  }

  const prices = visiblePriceTypes(showCost ? 'management' : 'sales')
  const fields = content.products.fields

  return (
    <>
      <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={content.products.scanPrice}>
        <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
        <div className="absolute inset-x-0 bottom-0 max-h-[92vh] overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink dark:text-white">
              <ScanLine className="h-5 w-5 text-brand" /> {content.products.scanPrice}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={content.bookkeeping.cancel}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            把商品包装上的<strong>条码或二维码</strong>对准取景框，识别后会自动显示价格。首次使用请先在「商品 → 编辑」里填写商品条码。
          </p>

          {status === 'idle' && (
            <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              点击下方「开始扫码」打开摄像头，条码进入画面后会自动识别。
            </div>
          )}

          {status === 'nomatch' && (
            <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <div>识别到的内容：</div>
              <div className="mt-1 break-all font-mono text-xs font-semibold">{code}</div>
              <div className="mt-2">没有找到条码相同的商品。请在「商品 → 编辑」里把这个条码填到对应商品的「商品条码」中。</div>
            </div>
          )}

          {status === 'found' && match && (
            <div className="mt-4 rounded-2xl border-2 border-brand/40 bg-brand/5 p-4">
              <div className="text-xs font-medium text-brand">识别成功</div>
              <div className="mt-1 text-lg font-bold text-ink dark:text-white">{match.name}</div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {[match.brand, match.spec, match.unit].filter(Boolean).join(' · ')}
              </div>
              <div className="mt-3 divide-y divide-brand/10 rounded-xl bg-white px-3 dark:bg-slate-900">
                {prices.map((k) => (
                  <div key={k} className="flex items-center justify-between py-2.5">
                    <span className="text-sm text-slate-500 dark:text-slate-400">{content.priceTypes[k]}</span>
                    <span
                      className={`font-mono text-base font-bold ${k === 'retail' ? 'text-brand' : 'text-ink dark:text-white'}`}
                    >
                      {fmtMoney(match.prices[k])}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-[11px] text-slate-400">
                {showCost ? '个人视角已解锁：显示完整价格' : '当前仅显示售价'}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-sm font-semibold text-white"
          >
            {status === 'idle' ? <ScanLine className="h-5 w-5" /> : <RefreshCw className="h-5 w-5" />}
            {status === 'idle' ? '开始扫码' : '重新扫码'}
          </button>

          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="mb-1.5 text-xs font-medium text-slate-400">也可以手动输入条码查询</div>
            <div className="flex gap-2">
              <input
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') lookup(manual)
                }}
                className="field-input flex-1 font-mono"
                placeholder="输入商品条码数字"
                aria-label={fields.barcode}
              />
              <button
                type="button"
                onClick={() => lookup(manual)}
                disabled={!manual.trim()}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-ink"
              >
                <Search className="h-4 w-4" /> 查询
              </button>
            </div>
          </div>
        </div>
      </div>

      {scanOpen && (
        <BarcodeScannerModal
          title={content.products.scanPrice}
          hint="把商品包装上的条码或二维码放进框内，识别后会自动显示价格"
          onDetected={lookup}
          onClose={() => setScanOpen(false)}
        />
      )}
    </>
  )
}
