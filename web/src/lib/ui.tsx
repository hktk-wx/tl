import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import type { Tx } from './types'
import TransactionDrawer from '../components/TransactionDrawer'

interface Ui {
  openAdd: (tx?: Tx) => void
  closeDrawer: () => void
}

const UiContext = createContext<Ui>({ openAdd: () => {}, closeDrawer: () => {} })

export function useUi() {
  return useContext(UiContext)
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState<{ open: boolean; tx?: Tx }>({ open: false })
  const openAdd = useCallback((tx?: Tx) => setDrawer({ open: true, tx }), [])
  const closeDrawer = useCallback(() => setDrawer({ open: false }), [])

  return (
    <UiContext.Provider value={{ openAdd, closeDrawer }}>
      {children}
      <TransactionDrawer open={drawer.open} tx={drawer.tx} onClose={closeDrawer} />
    </UiContext.Provider>
  )
}
