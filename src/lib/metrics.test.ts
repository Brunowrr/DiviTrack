import { describe, expect, it } from 'vitest'
import type { AppState, Receipt } from '../types'
import { DEFAULT_SETTINGS } from './storage'
import { dashboardMetrics } from './metrics'

function receipt(partial: Partial<Receipt> & Pick<Receipt, 'id' | 'paymentDate' | 'eligibleQuantity' | 'netAmount' | 'status'>): Receipt {
  return {
    proventoId: partial.id,
    stockId: 'stk',
    companyName: 'Itaú',
    ticker: 'ITUB4',
    type: 'jcp',
    valuePerShare: 0.018182,
    announcementDate: '2026-11-01',
    comDate: '2026-11-30',
    exDate: '2026-12-01',
    grossAmount: partial.netAmount,
    taxRate: 0,
    taxAmount: 0,
    paidAt: partial.status === 'pago' ? partial.paymentDate : null,
    paidAmount: partial.status === 'pago' ? partial.netAmount : null,
    ...partial,
  }
}

describe('métricas do painel', () => {
  it('ignora pagamento sem quantidade elegível no previsto do mês', () => {
    const state: AppState = {
      version: 1,
      stocks: [],
      movements: [],
      proventos: [],
      receipts: [
        receipt({
          id: 'zero',
          paymentDate: '2026-12-21',
          eligibleQuantity: 0,
          netAmount: 0,
          status: 'confirmado',
        }),
        receipt({
          id: 'ok',
          paymentDate: '2026-12-23',
          eligibleQuantity: 1000,
          netAmount: 15,
          status: 'confirmado',
        }),
      ],
      settings: { ...DEFAULT_SETTINGS },
    }

    const metrics = dashboardMetrics(state, '2026-12-20')
    expect(metrics.expectedThisMonth).toBe(15)
    expect(metrics.expectedTotal).toBe(15)
    expect(metrics.nextPayment?.id).toBe('ok')
    expect(metrics.pendingThisMonth).toBe(0)
  })

  it('separa previsto, recebido e pendente do mês', () => {
    const state: AppState = {
      version: 1,
      stocks: [],
      movements: [],
      proventos: [],
      receipts: [
        receipt({
          id: 'previsto',
          paymentDate: '2026-12-23',
          eligibleQuantity: 1000,
          netAmount: 15,
          status: 'confirmado',
        }),
        receipt({
          id: 'pendente',
          paymentDate: '2026-12-10',
          eligibleQuantity: 1000,
          netAmount: 8,
          status: 'pendente',
        }),
        receipt({
          id: 'pago',
          paymentDate: '2026-12-05',
          eligibleQuantity: 1000,
          netAmount: 20,
          status: 'pago',
        }),
      ],
      settings: { ...DEFAULT_SETTINGS },
    }

    const metrics = dashboardMetrics(state, '2026-12-20')
    expect(metrics.expectedThisMonth).toBe(23)
    expect(metrics.expectedTotal).toBe(23)
    expect(metrics.receivedThisMonth).toBe(20)
    expect(metrics.receivedThisYear).toBe(20)
    expect(metrics.pendingThisMonth).toBe(8)
    expect(metrics.pendingTotal).toBe(8)
  })
})
