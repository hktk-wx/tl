import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { api } from './lib/api'
import { createSeedState } from './data/seedFinance'
import {
  addAdjustment,
  addCredit,
  addProductCategory,
  addTx,
  deleteAdjustment,
  deleteCredit,
  deletePartner,
  deleteProduct,
  deleteTx,
  saveProductPrices,
  settleCredit,
  settlePartnerDebts,
  toggleBill,
  toggleProductActive,
  updatePartner,
  updateProduct,
  updateSettings,
  updateTx,
  uid,
} from './lib/ledger'
import { nextInternalBarcode } from './utils/barcode'
import type {
  Bill,
  Credit,
  FinanceState,
  Partner,
  PriceType,
  Product,
  Settings,
  StockAdjustment,
  Tx,
  TxInput,
  ProductInput,
} from './lib/types'

export type { TxInput, ProductInput }

interface FinanceApi {
  state: FinanceState
  addTx(tx: TxInput): void
  updateTx(id: string, patch: Partial<Tx>): void
  deleteTx(id: string): void
  deleteProduct(id: string): void
  deleteAdjustment(id: string): void
  deletePartner(id: string): void
  deleteCredit(id: string): void
  addProduct(p: ProductInput): string
  updateProduct(id: string, patch: Partial<Product>): void
  saveProductPrices(id: string, prices: Record<PriceType, number>): void
  addProductCategory(name: string): void
  toggleProductActive(id: string): void
  addAdjustment(adj: Omit<StockAdjustment, 'id'>): void
  addPartner(p: Omit<Partner, 'id'>): string
  updatePartner(id: string, patch: Partial<Partner>): void
  addCredit(c: Omit<Credit, 'id'>): void
  settleCredit(id: string, amount: number): void
  settlePartnerDebts(partnerId: string, direction: Credit['direction'], amount: number): void
  toggleBill(id: string): void
  updateSettings(patch: Partial<Settings>): void
  reset(): void
}

const FinanceContext = createContext<FinanceApi | null>(null)

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FinanceState>(() => api.load())

  const mutate = (fn: (draft: FinanceState) => void) => {
    setState((prev) => {
      const next: FinanceState = structuredClone(prev)
      fn(next)
      return next
    })
  }

  useEffect(() => {
    api.save(state)
  }, [state])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.settings.darkMode)
  }, [state.settings.darkMode])

  const api2: FinanceApi = {
    state,

    addTx(tx) {
      mutate((d) => {
        addTx(d, tx)
      })
    },
    updateTx(id, patch) {
      mutate((d) => {
        updateTx(d, id, patch)
      })
    },
    deleteTx(id) {
      mutate((d) => {
        deleteTx(d, id)
      })
    },
    deleteProduct(id) {
      mutate((d) => {
        deleteProduct(d, id)
      })
    },
    deleteAdjustment(id) {
      mutate((d) => {
        deleteAdjustment(d, id)
      })
    },
    deletePartner(id) {
      mutate((d) => {
        deletePartner(d, id)
      })
    },
    deleteCredit(id) {
      mutate((d) => {
        deleteCredit(d, id)
      })
    },
    addProduct(p) {
      const id = uid('p')
      mutate((d) => {
        d.products.push({
          ...p,
          id,
          barcode: (p.barcode ?? '').trim() || nextInternalBarcode(d.products),
          priceHistory: [],
        })
      })
      return id
    },
    updateProduct(id, patch) {
      mutate((d) => {
        updateProduct(d, id, patch)
      })
    },
    saveProductPrices(id, prices) {
      mutate((d) => {
        saveProductPrices(d, id, prices)
      })
    },
    addProductCategory(name) {
      mutate((d) => {
        addProductCategory(d, name)
      })
    },
    toggleProductActive(id) {
      mutate((d) => {
        toggleProductActive(d, id)
      })
    },
    addAdjustment(adj) {
      mutate((d) => {
        addAdjustment(d, adj)
      })
    },
    addPartner(p) {
      const id = uid('pt')
      mutate((d) => {
        d.partners.push({ ...p, id })
      })
      return id
    },
    updatePartner(id, patch) {
      mutate((d) => {
        updatePartner(d, id, patch)
      })
    },
    addCredit(c) {
      mutate((d) => {
        addCredit(d, c)
      })
    },
    settleCredit(id, amount) {
      mutate((d) => {
        settleCredit(d, id, amount)
      })
    },
    settlePartnerDebts(partnerId, direction, amount) {
      mutate((d) => {
        settlePartnerDebts(d, partnerId, direction, amount)
      })
    },
    toggleBill(id) {
      mutate((d) => {
        toggleBill(d, id)
      })
    },
    updateSettings(patch) {
      mutate((d) => {
        updateSettings(d, patch)
      })
    },
    reset() {
      const fresh = createSeedState()
      fresh.settings = state.settings
      setState(fresh)
    },
  }

  return <FinanceContext.Provider value={api2}>{children}</FinanceContext.Provider>
}

export function useFinance(): FinanceApi {
  const ctx = useContext(FinanceContext)
  if (!ctx) throw new Error('useFinance must be used within FinanceProvider')
  return ctx
}
