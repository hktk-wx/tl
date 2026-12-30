import type { ReactNode } from 'react'
import {
  Accessibility,
  BarChart3,
  Boxes,
  FileText,
  Home,
  Moon,
  Package,
  Plus,
  Receipt,
  Settings,
  Sun,
  Trash2,
  Users,
} from 'lucide-react'
import { content } from '../content'
import type { Route } from '../App'
import { useFinance } from '../store'
import { useUi } from '../lib/ui'
import { budgetInfo, todayStats } from '../utils/calc'
import { fmtMoney } from '../utils/format'

const ICONS: Record<string, typeof Home> = {
  home: Home,
  bookkeeping: Receipt,
  quote: FileText,
  products: Package,
  stock: Boxes,
  assets: Users,
  stats: BarChart3,
  settings: Settings,
}

const ORDER: Route[] = [
  'home',
  'bookkeeping',
  'quote',
  'products',
  'stock',
  'assets',
  'stats',
  'settings',
]

function BrandMark() {
  return (
    <svg viewBox="0 0 64 64" className="h-9 w-9 shrink-0" aria-hidden>
      <rect width="64" height="64" rx="14" fill="#0F172A" />
      <path
        d="M18 40c0-11 7-19 18-19s14 7 14 12-6 11-14 11-5-3-5-3"
        fill="none"
        stroke="#059669"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path d="M20 46h24" stroke="#E2E8F0" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  )
}

function Sidebar({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  const { state, updateSettings } = useFinance()
  const t = todayStats(state)
  const b = budgetInfo(state)
  const elder = state.settings.elderMode

  return (
    <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:flex">
      <div className="flex items-center gap-2.5 px-5 pb-4 pt-6">
        <BrandMark />
        <div className="leading-tight">
          <div className="text-base font-bold text-ink dark:text-white">{content.brand}</div>
          <div className="text-[11px] text-slate-400">{content.shop.name}</div>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {ORDER.map((r) => {
          const Icon = ICONS[r]
          const active = route === r
          return (
            <button
              key={r}
              onClick={() => navigate(r)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-brand/10 text-brand'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 2} />
              {content.nav[r as keyof typeof content.nav]}
            </button>
          )
        })}
      </nav>

      <div className="space-y-2 px-4 pb-4">
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-lg bg-slate-50 py-2 dark:bg-slate-800">
            <div className="text-[10px] text-slate-400">今日利润</div>
            <div className={`font-mono text-sm font-semibold ${t.profit >= 0 ? 'text-brand' : 'text-danger'}`}>
              {fmtMoney(t.profit)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 py-2 dark:bg-slate-800">
            <div className="text-[10px] text-slate-400">剩余预算</div>
            <div className={`font-mono text-sm font-semibold ${b.over ? 'text-danger' : 'text-ink dark:text-white'}`}>
              {fmtMoney(b.left)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => updateSettings({ darkMode: !state.settings.darkMode })}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            {state.settings.darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            深色
          </button>
          <button
            onClick={() => updateSettings({ elderMode: !elder })}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium ${
              elder
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <Accessibility className="h-4 w-4" />
            大字
          </button>
        </div>

        <button
          onClick={() => navigate('bookkeeping')}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600"
        >
          <Plus className="h-4 w-4" strokeWidth={2.6} />
          {content.nav.add}
        </button>
      </div>
    </aside>
  )
}

function MobileHeader() {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-2.5 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 md:hidden">
      <BrandMark />
      <div className="text-base font-bold text-ink dark:text-white">{content.brand}</div>
    </header>
  )
}

const MOBILE_TABS: Array<{ route: Route; icon: typeof Home }> = [
  { route: 'home', icon: Home },
  { route: 'products', icon: Package },
  { route: 'assets', icon: Users },
  { route: 'settings', icon: Settings },
]

function BottomTabs({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  const { openAdd } = useUi()
  const halves = [MOBILE_TABS.slice(0, 2), MOBILE_TABS.slice(2)]
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-safe dark:border-slate-800 dark:bg-slate-900 md:hidden">
      <div className="grid grid-cols-5 items-end">
        {halves[0].map(({ route: r, icon: Icon }) => (
          <Tab key={r} route={r} navigate={navigate} active={route === r} Icon={Icon} label={content.nav[r as keyof typeof content.nav]} />
        ))}
        <div className="relative flex justify-center">
          <button
            onClick={() => openAdd()}
            aria-label={content.nav.add}
            className="relative -top-5 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 transition-transform active:scale-95"
          >
            <Plus className="h-7 w-7" strokeWidth={2.6} />
          </button>
        </div>
        {halves[1].map(({ route: r, icon: Icon }) => (
          <Tab key={r} route={r} navigate={navigate} active={route === r} Icon={Icon} label={content.nav[r as keyof typeof content.nav]} />
        ))}
      </div>
    </nav>
  )
}

function Tab({
  route,
  navigate,
  active,
  Icon,
  label,
}: {
  route: Route
  navigate: (r: Route) => void
  active: boolean
  Icon: typeof Home
  label: string
}) {
  return (
    <button
      onClick={() => navigate(route)}
      className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${
        active ? 'text-brand' : 'text-slate-400'
      }`}
    >
      <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} />
      {label}
    </button>
  )
}

export default function AppShell({
  route,
  navigate,
  children,
}: {
  route: Route
  navigate: (r: Route) => void
  children: ReactNode
}) {
  const { state } = useFinance()
  const deleteMode = !!state.settings.deleteMode
  return (
    <div className="min-h-screen">
      <Sidebar route={route} navigate={navigate} />
      <MobileHeader />
      <main className="md:pl-60">
        <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 md:px-8 md:pb-12 md:pt-8">
          {deleteMode && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>删除模式已开启：各列表会显示删除按钮，完成后请到「设置」关闭。</span>
            </div>
          )}
          {children}
        </div>
      </main>
      <BottomTabs route={route} navigate={navigate} />
    </div>
  )
}
