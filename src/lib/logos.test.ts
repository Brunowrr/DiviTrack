import { describe, expect, it } from 'vitest'
import { companyLogoUrl } from './logos'

describe('logo da empresa', () => {
  it('monta a URL pública da logo pelo código do ativo', () => {
    expect(companyLogoUrl('petr4')).toBe('https://icons.brapi.dev/icons/PETR4.svg')
    expect(companyLogoUrl('HGLG11')).toBe('https://icons.brapi.dev/icons/HGLG11.svg')
  })
})
