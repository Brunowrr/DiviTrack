export function parseShareQuantity(raw: string): number {
  const trimmed = raw.trim()
  if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    return Number(trimmed.replace(/\./g, ''))
  }
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed)
  }
  return Number.NaN
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function roundRate(value: number): number {
  return Math.round((value + Number.EPSILON) * 1e8) / 1e8
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export function formatPerShare(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  }).format(value)
}

export function formatQuantity(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value)
}

export function formatPercent(rate: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rate)
}
