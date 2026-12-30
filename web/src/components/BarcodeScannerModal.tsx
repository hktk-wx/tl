import { useEffect, useRef, useState } from 'react'
import { ScanLine, X } from 'lucide-react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { DecodeHintType } from '@zxing/library'

/**
 * 实时扫码：打开摄像头取景，条码进入画面后自动识别。
 * 识别在本机浏览器完成，不上传图片，不产生任何接口费用。
 * 注意：手机浏览器只允许 HTTPS（或 localhost）网页调用摄像头。
 */
export default function BarcodeScannerModal({
  onDetected,
  onClose,
  title = '扫描商品条码',
  hint = '把商品包装上的条码放进框内，听到 / 看到识别后会自动填入',
}: {
  onDetected: (code: string) => void
  onClose: () => void
  title?: string
  hint?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const detectedRef = useRef(onDetected)
  const closeRef = useRef(onClose)
  const doneRef = useRef(false)
  detectedRef.current = onDetected
  closeRef.current = onClose

  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let controls: IScannerControls | undefined

    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setError(
          '当前页面不是 HTTPS 安全地址，手机浏览器不允许网页调用摄像头实时扫码。请改用 HTTPS 地址打开本系统；也可以先手动输入条码。',
        )
        return
      }
      try {
        const reader = new BrowserMultiFormatReader(new Map([[DecodeHintType.TRY_HARDER, true]]))
        controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          videoRef.current ?? undefined,
          (result, _err, ctrl) => {
            if (cancelled || doneRef.current) return
            const text = result?.getText().trim()
            if (!text) return
            doneRef.current = true
            ctrl.stop()
            detectedRef.current(text)
            closeRef.current()
          },
        )
        if (cancelled) {
          controls.stop()
        } else {
          setStatus('scanning')
        }
      } catch (e) {
        if (cancelled) return
        const name = (e as { name?: string } | null)?.name ?? ''
        let msg = '摄像头打开失败，请关闭其他占用摄像头的程序后重试。'
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          msg = '没有摄像头权限。请在浏览器地址栏左侧的站点设置中允许使用摄像头，然后重试。'
        } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
          msg = '没有找到可用的摄像头，请确认设备有摄像头后重试。'
        } else if (name === 'NotReadableError') {
          msg = '摄像头正被其他应用占用，请关闭占用摄像头的应用后重试。'
        }
        setStatus('error')
        setError(msg)
      }
    }

    void start()
    return () => {
      cancelled = true
      controls?.stop()
      const stream = videoRef.current?.srcObject as MediaStream | null
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-950/80" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[94vh] overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink dark:text-white">
            <ScanLine className="h-5 w-5 text-brand" /> {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭扫码"
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative mt-3 overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="h-[56vh] max-h-[420px] min-h-[260px] w-full object-cover"
          />
          {status === 'scanning' && (
            <>
              <div className="pointer-events-none absolute inset-x-6 top-1/2 h-36 -translate-y-1/2 rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/90" />
            </>
          )}
          {status === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-white/90">
              正在打开摄像头…
            </div>
          )}
        </div>

        {status === 'scanning' && (
          <p className="mt-3 text-center text-sm text-slate-500 dark:text-slate-300">
            {hint}
          </p>
        )}
        {status === 'error' && (
          <div className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          取消
        </button>
      </div>
    </div>
  )
}
