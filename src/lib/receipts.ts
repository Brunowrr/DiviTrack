import type {
  AppState,
  ISODate,
  Provento,
  Receipt,
  ReceiptStatus,
  Stock,
} from '../types'
import { todayISO } from './dates'
import { createId } from './ids'
import { roundMoney } from './money'
import { eligibleQuantityForProvento } from './quantity'
import { computeTaxes } from './tax'

export function resolveReceiptStatus(
  comDate: ISODate,
  paymentDate: ISODate | null,
  today: ISODate,
  paid: boolean,
): ReceiptStatus {
  if (paid) return 'pago'
  if (today <= comDate) return 'previsto'
  if (!paymentDate || paymentDate >= today) return 'confirmado'
  return 'pendente'
}

function findStockForProvento(stocks: Stock[], provento: Provento): Stock | undefined {
  if (provento.stockId) {
    const byId = stocks.find((stock) => stock.id === provento.stockId)
    if (byId) return byId
  }
  return stocks.find((stock) => stock.ticker === provento.ticker)
}

export function rebuildReceipts(state: AppState, today: ISODate = todayISO()): Receipt[] {
  const previousByProvento = new Map(state.receipts.map((receipt) => [receipt.proventoId, receipt]))
  const drafts: Receipt[] = []

  for (const provento of state.proventos) {
    const previous = previousByProvento.get(provento.id)
    const stock = findStockForProvento(state.stocks, provento)
    const paid = previous?.status === 'pago'

    if (paid && previous) {
      drafts.push({
        ...previous,
        companyName: provento.companyName,
        ticker: provento.ticker,
        type: provento.type,
        valuePerShare: previous.valuePerShare,
        announcementDate: provento.announcementDate,
        comDate: previous.comDate,
        exDate: provento.exDate,
        paymentDate: previous.paymentDate,
        status: 'pago',
      })
      continue
    }

    const currentQuantity = stock && !stock.archived ? stock.quantity : 0
    const eligibleQuantity = eligibleQuantityForProvento(
      state.movements,
      stock?.id ?? provento.stockId,
      provento.comDate,
      today,
      currentQuantity,
    )
    const grossAmount = roundMoney(eligibleQuantity * provento.valuePerShare)

    drafts.push({
      id: previous?.id ?? createId('rcp'),
      proventoId: provento.id,
      stockId: stock?.id ?? provento.stockId,
      companyName: provento.companyName,
      ticker: provento.ticker,
      type: provento.type,
      valuePerShare: provento.valuePerShare,
      announcementDate: provento.announcementDate,
      comDate: provento.comDate,
      exDate: provento.exDate,
      paymentDate: provento.paymentDate,
      eligibleQuantity,
      grossAmount,
      taxRate: 0,
      taxAmount: 0,
      netAmount: grossAmount,
      status: resolveReceiptStatus(provento.comDate, provento.paymentDate, today, false),
      paidAt: null,
      paidAmount: null,
    })
  }

  const taxes = computeTaxes(
    drafts.map((receipt) => ({
      id: receipt.id,
      type: receipt.type,
      ticker: receipt.ticker,
      companyName: receipt.companyName,
      announcementDate: receipt.announcementDate,
      paymentDate: receipt.paymentDate,
      grossAmount: receipt.grossAmount,
    })),
    today,
  )

  return drafts
    .map((receipt) => {
      if (receipt.status === 'pago') return receipt
      const tax = taxes.get(receipt.id)
      if (!tax) return receipt
      return {
        ...receipt,
        taxRate: tax.taxRate,
        taxAmount: tax.taxAmount,
        netAmount: tax.netAmount,
      }
    })
    .sort((a, b) => {
      const dateA = a.paymentDate ?? '9999-12-31'
      const dateB = b.paymentDate ?? '9999-12-31'
      const byDate = dateA.localeCompare(dateB)
      if (byDate !== 0) return byDate
      return a.ticker.localeCompare(b.ticker)
    })
}

export function withRebuiltReceipts(state: AppState, today: ISODate = todayISO()): AppState {
  return {
    ...state,
    receipts: rebuildReceipts(state, today),
  }
}

export function markReceiptPaid(
  state: AppState,
  receiptId: string,
  paidAt: ISODate,
  paidAmount?: number,
): AppState {
  const receipts = state.receipts.map((receipt) => {
    if (receipt.id !== receiptId) return receipt
    const amount = paidAmount ?? receipt.netAmount
    return {
      ...receipt,
      status: 'pago' as const,
      paidAt,
      paidAmount: roundMoney(amount),
      netAmount: roundMoney(amount),
    }
  })
  return withRebuiltReceipts({ ...state, receipts })
}

export function unmarkReceiptPaid(state: AppState, receiptId: string): AppState {
  const receipts = state.receipts.map((receipt) => {
    if (receipt.id !== receiptId) return receipt
    return {
      ...receipt,
      status: 'confirmado' as const,
      paidAt: null,
      paidAmount: null,
    }
  })
  return withRebuiltReceipts({ ...state, receipts })
}

export function receivedAmount(receipt: Receipt): number {
  if (receipt.status !== 'pago') return 0
  return receipt.paidAmount ?? receipt.netAmount
}
