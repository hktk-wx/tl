import { useRef, useState } from 'react'
import { Image as ImageIcon, ScanLine } from 'lucide-react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { DecodeHintType } from '@zxing/library'
import BarcodeScannerModal from './BarcodeScannerModal'

/**
 * 商品条码输入框：可直接手输，也可用摄像头实时扫码 / 从相册识别。
 * 识别在手机本地完成，不上传图片、不产生 AI 费用。
 */
export default function BarcodeInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  ariaLabel?: string
}) {
  const albumRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanOpen, setScanOpen] = useState(false)

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setMsg('正在识别条码…')
    const url = URL.createObjectURL(file)
    try {
      const reader = new BrowserMultiFormatReader(new Map([[DecodeHintType.TRY_HARDER, true]]))
      const result = await reader.decodeFromImageUrl(url)
      onChange(result.getText().trim())
      setMsg('已识别并填入条码')
    } catch {
      setMsg('没识别到条码，请让条码占满画面、光线充足后重拍，或手动输入')
    } finally {
      URL.revokeObjectURL(url)
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex items-stretch gap-1.5">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="field-input min-w-0 flex-1 font-mono"
          placeholder={placeholder}
          aria-label={ariaLabel}
        />
        <input
          ref={albumRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="从相册选择条码照片"
          onChange={handleFile}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => setScanOpen(true)}
          className="flex shrink-0 items-center gap-1 rounded-lg bg-brand/10 px-2.5 text-xs font-semibold text-brand disabled:opacity-50"
          title="打开摄像头实时扫描条码"
        >
          <ScanLine className="h-4 w-4" /> 扫码
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => albumRef.current?.click()}
          aria-label="从相册选择条码照片"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 disabled:opacity-50 dark:border-slate-700"
          title="从相册选条码照片"
        >
          <ImageIcon className="h-4 w-4" />
        </button>
      </div>
      {msg && <p className="mt-1 text-[11px] text-slate-400">{msg}</p>}
      {scanOpen && (
        <BarcodeScannerModal
          onDetected={(code) => {
            onChange(code)
            setMsg('已扫描到条码并填入')
            setScanOpen(false)
          }}
          onClose={() => setScanOpen(false)}
        />
      )}
    </div>
  )
}
