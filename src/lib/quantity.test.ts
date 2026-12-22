import { describe, expect, it } from 'vitest'
import type { Movement, Stock } from '../types'
import { eligibleQuantityForProvento, quantityOnDate, replayStockMovements, updateInitialPositionDate } from './quantity'

function movement(partial: Partial<Movement> & Pick<Movement, 'date' | 'quantityDelta' | 'newQuantity' | 'previousQuantity'>): Movement {
  return {
    id: partial.id ?? `${partial.date}-${partial.quantityDelta}`,
    stockId: 'stk_itub4',
    ticker: 'ITUB4',
    kind: partial.quantityDelta >= 0 ? 'entrada' : 'saida',
    note: '',
    createdAt: partial.createdAt ?? `${partial.date}T12:00:00.000Z`,
    ...partial,
  }
}

describe('quantidade na data com', () => {
  const movements: Movement[] = [
    movement({
      id: '1',
      date: '2026-01-10',
      kind: 'inicial',
      quantityDelta: 1000,
      previousQuantity: 0,
      newQuantity: 1000,
    }),
    movement({
      id: '2',
      date: '2026-01-16',
      quantityDelta: 1,
      previousQuantity: 1000,
      newQuantity: 1001,
    }),
  ]

  it('usa a quantidade existente na data com', () => {
    expect(quantityOnDate(movements, 'stk_itub4', '2026-01-15')).toBe(1000)
  })

  it('não considera ação comprada depois da data com', () => {
    expect(quantityOnDate(movements, 'stk_itub4', '2026-01-15')).toBe(1000)
    expect(quantityOnDate(movements, 'stk_itub4', '2026-01-16')).toBe(1001)
  })

  it('considera compra feita no próprio dia da data com', () => {
    const sameDay = [
      ...movements.slice(0, 1),
      movement({
        id: '3',
        date: '2026-01-15',
        quantityDelta: 1,
        previousQuantity: 1000,
        newQuantity: 1001,
        createdAt: '2026-01-15T18:00:00.000Z',
      }),
    ]
    expect(quantityOnDate(sameDay, 'stk_itub4', '2026-01-15')).toBe(1001)
  })

  it('mantém o direito de pagamento anterior quando a quantidade aumenta depois', () => {
    const eligible = eligibleQuantityForProvento(movements, 'stk_itub4', '2026-01-15', '2026-01-20', 1001)
    expect(eligible).toBe(1000)
    expect(eligible * 0.1).toBe(100)
  })

  it('usa a quantidade atual enquanto a data com ainda não passou', () => {
    const eligible = eligibleQuantityForProvento(movements, 'stk_itub4', '2026-01-15', '2026-01-15', 1001)
    expect(eligible).toBe(1001)
  })

  it('não reduz o direito histórico quando há venda depois da data com', () => {
    const afterSale = [
      ...movements,
      movement({
        id: '4',
        date: '2026-01-20',
        quantityDelta: -200,
        previousQuantity: 1001,
        newQuantity: 801,
      }),
    ]
    expect(eligibleQuantityForProvento(afterSale, 'stk_itub4', '2026-01-15', '2026-01-21', 801)).toBe(1000)
  })
})

describe('replay de movimentações', () => {
  it('recalcula quantidade anterior e nova em ordem cronológica', () => {
    const stock: Stock = {
      id: 'stk_itub4',
      name: 'Itaú',
      ticker: 'ITUB4',
      quantity: 0,
      archived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    }

    const replayed = replayStockMovements(stock, [
      movement({
        id: 'b',
        date: '2026-01-16',
        quantityDelta: 1,
        previousQuantity: 0,
        newQuantity: 0,
        createdAt: '2026-01-16T10:00:00.000Z',
      }),
      movement({
        id: 'a',
        date: '2026-01-10',
        kind: 'inicial',
        quantityDelta: 1000,
        previousQuantity: 0,
        newQuantity: 0,
        createdAt: '2026-01-10T10:00:00.000Z',
      }),
    ])

    expect(replayed.stock.quantity).toBe(1001)
    const ordered = replayed.movements.sort((a, b) => a.date.localeCompare(b.date))
    expect(ordered[0].previousQuantity).toBe(0)
    expect(ordered[0].newQuantity).toBe(1000)
    expect(ordered[1].previousQuantity).toBe(1000)
    expect(ordered[1].newQuantity).toBe(1001)
  })

  it('corrige a data da posição inicial sem mudar a quantidade', () => {
    const stock: Stock = {
      id: 'stk_itub4',
      name: 'Itaú',
      ticker: 'ITUB4',
      quantity: 1001,
      archived: false,
      createdAt: '2026-01-10T00:00:00.000Z',
    }
    const initialMovements: Movement[] = [
      movement({
        id: '1',
        date: '2026-01-10',
        kind: 'inicial',
        quantityDelta: 1000,
        previousQuantity: 0,
        newQuantity: 1000,
      }),
      movement({
        id: '2',
        date: '2026-01-16',
        quantityDelta: 1,
        previousQuantity: 1000,
        newQuantity: 1001,
      }),
    ]
    const updated = updateInitialPositionDate(stock, initialMovements, '2026-01-05')
    expect(updated.stock.quantity).toBe(1001)
    expect(updated.movements.find((item) => item.kind === 'inicial')?.date).toBe('2026-01-05')
  })

  it('impede quantidade negativa', () => {
    const stock: Stock = {
      id: 'stk_itub4',
      name: 'Itaú',
      ticker: 'ITUB4',
      quantity: 10,
      archived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    }

    expect(() =>
      replayStockMovements(stock, [
        movement({
          date: '2026-01-10',
          quantityDelta: 10,
          previousQuantity: 0,
          newQuantity: 10,
        }),
        movement({
          date: '2026-01-11',
          quantityDelta: -11,
          previousQuantity: 10,
          newQuantity: -1,
        }),
      ]),
    ).toThrow(/negativa/)
  })
})
