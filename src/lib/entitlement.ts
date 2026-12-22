import type { Movement, Receipt, Stock } from '../types'
import { formatDateBR } from './dates'
import { movementsForStock } from './quantity'

export function hasNoEntitlement(receipt: Pick<Receipt, 'eligibleQuantity' | 'status'>): boolean {
  return receipt.status !== 'pago' && receipt.eligibleQuantity <= 0
}

export function positionStartDate(movements: Movement[], stockId: string | null): string | null {
  if (!stockId) return null
  return movementsForStock(movements, stockId)[0]?.date ?? null
}

export function noEntitlementReason(
  receipt: Receipt,
  stock: Stock | undefined,
  movements: Movement[],
): string {
  if (!hasNoEntitlement(receipt)) return ''
  if (!stock || stock.archived) {
    return 'Sem direito nesta data com. O ativo não está na carteira.'
  }

  const start = positionStartDate(movements, stock.id)
  if (start && start > receipt.comDate) {
    return `Sem direito nesta data com. A posição começou em ${formatDateBR(start)}, depois de ${formatDateBR(receipt.comDate)}.`
  }

  return 'Sem direito nesta data com.'
}

export function stockExpectedLabel(expected: number, announcedCount: number, entitledCount: number): string {
  if (expected > 0) return ''
  if (announcedCount > 0 && entitledCount === 0) return 'Sem direito nesta data com'
  if (announcedCount === 0) return 'Sem anúncios ainda'
  return ''
}
