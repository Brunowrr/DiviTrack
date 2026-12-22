import type { AppState, ISODate, Receipt } from '../types'
import { addMonths, monthKey, todayISO, yearOf } from './dates'
import { hasEntitlement } from './metrics'
import { receivedAmount } from './receipts'

export type ReceiptPeriod = 'este-mes' | 'proximo-mes' | '3m' | '6m' | '12m' | 'ano'

export interface ReceiptBuckets {
  announced: Receipt[]
  entitled: Receipt[]
  received: Receipt[]
}

export function periodRange(period: ReceiptPeriod, today = todayISO(), year = yearOf(today)): { start: ISODate; end: ISODate } {
  const currentMonth = monthKey(today)
  if (period === 'este-mes') {
    return { start: `${currentMonth}-01`, end: `${currentMonth}-31` }
  }
  if (period === 'proximo-mes') {
    const next = monthKey(addMonths(`${currentMonth}-01`, 1))
    return { start: `${next}-01`, end: `${next}-31` }
  }
  if (period === 'ano') {
    return { start: `${year}-01-01`, end: `${year}-12-31` }
  }
  const months = period === '3m' ? 3 : period === '6m' ? 6 : 12
  return { start: today, end: addMonths(today, months) }
}

export function receiptsForPeriod(
  receipts: Receipt[],
  period: ReceiptPeriod,
  today = todayISO(),
  year = yearOf(today),
): Receipt[] {
  const range = periodRange(period, today, year)
  return receipts.filter((receipt) => {
    if (!receipt.paymentDate) return false
    return receipt.paymentDate >= range.start && receipt.paymentDate <= range.end
  })
}

export function splitReceiptBuckets(receipts: Receipt[]): ReceiptBuckets {
  return {
    announced: receipts.filter((receipt) => receipt.status === 'previsto'),
    entitled: receipts.filter((receipt) => receipt.status === 'confirmado' || receipt.status === 'pendente'),
    received: receipts.filter((receipt) => receipt.status === 'pago'),
  }
}

export function bucketTotal(receipts: Receipt[]): number {
  return receipts.reduce(
    (sum, receipt) => sum + (receipt.status === 'pago' ? receivedAmount(receipt) : receipt.netAmount),
    0,
  )
}

export function calendarEvents(receipts: Receipt[], year: number, month: number): Receipt[] {
  const key = `${year}-${String(month).padStart(2, '0')}`
  return receipts
    .filter((receipt) => receipt.paymentDate && monthKey(receipt.paymentDate) === key)
    .sort((a, b) => (a.paymentDate ?? '').localeCompare(b.paymentDate ?? '') || a.ticker.localeCompare(b.ticker))
}

export function calendarComEvents(receipts: Receipt[], year: number, month: number): Receipt[] {
  const key = `${year}-${String(month).padStart(2, '0')}`
  return receipts
    .filter((receipt) => monthKey(receipt.comDate) === key)
    .sort((a, b) => a.comDate.localeCompare(b.comDate) || a.ticker.localeCompare(b.ticker))
}

export function upcomingPayments(receipts: Receipt[], today = todayISO()): Receipt[] {
  return receipts
    .filter(
      (receipt) =>
        receipt.status !== 'pago' &&
        receipt.paymentDate &&
        receipt.paymentDate >= today &&
        hasEntitlement(receipt),
    )
    .sort((a, b) => (a.paymentDate ?? '').localeCompare(b.paymentDate ?? '') || a.ticker.localeCompare(b.ticker))
}

export function goalProgress(received: number, goal: number | null): {
  goal: number | null
  received: number
  ratio: number
  remaining: number
} {
  if (!goal || goal <= 0) {
    return { goal: null, received, ratio: 0, remaining: 0 }
  }
  return {
    goal,
    received,
    ratio: Math.min(1, received / goal),
    remaining: Math.max(0, goal - received),
  }
}

export function monthlyGoalSeries(state: AppState, year: number, goal: number | null) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const received = state.receipts
      .filter((receipt) => {
        if (receipt.status !== 'pago') return false
        const date = receipt.paidAt ?? receipt.paymentDate
        return Boolean(date && yearOf(date) === year && Number(date.slice(5, 7)) === month)
      })
      .reduce((sum, receipt) => sum + receivedAmount(receipt), 0)
    return { month, received, goal: goal ?? 0 }
  })
}
