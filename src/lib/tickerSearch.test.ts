import { describe, expect, it } from 'vitest'
import { findExactTicker, isFractionalTicker, mapTickerSuggestion } from './tickerSearch'

describe('busca de ticker', () => {
  it('ignora mercado fracionário', () => {
    expect(isFractionalTicker('PETR4F')).toBe(true)
    expect(mapTickerSuggestion({ symbol: 'PETR4F', name: 'PETROBRAS' })).toBeNull()
  })

  it('monta sugestão com código e nome', () => {
    expect(mapTickerSuggestion({ symbol: 'petr4', name: 'PETROLEO BRASILEIRO S.A. PETROBRAS' })).toEqual({
      ticker: 'PETR4',
      name: 'PETROLEO BRASILEIRO S.A. PETROBRAS',
      logoUrl: null,
    })
  })

  it('encontra o código exato na lista', () => {
    const match = findExactTicker(
      [
        { ticker: 'PETR3', name: 'Petrobras ON', logoUrl: null },
        { ticker: 'PETR4', name: 'Petrobras PN', logoUrl: null },
      ],
      'petr4',
    )
    expect(match?.ticker).toBe('PETR4')
  })
})
