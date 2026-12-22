import type { ISODate, Movement, Stock } from '../types'

export function sortMovements(movements: Movement[]): Movement[] {
  return [...movements].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date)
    if (byDate !== 0) return byDate
    return a.createdAt.localeCompare(b.createdAt)
  })
}

export function movementsForStock(movements: Movement[], stockId: string): Movement[] {
  return sortMovements(movements.filter((movement) => movement.stockId === stockId))
}

export function quantityOnDate(
  movements: Movement[],
  stockId: string,
  date: ISODate,
): number {
  const relevant = movementsForStock(movements, stockId).filter((movement) => movement.date <= date)
  if (relevant.length === 0) return 0
  return relevant[relevant.length - 1].newQuantity
}

export function replayStockMovements(
  stock: Stock,
  movements: Movement[],
): { stock: Stock; movements: Movement[] } {
  const others = movements.filter((movement) => movement.stockId !== stock.id)
  const ordered = movementsForStock(movements, stock.id)
  let quantity = 0
  const replayed = ordered.map((movement) => {
    const previousQuantity = quantity
    const newQuantity = previousQuantity + movement.quantityDelta
    if (newQuantity < 0) {
      throw new Error(`A movimentação de ${stock.ticker} em ${movement.date} deixaria a quantidade negativa.`)
    }
    quantity = newQuantity
    return {
      ...movement,
      previousQuantity,
      newQuantity,
      ticker: stock.ticker,
    }
  })

  return {
    stock: { ...stock, quantity },
    movements: [...others, ...replayed],
  }
}

export function updateInitialPositionDate(
  stock: Stock,
  movements: Movement[],
  newDate: ISODate,
): { stock: Stock; movements: Movement[] } {
  const ordered = movementsForStock(movements, stock.id)
  const first = ordered[0]
  if (!first) {
    throw new Error(`Não há posição inicial para ${stock.ticker}.`)
  }
  if (ordered.slice(1).some((movement) => movement.date < newDate)) {
    throw new Error('A data da posição não pode ficar depois de uma movimentação já registrada.')
  }

  const next = movements.map((movement) =>
    movement.id === first.id ? { ...movement, date: newDate, kind: 'inicial' as const } : movement,
  )
  return replayStockMovements(stock, next)
}

export function eligibleQuantityForProvento(
  movements: Movement[],
  stockId: string | null,
  comDate: ISODate,
  today: ISODate,
  currentQuantity: number,
): number {
  if (!stockId) return 0
  if (today <= comDate) return currentQuantity
  return quantityOnDate(movements, stockId, comDate)
}
