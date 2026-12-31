import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  ArrowRight,
  Boxes,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  FileText,
  Package,
  ShoppingCart,
  Sun,
} from 'lucide-react'
import { content } from '../content'
import { useFinance } from '../store'
import { useUi } from '../lib/ui'
import type { Route } from '../App'
import { isToday } from '../utils/calc'
import { Card } from '../components/ui'
import { TxRow } from '../components/tx'
import ConfirmDialog from '../components/ConfirmDialog'
import type { Tx } from '../lib/types'
import {
  fetchWeather,
  isWeatherFresh,
  readWeatherCache,
  weatherKind,
  weatherLabel,
  WEATHER_PLACE,
  type WeatherNow,
} from '../utils/weather'

export default function Home({ navigate }: { navigate: (r: Route) => void }) {
  const { state, deleteTx } = useFinance()
  const { openAdd } = useUi()
  const [pendingDelete, setPendingDelete] = useState<Tx | null>(null)
  const deleteMode = !!state.settings.deleteMode

  const todayTxs = useMemo(
    () => state.transactions.filter((x) => isToday(x.date)).slice(0, 6),
    [state.transactions],
  )
  const quick = [
    { icon: Package, ...content.home.quickCards[0] },
    { icon: Boxes, ...content.home.quickCards[1] },
    { icon: FileText, ...content.home.quickCards[2] },
  ]

  return (
    <div className="space-y-5">
      {/* 时间 / 天气卡片：长按进入经营统计详情 */}
      <TimeWeatherCard navigate={navigate} />

      {/* 快速收银入口（本阶段临时入口，首页大改是下一阶段） */}
      <button
        onClick={() => navigate('pos')}
        className="flex w-full items-center justify-center gap-3 rounded-2xl bg-brand py-5 text-xl font-bold text-white shadow-lg shadow-brand/30 transition-transform active:scale-[0.98]"
      >
        <ShoppingCart className="h-7 w-7" strokeWidth={2.4} />
        我要卖货 · 快速收银
      </button>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* 左栏：今日流水 */}
        <div className="min-w-0 space-y-5 lg:col-span-2">
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-bold text-ink dark:text-white">{content.home.todayFlow}</h2>
              <button
                onClick={() => navigate('bookkeeping')}
                className="flex items-center gap-1 text-sm font-medium text-brand"
              >
                全部 <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            {todayTxs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">{content.home.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayTxs.map((tx) => (
                  <TxRow
                    key={tx.id}
                    tx={tx}
                    onDelete={deleteMode ? () => setPendingDelete(tx) : undefined}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* 右栏：三宫格 */}
        <div className="min-w-0 space-y-5">
          <div className="grid grid-cols-3 gap-3">
            {quick.map((q) => (
              <button
                key={q.key}
                onClick={() => navigate(q.key as Route)}
                className="flex flex-col items-center gap-2 rounded-xl border border-slate-200/70 bg-white p-4 text-center shadow-sm transition-transform active:scale-95 dark:border-slate-800 dark:bg-slate-900"
              >
                <q.icon className="h-6 w-6 text-brand" />
                <span className="text-sm font-semibold text-ink dark:text-white">{q.title}</span>
                <span className="text-[11px] text-slate-400">{q.sub}</span>
              </button>
            ))}
          </div>

        </div>
      </div>
      {pendingDelete && (
        <ConfirmDialog
          title={`删除${content.txTypes[pendingDelete.type]}记录？`}
          message={`确定删除这笔 ${content.txTypes[pendingDelete.type]} ¥${pendingDelete.amount} 吗？\n删除后库存和关联欠款会自动回滚，且无法恢复。`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteTx(pendingDelete.id)
            setPendingDelete(null)
          }}
        />
      )}
    </div>
  )
}

function TimeWeatherCard({ navigate }: { navigate: (r: Route) => void }) {
  const [now, setNow] = useState(() => new Date())
  const [weather, setWeather] = useState<WeatherNow | null>(() => readWeatherCache())
  const [weatherFailed, setWeatherFailed] = useState(false)
  const holdTimer = useRef<number | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    let alive = true
    if (weather && isWeatherFresh(weather)) return
    fetchWeather()
      .then((w) => {
        if (!alive) return
        setWeather(w)
        setWeatherFailed(false)
      })
      .catch(() => {
        if (alive) setWeatherFailed(true)
      })
    return () => {
      alive = false
    }
    // 首页挂载时读取一次天气（缓存 30 分钟内不重复请求）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(
    () => () => {
      if (holdTimer.current) window.clearTimeout(holdTimer.current)
    },
    [],
  )

  function cancelHold() {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  function startHold(e: ReactPointerEvent<HTMLElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    cancelHold()
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null
      if ('vibrate' in navigator) navigator.vibrate(15)
      navigate('stats')
    }, 1000)
  }

  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`
  const hour = now.getHours()
  const greeting =
    hour < 5 ? '夜深了' : hour < 9 ? '早上好' : hour < 12 ? '上午好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'

  return (
    <section
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitTouchCallout: 'none' }}
      aria-label="时间与天气"
      className="relative select-none overflow-hidden rounded-2xl bg-ink p-5 text-white shadow-lg transition-transform active:scale-[0.995] md:p-6"
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand/20 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-sky-400/10 blur-2xl" />

      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <span>{greeting}</span>
            <span className="text-slate-500">·</span>
            <span className="truncate">{content.shop.name}</span>
          </div>
          <div className="mt-2 flex items-end gap-1.5">
            <div className="font-mono text-5xl font-semibold leading-none tracking-tight md:text-6xl">
              {hh}:{mm}
            </div>
            <div className="pb-0.5 font-mono text-base text-slate-400">{ss}</div>
          </div>
          <div className="mt-3 text-base font-medium text-slate-200">{dateLabel}</div>
        </div>

        <div className="rounded-xl bg-white/[0.06] px-4 py-3 sm:min-w-[230px] sm:text-right">
          {weather ? (
            <>
              <div className="flex items-center gap-2 sm:justify-end">
                <WeatherIcon code={weather.code} className="h-7 w-7 text-sky-300" />
                <span className="text-lg font-semibold">{weatherLabel(weather.code)}</span>
                <span className="font-mono text-4xl font-semibold">{Math.round(weather.temp)}°</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-300">
                体感 {Math.round(weather.apparent)}° · 最高 {Math.round(weather.max)}° / 最低 {Math.round(weather.min)}°
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {WEATHER_PLACE} · 风速 {Math.round(weather.windSpeed)} km/h
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-300">{weatherFailed ? '天气暂时获取不到' : '正在获取天气…'}</div>
          )}
        </div>
      </div>

      <div className="relative mt-4 border-t border-white/10 pt-3 text-[11px] text-slate-400">
        <span>{WEATHER_PLACE} · 实时天气</span>
      </div>
    </section>
  )
}

function WeatherIcon({ code, className }: { code: number; className?: string }) {
  const kind = weatherKind(code)
  if (kind === 'sunny') return <Sun className={className} />
  if (kind === 'cloudy') return <Cloud className={className} />
  if (kind === 'rain') return <CloudRain className={className} />
  if (kind === 'snow') return <CloudSnow className={className} />
  if (kind === 'storm') return <CloudLightning className={className} />
  if (kind === 'fog') return <CloudFog className={className} />
  return <CloudSun className={className} />
}
