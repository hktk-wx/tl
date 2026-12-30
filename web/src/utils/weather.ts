/** 武川县城（可镇）坐标：仅用于首页时间天气卡片，无定位权限、无付费接口。 */
export const WEATHER_PLACE = '武川'
const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=41.098&longitude=111.458&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FShanghai&forecast_days=1'
export const WEATHER_CACHE_KEY = 'qingqi-weather-v1'
export const WEATHER_TTL_MS = 30 * 60 * 1000

export type WeatherKind = 'sunny' | 'partly' | 'cloudy' | 'rain' | 'snow' | 'storm' | 'fog'

export interface WeatherNow {
  temp: number
  apparent: number
  code: number
  windSpeed: number
  max: number
  min: number
  updatedAt: number
}

/** WMO 天气代码 → 页面图标类别 */
export function weatherKind(code: number): WeatherKind {
  if (code === 0) return 'sunny'
  if (code === 1 || code === 2) return 'partly'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'rain'
  if (code >= 61 && code <= 67) return 'rain'
  if (code >= 71 && code <= 77) return 'snow'
  if (code >= 80 && code <= 82) return 'rain'
  if (code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return 'partly'
}

/** WMO 天气代码 → 中文短文案 */
export function weatherLabel(code: number): string {
  if (code === 0) return '晴'
  if (code === 1) return '晴间多云'
  if (code === 2) return '多云'
  if (code === 3) return '阴'
  if (code === 45 || code === 48) return '雾'
  if (code === 51 || code === 53 || code === 55) return '毛毛雨'
  if (code === 56 || code === 57 || code === 66 || code === 67) return '冻雨'
  if (code === 61 || code === 63 || code === 65) return ['小雨', '中雨', '大雨'][(code - 61) / 2] ?? '雨'
  if (code === 71 || code === 73 || code === 75) return ['小雪', '中雪', '大雪'][(code - 71) / 2] ?? '雪'
  if (code === 77) return '雪粒'
  if (code === 80 || code === 81 || code === 82) return ['小阵雨', '中阵雨', '强阵雨'][code - 80] ?? '阵雨'
  if (code === 85 || code === 86) return ['小阵雪', '大阵雪'][code - 85] ?? '阵雪'
  if (code === 95) return '雷阵雨'
  if (code === 96 || code === 99) return '雷阵雨伴冰雹'
  return '多云'
}

function toWeather(raw: unknown): WeatherNow | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const nums = ['temp', 'apparent', 'code', 'windSpeed', 'max', 'min', 'updatedAt'].map((k) => Number(obj[k]))
  if (nums.some((n) => !Number.isFinite(n))) return null
  const [temp, apparent, code, windSpeed, max, min, updatedAt] = nums
  return { temp, apparent, code, windSpeed, max, min, updatedAt }
}

export function readWeatherCache(): WeatherNow | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY)
    if (!raw) return null
    return toWeather(JSON.parse(raw))
  } catch {
    return null
  }
}

export function isWeatherFresh(w: WeatherNow, now = Date.now()): boolean {
  return now - w.updatedAt < WEATHER_TTL_MS && w.updatedAt <= now + 60_000
}

/** 免费、免密钥的 Open-Meteo 实时天气；失败时由调用方保留旧缓存或显示不可用。 */
export async function fetchWeather(timeoutMs = 8000): Promise<WeatherNow> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(WEATHER_URL, { signal: controller.signal })
    if (!res.ok) throw new Error(`weather http ${res.status}`)
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; apparent_temperature?: number; weather_code?: number; wind_speed_10m?: number }
      daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] }
    }
    const cur = data.current
    const max = data.daily?.temperature_2m_max?.[0]
    const min = data.daily?.temperature_2m_min?.[0]
    if (
      !cur ||
      typeof cur.temperature_2m !== 'number' ||
      typeof cur.weather_code !== 'number' ||
      typeof cur.apparent_temperature !== 'number' ||
      typeof cur.wind_speed_10m !== 'number' ||
      typeof max !== 'number' ||
      typeof min !== 'number'
    ) {
      throw new Error('weather response invalid')
    }
    const result: WeatherNow = {
      temp: cur.temperature_2m,
      apparent: cur.apparent_temperature,
      code: cur.weather_code,
      windSpeed: cur.wind_speed_10m,
      max,
      min,
      updatedAt: Date.now(),
    }
    try {
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(result))
    } catch {
      // 隐私模式等场景缓存失败不影响显示
    }
    return result
  } finally {
    window.clearTimeout(timer)
  }
}
