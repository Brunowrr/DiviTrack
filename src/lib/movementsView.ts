import type { AppState, Movement } from '../types'
import { assetKindOf } from './assets'

export interface MovementRow {
  id: string
  ticker: string
  name: string
  kindLabel: string
  date: string
  added: number
  removed: number
  balance: number
  note: string
}

export function movementRows(state: AppState): MovementRow[] {
  const stocks = new Map(state.stocks.map((stock) => [stock.id, stock]))
  return [...state.movements]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((movement: Movement) => {
      const stock = stocks.get(movement.stockId)
      return {
        id: movement.id,
        ticker: movement.ticker,
        name: stock?.name ?? movement.ticker,
        kindLabel: stock ? (assetKindOf(stock) === 'fii' ? 'FII' : 'Ação') : 'Ativo',
        date: movement.date,
        added: movement.quantityDelta > 0 ? movement.quantityDelta : 0,
        removed: movement.quantityDelta < 0 ? Math.abs(movement.quantityDelta) : 0,
        balance: movement.newQuantity,
        note: movement.note,
      }
    })
}
