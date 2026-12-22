import type { AppState, Receipt } from '../types'
import { monthKey, monthOf, todayISO, yearOf } from './dates'
import { receivedAmount } from './receipts'

export interface DashboardMetrics {
  stockCount: number
  shareCount: number
  expectedThisMonth: number
  expectedTotal: number
  receivedThisMonth: number
  receivedThisYear: number
  pendingThisMonth: number
  pendingTotal: number
  nextPayment: Receipt | null
}

export function activeStocks(state: AppState) {
  return state.stocks.filter((stock) => !stock.archived)
}

export function hasEntitlement(receipt: { eligibleQuantity: number; status: string }) {
  return receipt.eligibleQuantity > 0 || receipt.status === 'pago'
}

export function dashboardMetrics(state: AppState, today = todayISO()): DashboardMetrics {
  const stocks = activeStocks(state)
  const currentMonth = monthKey(today)
  const currentYear = yearOf(today)

  const expectedThisMonth = state.receipts
    .filter(
      (receipt) =>
        receipt.status !== 'pago' &&
        receipt.paymentDate &&
        monthKey(receipt.paymentDate) === currentMonth &&
        hasEntitlement(receipt),
    )
    .reduce((sum, receipt) => sum + receipt.netAmount, 0)

  const expectedTotal = state.receipts
    .filter((receipt) => receipt.status !== 'pago' && hasEntitlement(receipt))
    .reduce((sum, receipt) => sum + receipt.netAmount, 0)

  const receivedThisMonth = state.receipts
    .filter((receipt) => {
      if (receipt.status !== 'pago') return false
      const date = receipt.paidAt ?? receipt.paymentDate
      return Boolean(date && monthKey(date) === currentMonth)
    })
    .reduce((sum, receipt) => sum + receivedAmount(receipt), 0)

  const receivedThisYear = state.receipts
    .filter((receipt) => {
      if (receipt.status !== 'pago') return false
      const date = receipt.paidAt ?? receipt.paymentDate
      return Boolean(date && yearOf(date) === currentYear)
    })
    .reduce((sum, receipt) => sum + receivedAmount(receipt), 0)

  const pendingThisMonth = state.receipts
    .filter(
      (receipt) =>
        receipt.status === 'pendente' &&
        receipt.paymentDate &&
        monthKey(receipt.paymentDate) === currentMonth &&
        hasEntitlement(receipt),
    )
    .reduce((sum, receipt) => sum + receipt.netAmount, 0)

  const pendingTotal = state.receipts
    .filter((receipt) => receipt.status === 'pendente' && hasEntitlement(receipt))
    .reduce((sum, receipt) => sum + receipt.netAmount, 0)

  const nextPayment =
    state.receipts
      .filter(
        (receipt) =>
          receipt.status !== 'pago' &&
          receipt.paymentDate &&
          receipt.paymentDate >= today &&
          hasEntitlement(receipt),
      )
      .sort((a, b) => (a.paymentDate ?? '').localeCompare(b.paymentDate ?? ''))[0] ?? null

  return {
    stockCount: stocks.length,
    shareCount: stocks.reduce((sum, stock) => sum + stock.quantity, 0),
    expectedThisMonth,
    expectedTotal,
    receivedThisMonth,
    receivedThisYear,
    pendingThisMonth,
    pendingTotal,
    nextPayment,
  }
}

export function monthlyReceivedSeries(state: AppState, year: number) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const total = state.receipts
      .filter((receipt) => {
        if (receipt.status !== 'pago') return false
        const date = receipt.paidAt ?? receipt.paymentDate
        return Boolean(date && yearOf(date) === year && monthOf(date) === month)
      })
      .reduce((sum, receipt) => sum + receivedAmount(receipt), 0)

    return { month, total }
  })
}

export function cumulativeReceivedSeries(state: AppState, year: number) {
  let running = 0
  return monthlyReceivedSeries(state, year).map((item) => {
    running += item.total
    return { ...item, cumulative: running }
  })
}

export function receiptsForMonth(state: AppState, year: number, month: number) {
  const key = `${year}-${String(month).padStart(2, '0')}`
  return state.receipts.filter(
    (receipt) => receipt.paymentDate && monthKey(receipt.paymentDate) === key && hasEntitlement(receipt),
  )
}
