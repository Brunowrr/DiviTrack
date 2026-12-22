import { normalizeTicker } from './ids'

export interface TickerSuggestion {
  ticker: string
  name: string
  logoUrl: string | null
}

interface BrapiTickerResult {
  symbol?: string
  name?: string
  longName?: string
  isActive?: boolean
  logoUrl?: string | null
}

interface BrapiTickerSearchResponse {
  results?: BrapiTickerResult[]
}

export function isFractionalTicker(ticker: string): boolean {
  return /F$/i.test(normalizeTicker(ticker))
}

export function mapTickerSuggestion(item: BrapiTickerResult): TickerSuggestion | null {
  const ticker = normalizeTicker(item.symbol ?? '')
  const name = (item.name || item.longName || '').trim()
  if (!ticker || !name || item.isActive === false || isFractionalTicker(ticker)) {
    return null
  }
  return {
    ticker,
    name,
    logoUrl: item.logoUrl ?? null,
  }
}

export async function searchTickers(query: string, limit = 8): Promise<TickerSuggestion[]> {
  const search = query.trim()
  if (search.length < 2) return []

  const url = new URL('https://brapi.dev/api/v2/tickers')
  url.searchParams.set('search', search)
  url.searchParams.set('limit', String(Math.max(limit * 2, 8)))

  const response = await fetch(url.toString())
  if (!response.ok) {
    throw new Error('Não foi possível buscar o nome da ação agora.')
  }

  const payload = (await response.json()) as BrapiTickerSearchResponse
  const seen = new Set<string>()
  const suggestions: TickerSuggestion[] = []

  for (const item of payload.results ?? []) {
    const mapped = mapTickerSuggestion(item)
    if (!mapped || seen.has(mapped.ticker)) continue
    seen.add(mapped.ticker)
    suggestions.push(mapped)
    if (suggestions.length >= limit) break
  }

  return suggestions
}

export function findExactTicker(suggestions: TickerSuggestion[], ticker: string): TickerSuggestion | undefined {
  const normalized = normalizeTicker(ticker)
  return suggestions.find((item) => item.ticker === normalized)
}
