import { describe, expect, it } from 'vitest'
import type { Receipt } from '../types'
import {
  calendarComEvents,
  calendarEvents,
  goalProgress,
  receiptsForPeriod,
  splitReceiptBuckets,
  upcomingPayments,
} from './income'

function receipt(partial: Partial<Receipt> & Pick<Receipt, 'id' | 'status' | 'paymentDate'>): Receipt {
  return {
    proventoId: partial.id,
    stockId: 'stk',
    companyName: 'Itaú',
    ticker: 'ITUB4',
    type: 'dividendo',
    valuePerShare: 0.1,
    announcementDate: '2026-11-01',
    comDate: '2026-11-30',
    exDate: '2026-12-01',
    eligibleQuantity: 100,
    grossAmount: 10,
    taxRate: 0,
    taxAmount: 0,
    netAmount: 10,
    paidAt: partial.status === 'pago' ? partial.paymentDate : null,
    paidAmount: partial.status === 'pago' ? 10 : null,
    ...partial,
  }
}

describe('central de recebimentos', () => {
  const receipts = [
    receipt({ id: 'a', status: 'previsto', paymentDate: '2026-12-21' }),
    receipt({ id: 'b', status: 'confirmado', paymentDate: '2027-01-10' }),
    receipt({ id: 'c', status: 'pago', paymentDate: '2026-12-05' }),
    receipt({ id: 'd', status: 'pendente', paymentDate: '2026-11-20' }),
    receipt({ id: 'e', status: 'confirmado', paymentDate: '2027-04-10' }),
    receipt({ id: 'f', status: 'confirmado', paymentDate: '2026-12-23', eligibleQuantity: 0, grossAmount: 0, netAmount: 0 }),
  ]

  it('separa anunciados, direitos calculados e recebidos', () => {
    const buckets = splitReceiptBuckets(receipts)
    expect(buckets.announced.map((item) => item.id)).toEqual(['a'])
    expect(buckets.entitled.map((item) => item.id)).toEqual(['b', 'd', 'e', 'f'])
    expect(buckets.received.map((item) => item.id)).toEqual(['c'])
  })

  it('filtra este mês, próximo mês e próximos 3 meses', () => {
    expect(receiptsForPeriod(receipts, 'este-mes', '2026-12-20').map((item) => item.id)).toEqual(['a', 'c', 'f'])
    expect(receiptsForPeriod(receipts, 'proximo-mes', '2026-12-20').map((item) => item.id)).toEqual(['b'])
    expect(receiptsForPeriod(receipts, '3m', '2026-12-20').map((item) => item.id)).toEqual(['a', 'b', 'f'])
  })

  it('monta o histórico anual e o calendário do mês', () => {
    expect(receiptsForPeriod(receipts, 'ano', '2026-12-20', 2026).map((item) => item.id)).toEqual(['a', 'c', 'd', 'f'])
    expect(calendarEvents(receipts, 2026, 12).map((item) => item.id)).toEqual(['c', 'a', 'f'])
    expect(calendarComEvents(receipts, 2026, 11).map((item) => item.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    expect(upcomingPayments(receipts, '2026-12-20').map((item) => item.id)).toEqual(['a', 'b', 'e'])
  })
})

describe('metas de renda passiva', () => {
  it('calcula o progresso só com o valor recebido', () => {
    expect(goalProgress(250, 500)).toEqual({
      goal: 500,
      received: 250,
      ratio: 0.5,
      remaining: 250,
    })
  })

  it('não inventa progresso quando a meta não existe', () => {
    expect(goalProgress(80, null).goal).toBeNull()
    expect(goalProgress(80, null).ratio).toBe(0)
  })
})
