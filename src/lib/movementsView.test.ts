import { describe, expect, it } from 'vitest'
import type { AppState } from '../types'
import { DEFAULT_SETTINGS } from './storage'
import { movementRows } from './movementsView'
import { rebuildReceipts } from './receipts'

const state: AppState = {
  version: 1,
  stocks: [
    {
      id: 'stk_hglg',
      name: 'CSHG Logística',
      ticker: 'HGLG11',
      quantity: 12,
      archived: false,
      createdAt: '2026-01-10T00:00:00.000Z',
      kind: 'fii',
    },
  ],
  movements: [
    {
      id: 'm1',
      stockId: 'stk_hglg',
      ticker: 'HGLG11',
      date: '2026-01-10',
      kind: 'inicial',
      quantityDelta: 10,
      previousQuantity: 0,
      newQuantity: 10,
      note: '',
      createdAt: '2026-01-10T10:00:00.000Z',
    },
    {
      id: 'm2',
      stockId: 'stk_hglg',
      ticker: 'HGLG11',
      date: '2026-02-01',
      kind: 'entrada',
      quantityDelta: 5,
      previousQuantity: 10,
      newQuantity: 15,
      note: '',
      createdAt: '2026-02-01T10:00:00.000Z',
    },
    {
      id: 'm3',
      stockId: 'stk_hglg',
      ticker: 'HGLG11',
      date: '2026-03-01',
      kind: 'saida',
      quantityDelta: -3,
      previousQuantity: 15,
      newQuantity: 12,
      note: '',
      createdAt: '2026-03-01T10:00:00.000Z',
    },
  ],
  proventos: [
    {
      id: 'prv1',
      stockId: 'stk_hglg',
      companyName: 'CSHG Logística',
      ticker: 'HGLG11',
      type: 'rendimento',
      valuePerShare: 1.1,
      announcementDate: null,
      comDate: '2026-01-20',
      exDate: null,
      paymentDate: '2026-02-14',
      source: 'manual',
      sourceKey: 'manual',
      importedAt: '2026-01-20T00:00:00.000Z',
      notes: '',
    },
  ],
  receipts: [],
  settings: { ...DEFAULT_SETTINGS },
}

describe('histórico de movimentações', () => {
  it('mostra quantidade adicionada, removida e saldo', () => {
    const rows = movementRows(state)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ ticker: 'HGLG11', added: 0, removed: 3, balance: 12 })
    expect(rows[1]).toMatchObject({ added: 5, removed: 0, balance: 15 })
    expect(rows[2]).toMatchObject({ added: 10, removed: 0, balance: 10 })
  })

  it('não altera o direito já calculado depois de compras e vendas futuras', () => {
    const receipts = rebuildReceipts(state, '2026-02-20')
    expect(receipts[0]?.eligibleQuantity).toBe(10)
    expect(receipts[0]?.grossAmount).toBe(11)
  })
})
