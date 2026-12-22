import { describe, expect, it } from 'vitest'
import { parseShareQuantity } from './money'

describe('quantidade de ações', () => {
  it('aceita número inteiro e milhar brasileiro', () => {
    expect(parseShareQuantity('1000')).toBe(1000)
    expect(parseShareQuantity('1.000')).toBe(1000)
    expect(parseShareQuantity('1.000.000')).toBe(1000000)
  })

  it('rejeita valor inválido', () => {
    expect(Number.isNaN(parseShareQuantity('abc'))).toBe(true)
    expect(Number.isNaN(parseShareQuantity('10,5'))).toBe(true)
  })
})
