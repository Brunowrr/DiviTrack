import { describe, expect, it } from 'vitest'
import type { Movement, Receipt, Stock } from '../types'
import { noEntitlementReason, stockExpectedLabel } from './entitlement'

const stock: Stock = {
  id: 'stk_petr4',
  name: 'Petrobras',
  ticker: 'PETR4',
  quantity: 500,
  archived: false,
  createdAt: '2026-12-20T00:00:00.000Z',
}

const movements: Movement[] = [
  {
    id: 'm1',
    stockId: stock.id,
    ticker: 'PETR4',
    date: '2026-12-20',
    kind: 'inicial',
    quantityDelta: 500,
    previousQuantity: 0,
    newQuantity: 500,
    note: '',
    createdAt: '2026-12-20T10:00:00.000Z',
  },
]

const receipt: Receipt = {
  id: 'r1',
  proventoId: 'p1',
  stockId: stock.id,
  companyName: 'Petrobras',
  ticker: 'PETR4',
  type: 'dividendo',
  valuePerShare: 1.21,
  announcementDate: '2026-11-23',
  comDate: '2026-12-07',
  exDate: null,
  paymentDate: '2026-12-23',
  eligibleQuantity: 0,
  grossAmount: 0,
  taxRate: 0,
  taxAmount: 0,
  netAmount: 0,
  status: 'confirmado',
  paidAt: null,
  paidAmount: null,
}

describe('direito na data com', () => {
  it('explica quando a posição começou depois da data com', () => {
    expect(noEntitlementReason(receipt, stock, movements)).toContain('A posição começou em 20/12/2026')
    expect(noEntitlementReason(receipt, stock, movements)).toContain('depois de 07/12/2026')
  })

  it('troca o zero do card por sem direito quando há anúncio sem quantidade elegível', () => {
    expect(stockExpectedLabel(0, 12, 0)).toBe('Sem direito nesta data com')
    expect(stockExpectedLabel(521.43, 23, 3)).toBe('')
  })
})
