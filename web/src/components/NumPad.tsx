import { Delete } from 'lucide-react'

export type NumPadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back' | 'clear'

const ROWS: Array<Array<{ k: NumPadKey; label: string; icon?: boolean }>> = [
  [
    { k: '1', label: '1' },
    { k: '2', label: '2' },
    { k: '3', label: '3' },
  ],
  [
    { k: '4', label: '4' },
    { k: '5', label: '5' },
    { k: '6', label: '6' },
  ],
  [
    { k: '7', label: '7' },
    { k: '8', label: '8' },
    { k: '9', label: '9' },
  ],
  [
    { k: '.', label: '.' },
    { k: '0', label: '0' },
    { k: 'back', label: '退格', icon: true },
  ],
]

export function NumPad({
  onKey,
  showClear = true,
}: {
  onKey: (k: NumPadKey) => void
  showClear?: boolean
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {ROWS.map((row, i) =>
        row.map(({ k, label, icon }) => (
          <button
            key={k}
            type="button"
            onClick={() => onKey(k)}
            className="flex h-12 items-center justify-center rounded-xl bg-slate-100 text-lg font-semibold text-ink transition-colors active:bg-slate-200 dark:bg-slate-800 dark:text-white dark:active:bg-slate-700"
          >
            {icon ? <Delete className="h-5 w-5" /> : label}
          </button>
        )),
      )}
      {showClear && (
        <button
          type="button"
          onClick={() => onKey('clear')}
          className="col-span-3 flex h-11 items-center justify-center rounded-xl bg-slate-200/70 text-sm font-medium text-slate-600 active:bg-slate-300 dark:bg-slate-800 dark:text-slate-300"
        >
          清空
        </button>
      )}
    </div>
  )
}
