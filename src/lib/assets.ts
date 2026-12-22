import type { AssetKind, Stock } from '../types'
import { normalizeTicker } from './ids'

const KNOWN_UNITS = new Set([
  'TAEE11',
  'SANB11',
  'KLBN11',
  'SAPR11',
  'ALUP11',
  'ENGI11',
  'BPAC11',
  'TIET11',
  'SULA11',
  'BIDI11',
  'BRBI11',
  'IGTI11',
  'AESB11',
  'CPLE11',
  'RNEW11',
  'MODL11',
])

export function classifyAsset(ticker: string, name = ''): AssetKind {
  const normalized = normalizeTicker(ticker)
  const label = name.trim().toUpperCase()

  if (/\bETF\b|FUNDO DE INDICE|FUNDO DE ÍNDICE/.test(label)) return 'acao'
  if (/\bFII\b|FUNDO DE INVESTIMENTO IMOBILI|FDO\.?\s*INV\.?\s*IMOB|FIAGRO|FUNDO IMOBILI/.test(label)) {
    return 'fii'
  }
  if (KNOWN_UNITS.has(normalized)) return 'acao'
  if (normalized.endsWith('11')) return 'fii'
  return 'acao'
}

export function assetKindOf(stock: Pick<Stock, 'ticker' | 'name' | 'kind'>): AssetKind {
  return stock.kind ?? classifyAsset(stock.ticker, stock.name)
}

export function assetKindLabel(kind: AssetKind): string {
  return kind === 'fii' ? 'Fundo imobiliário' : 'Ação'
}
