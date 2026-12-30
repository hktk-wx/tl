import { describe, it, expect, beforeEach } from 'vitest'
import { api, loadInitialDark, STORAGE_KEY } from './api'
import { createSeedState } from '../data/seedFinance'

let store: Map<string, string>

beforeEach(() => {
  store = new Map()
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v))
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear(),
    key: () => null,
    get length() {
      return store.size
    },
  } as unknown as Storage
})

describe('localStorage 持久化与回退', () => {
  it('空存储回退 seed（14 笔交易）', () => {
    const s = api.load()
    expect(s.version).toBe(1)
    expect(s.transactions).toHaveLength(14)
    expect(s.products).toHaveLength(8)
  })

  it('损坏 JSON 安全回退 seed，不抛错', () => {
    localStorage.setItem(STORAGE_KEY, '{bad json')
    expect(api.load().transactions).toHaveLength(14)
  })

  it('旧版本数据回退 seed', () => {
    const old = createSeedState()
    old.version = 0
    localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    expect(api.load().transactions).toHaveLength(14)
  })

  it('保存后完整读回', () => {
    const s = createSeedState()
    s.settings.darkMode = true
    s.settings.visibility = 'management'
    api.save(s)
    const loaded = api.load()
    expect(loaded.settings.darkMode).toBe(true)
    expect(loaded.settings.visibility).toBe('management')
    expect(loaded.transactions).toHaveLength(14)
  })

  it('旧数据缺少删除模式时默认关闭', () => {
    const s = createSeedState()
    delete (s.settings as { deleteMode?: boolean }).deleteMode
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    expect(api.load().settings.deleteMode).toBe(false)
  })

  it('loadInitialDark 预读深色模式', () => {
    expect(loadInitialDark()).toBe(false)
    const s = createSeedState()
    s.settings.darkMode = true
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    expect(loadInitialDark()).toBe(true)
  })
})
