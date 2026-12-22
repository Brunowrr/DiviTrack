import { describe, expect, it } from 'vitest'
import { classifyAsset } from './assets'

describe('classificação de ativos', () => {
  it('reconhece ações pelo código', () => {
    expect(classifyAsset('PETR4', 'Petrobras')).toBe('acao')
    expect(classifyAsset('ITUB4', 'Itaú')).toBe('acao')
    expect(classifyAsset('TAEE11', 'Taesa')).toBe('acao')
  })

  it('reconhece FIIs pelo código ou pelo nome', () => {
    expect(classifyAsset('HGLG11', 'CSHG Logística')).toBe('fii')
    expect(classifyAsset('MXRF11', 'Maxi Renda')).toBe('fii')
    expect(classifyAsset('KNRI11', 'Kinea Renda Imobiliária FII')).toBe('fii')
    expect(classifyAsset('XPML11', 'Fundo de Investimento Imobiliário')).toBe('fii')
  })
})
