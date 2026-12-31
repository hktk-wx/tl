import { useCallback, useEffect, useState } from 'react'
import { useFinance } from './store'
import { UiProvider } from './lib/ui'
import AppShell from './components/AppShell'
import Home from './pages/Home'
import Transactions from './pages/Transactions'
import Quote from './pages/Quote'
import Products from './pages/Products'
import Stock from './pages/Stock'
import Partners from './pages/Partners'
import Stats from './pages/Stats'
import Settings from './pages/Settings'
import PrintBill from './pages/PrintBill'
import Labels from './pages/Labels'
import Pos from './pages/Pos'

export type Route =
  | 'home'
  | 'bookkeeping'
  | 'quote'
  | 'products'
  | 'stock'
  | 'assets'
  | 'stats'
  | 'settings'
  | 'print'
  | 'labels'
  | 'pos'

const VALID: Route[] = [
  'home',
  'bookkeeping',
  'quote',
  'products',
  'stock',
  'assets',
  'stats',
  'settings',
  'print',
  'labels',
  'pos',
]

function parseRoute(): Route {
  const h = window.location.hash.replace(/^#\/?/, '') as Route
  return VALID.includes(h) ? h : 'home'
}

function useHashRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(parseRoute)

  useEffect(() => {
    const onHash = () => setRoute(parseRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = useCallback((r: Route) => {
    window.location.hash = `/${r}`
    setRoute(r)
    window.scrollTo({ top: 0 })
  }, [])

  return [route, navigate]
}

export default function App() {
  const { state } = useFinance()
  const [route, navigate] = useHashRoute()

  useEffect(() => {
    document.documentElement.classList.toggle('elder', state.settings.elderMode)
  }, [state.settings.elderMode])

  const page = (() => {
    switch (route) {
      case 'bookkeeping':
        return <Transactions navigate={navigate} />
      case 'quote':
        return <Quote navigate={navigate} />
      case 'products':
        return <Products navigate={navigate} />
      case 'stock':
        return <Stock />
      case 'assets':
        return <Partners />
      case 'stats':
        return <Stats />
      case 'settings':
        return <Settings />
      case 'print':
        return <PrintBill navigate={navigate} />
      case 'labels':
        return <Labels navigate={navigate} />
      case 'pos':
        return <Pos navigate={navigate} />
      default:
        return <Home navigate={navigate} />
    }
  })()

  return (
    <UiProvider>
      <AppShell route={route} navigate={navigate}>
        {page}
      </AppShell>
    </UiProvider>
  )
}
