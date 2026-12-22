import { describe, expect, it } from 'vitest'
import { computeTaxes, jcpRateOn } from './tax'

describe('impostos de proventos', () => {
  it('aplica 15% de JCP antes de 2026 e 17,5% a partir de 2026', () => {
    expect(jcpRateOn('2025-12-20', '2026-12-20')).toBe(0.15)
    expect(jcpRateOn('2026-01-04', '2026-12-20')).toBe(0.175)
  })

  it('calcula JCP líquido com retenção', () => {
    const taxes = computeTaxes(
      [
        {
          id: '1',
          type: 'jcp',
          ticker: 'BBAS3',
          companyName: 'Banco do Brasil',
          announcementDate: '2026-01-10',
          paymentDate: '2026-01-28',
          grossAmount: 90,
        },
      ],
      '2026-01-20',
    )

    expect(taxes.get('1')).toEqual({
      taxRate: 0.175,
      taxAmount: 15.75,
      netAmount: 74.25,
    })
  })

  it('mantém dividendo isento abaixo de R$ 50 mil no mês', () => {
    const taxes = computeTaxes(
      [
        {
          id: '1',
          type: 'dividendo',
          ticker: 'ITUB4',
          companyName: 'Itaú',
          announcementDate: '2026-01-02',
          paymentDate: '2026-01-25',
          grossAmount: 100,
        },
      ],
      '2026-01-20',
    )

    expect(taxes.get('1')?.taxRate).toBe(0)
    expect(taxes.get('1')?.netAmount).toBe(100)
  })

  it('aplica 10% quando a mesma empresa ultrapassa R$ 50 mil em dividendos no mês', () => {
    const taxes = computeTaxes(
      [
        {
          id: '1',
          type: 'dividendo',
          ticker: 'ITUB3',
          companyName: 'Itaú',
          announcementDate: '2026-03-01',
          paymentDate: '2026-03-10',
          grossAmount: 30000,
        },
        {
          id: '2',
          type: 'dividendo',
          ticker: 'ITUB4',
          companyName: 'Itaú',
          announcementDate: '2026-03-01',
          paymentDate: '2026-03-20',
          grossAmount: 25000,
        },
      ],
      '2026-03-05',
    )

    expect(taxes.get('1')?.taxRate).toBe(0.1)
    expect(taxes.get('2')?.taxRate).toBe(0.1)
    expect(taxes.get('1')?.netAmount).toBe(27000)
  })

  it('não aplica retenção automática em rendimento de FII', () => {
    const taxes = computeTaxes(
      [
        {
          id: '1',
          type: 'rendimento',
          ticker: 'HGLG11',
          companyName: 'CSHG Logística',
          announcementDate: null,
          paymentDate: '2026-12-14',
          grossAmount: 117,
        },
      ],
      '2026-12-20',
    )

    expect(taxes.get('1')).toEqual({
      taxRate: 0,
      taxAmount: 0,
      netAmount: 117,
    })
  })
})
