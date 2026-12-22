export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase().replace(/\.SA$/i, '')
}

export function tickerRoot(ticker: string): string {
  const normalized = normalizeTicker(ticker)
  const match = normalized.match(/^([A-Z]{4})\d+$/)
  return match ? match[1] : normalized
}

export function shareClassFromTicker(ticker: string): string | null {
  const normalized = normalizeTicker(ticker)
  if (normalized.endsWith('11')) return 'UNIT'
  const last = normalized.slice(-1)
  if (last === '3') return 'ON'
  if (last === '4') return 'PN'
  if (last === '5') return 'PNA'
  if (last === '6') return 'PNB'
  if (last === '7') return 'PNC'
  if (last === '8') return 'PND'
  return null
}

export function normalizeShareClass(value: string | null | undefined): string | null {
  const normalized = (value ?? '').trim().toUpperCase()
  if (!normalized) return null
  if (normalized === 'UNT' || normalized === 'UNIT') return 'UNIT'
  return normalized
}

export function shareClassMatches(expected: string | null, actual: string | null | undefined): boolean {
  if (!expected) return true
  const normalizedActual = normalizeShareClass(actual)
  if (!normalizedActual) return true
  return normalizedActual === expected
}
