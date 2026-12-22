import { describe, expect, it } from 'vitest'
import type { AppState, Movement, Provento, Stock } from '../types'
import { DEFAULT_SETTINGS } from './storage'
import { markReceiptPaid, rebuildReceipts } from './receipts'

const stock: Stock = {
  id: 'stk_itub4',
  name: 'Itaú',
  ticker: 'ITUB4',
  quantity: 1001,
  archived: false,
  createdAt: '2026-01-10T00:00:00.000Z',
}

const movements: Movement[] = [
  {
    id: 'm1',
    stockId: stock.id,
    ticker: 'ITUB4',
    date: '2026-01-10',
    kind: 'inicial',
    quantityDelta: 1000,
    previousQuantity: 0,
    newQuantity: 1000,
    note: '',
    createdAt: '2026-01-10T10:00:00.000Z',
  },
  {
    id: 'm2',
    stockId: stock.id,
    ticker: 'ITUB4',
    date: '2026-01-16',
    kind: 'entrada',
    quantityDelta: 1,
    previousQuantity: 1000,
    newQuantity: 1001,
    note: '',
    createdAt: '2026-01-16T10:00:00.000Z',
  },
]

const provento: Provento = {
  id: 'prv1',
  stockId: stock.id,
  companyName: 'Itaú',
  ticker: 'ITUB4',
  type: 'dividendo',
  valuePerShare: 0.1,
  announcementDate: '2026-01-05',
  comDate: '2026-01-15',
  exDate: '2026-01-16',
  paymentDate: '2026-01-25',
  source: 'manual',
  sourceKey: 'manual',
  importedAt: '2026-01-05T00:00:00.000Z',
  notes: '',
}

function baseState(): AppState {
  return {
    version: 1,
    stocks: [stock],
    movements,
    proventos: [provento],
    receipts: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}

describe('recebimentos e data com', () => {
  it('calcula R$ 100,00 com 1.000 ações e ignora a compra posterior', () => {
    const receipts = rebuildReceipts(baseState(), '2026-01-20')
    expect(receipts).toHaveLength(1)
    expect(receipts[0].eligibleQuantity).toBe(1000)
    expect(receipts[0].grossAmount).toBe(100)
    expect(receipts[0].status).toBe('confirmado')
  })

  it('não trata anúncio como dinheiro recebido antes da confirmação', () => {
    const receipts = rebuildReceipts(baseState(), '2026-01-26')
    expect(receipts[0].status).toBe('pendente')
  })

  it('congela o pagamento confirmado mesmo se a quantidade mudar depois', () => {
    const pendingState = { ...baseState(), receipts: rebuildReceipts(baseState(), '2026-01-26') }
    const confirmed = markReceiptPaid(pendingState, pendingState.receipts[0].id, '2026-01-26')

    const afterBuy: AppState = {
      ...confirmed,
      stocks: [{ ...stock, quantity: 1500 }],
      movements: [
        ...movements,
        {
          id: 'm3',
          stockId: stock.id,
          ticker: 'ITUB4',
          date: '2026-02-01',
          kind: 'entrada',
          quantityDelta: 499,
          previousQuantity: 1001,
          newQuantity: 1500,
          note: '',
          createdAt: '2026-02-01T10:00:00.000Z',
        },
      ],
    }

    const receipts = rebuildReceipts(afterBuy, '2026-02-02')
    expect(receipts[0].status).toBe('pago')
    expect(receipts[0].eligibleQuantity).toBe(1000)
    expect(receipts[0].grossAmount).toBe(100)
  })
})
