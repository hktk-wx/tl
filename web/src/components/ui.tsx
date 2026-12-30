import type { HTMLAttributes, ReactNode } from 'react'

export function Card({
  className = '',
  children,
  onClick,
}: {
  className?: string
  children: ReactNode
  onClick?: () => void
}) {
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      {children}
    </div>
  )
}

export function PageHeader({
  title,
  sub,
  right,
  titleProps,
}: {
  title: string
  sub?: string
  right?: ReactNode
  titleProps?: HTMLAttributes<HTMLHeadingElement>
}) {
  const { className: titleClassName = '', ...titleRest } = titleProps ?? {}
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 {...titleRest} className={`text-2xl font-bold text-ink dark:text-white ${titleClassName}`}>
          {title}
        </h1>
        {sub && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function Pill({
  active = false,
  onClick,
  children,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
        active
          ? 'bg-brand text-white'
          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
      }`}
    >
      {children}
    </button>
  )
}

export function EmptyState({ icon, text }: { icon?: ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      {icon}
      <p className="text-sm text-slate-400 dark:text-slate-500">{text}</p>
    </div>
  )
}

export function StatLabel({ children }: { children: ReactNode }) {
  return <span className="text-xs font-medium text-slate-400 dark:text-slate-500">{children}</span>
}
