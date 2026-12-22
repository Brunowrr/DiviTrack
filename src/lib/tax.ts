import type { ISODate, ProventoType } from '../types'
import { monthKey } from './dates'
import { tickerRoot } from './ids'
import { roundMoney } from './money'

export const JCP_RATE_BEFORE_2026 = 0.15
export const JCP_RATE_FROM_2026 = 0.175
export const DIVIDEND_RATE_FROM_2026 = 0.1
export const DIVIDEND_MONTHLY_THRESHOLD = 50_000

export interface TaxableReceipt {
  id: string
  type: ProventoType
  ticker: string
  companyName: string
  announcementDate: ISODate | null
  paymentDate: ISODate | null
  grossAmount: number
}

export interface TaxResult {
  taxRate: number
  taxAmount: number
  netAmount: number
}

export function companyTaxKey(ticker: string, companyName: string): string {
  const root = tickerRoot(ticker)
  if (root) return `ticker:${root}`
  return `name:${companyName.trim().toLowerCase()}`
}

export function jcpRateOn(paymentDate: ISODate | null, today: ISODate): number {
  const reference = paymentDate ?? today
  return reference >= '2026-01-01' ? JCP_RATE_FROM_2026 : JCP_RATE_BEFORE_2026
}

export function isDividendExemptByTransition(
  announcementDate: ISODate | null,
  paymentDate: ISODate | null,
): boolean {
  if (!announcementDate || !paymentDate) return false
  return announcementDate <= '2025-12-31' && paymentDate <= '2028-12-31'
}

export function dividendTaxApplies(
  announcementDate: ISODate | null,
  paymentDate: ISODate | null,
  today: ISODate,
): boolean {
  const reference = paymentDate ?? today
  if (reference < '2026-01-01') return false
  if (isDividendExemptByTransition(announcementDate, paymentDate)) return false
  return true
}

export function computeTaxes(
  receipts: TaxableReceipt[],
  today: ISODate,
): Map<string, TaxResult> {
  const monthlyDividendGross = new Map<string, number>()

  for (const receipt of receipts) {
    if (receipt.type !== 'dividendo') continue
    if (!dividendTaxApplies(receipt.announcementDate, receipt.paymentDate, today)) continue
    const month = monthKey(receipt.paymentDate ?? today)
    const key = `${companyTaxKey(receipt.ticker, receipt.companyName)}|${month}`
    monthlyDividendGross.set(key, (monthlyDividendGross.get(key) ?? 0) + receipt.grossAmount)
  }

  const results = new Map<string, TaxResult>()

  for (const receipt of receipts) {
    let taxRate = 0

    if (receipt.type === 'jcp') {
      taxRate = jcpRateOn(receipt.paymentDate, today)
    } else if (receipt.type === 'dividendo' && dividendTaxApplies(receipt.announcementDate, receipt.paymentDate, today)) {
      const month = monthKey(receipt.paymentDate ?? today)
      const key = `${companyTaxKey(receipt.ticker, receipt.companyName)}|${month}`
      const monthlyTotal = monthlyDividendGross.get(key) ?? 0
      taxRate = monthlyTotal > DIVIDEND_MONTHLY_THRESHOLD ? DIVIDEND_RATE_FROM_2026 : 0
    }

    const taxAmount = roundMoney(receipt.grossAmount * taxRate)
    results.set(receipt.id, {
      taxRate,
      taxAmount,
      netAmount: roundMoney(receipt.grossAmount - taxAmount),
    })
  }

  return results
}
