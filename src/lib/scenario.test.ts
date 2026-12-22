import { describe, expect, it } from 'vitest'
import type { AppState, Movement, Provento, Stock } from '../types'
import { duplicateKey } from './importApi'
import { dashboardMetrics } from './metrics'
import { calendarComEvents, calendarEvents, upcomingPayments } from './income'
import { markReceiptPaid, rebuildReceipts } from './receipts'
import { DEFAULT_SETTINGS, exportBackup, parseBackup } from './storage'

function stock(partial: Pick<Stock, 'id' | 'name' | 'ticker' | 'quantity'> & Partial<Stock>): Stock {
  return {
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function movement(
  partial: Pick<Movement, 'id' | 'stockId' | 'ticker' | 'date' | 'kind' | 'quantityDelta' | 'previousQuantity' | 'newQuantity'>,
): Movement {
  return {
    note: '',
    createdAt: `${partial.date}T10:00:00.000Z`,
    ...partial,
  }
}

function provento(partial: Pick<Provento, 'id' | 'stockId' | 'companyName' | 'ticker' | 'type' | 'valuePerShare' | 'comDate'> & Partial<Provento>): Provento {
  return {
    announcementDate: '2026-01-05',
    exDate: null,
    paymentDate: '2026-01-25',
    source: 'brapi',
    sourceKey: partial.id,
    importedAt: '2026-01-05T12:00:00.000Z',
    notes: '',
    ...partial,
  }
}

function baseState(): AppState {
  const itub4 = stock({ id: 'stk_itub4', name: 'Itaú', ticker: 'ITUB4', quantity: 1000 })
  const petr4 = stock({ id: 'stk_petr4', name: 'Petrobras', ticker: 'PETR4', quantity: 200 })
  const hglg11 = stock({ id: 'stk_hglg11', name: 'CSHG Logística', ticker: 'HGLG11', quantity: 10, kind: 'fii' })

  return {
    version: 1,
    stocks: [itub4, petr4, hglg11],
    movements: [
      movement({
        id: 'm_itub_ini',
        stockId: itub4.id,
        ticker: itub4.ticker,
        date: '2026-01-10',
        kind: 'inicial',
        quantityDelta: 1000,
        previousQuantity: 0,
        newQuantity: 1000,
      }),
      movement({
        id: 'm_petr_ini',
        stockId: petr4.id,
        ticker: petr4.ticker,
        date: '2026-01-10',
        kind: 'inicial',
        quantityDelta: 100,
        previousQuantity: 0,
        newQuantity: 100,
      }),
      movement({
        id: 'm_petr_buy_after',
        stockId: petr4.id,
        ticker: petr4.ticker,
        date: '2026-01-16',
        kind: 'entrada',
        quantityDelta: 100,
        previousQuantity: 100,
        newQuantity: 200,
      }),
      movement({
        id: 'm_hglg_ini',
        stockId: hglg11.id,
        ticker: hglg11.ticker,
        date: '2026-01-08',
        kind: 'inicial',
        quantityDelta: 10,
        previousQuantity: 0,
        newQuantity: 10,
      }),
    ],
    proventos: [
      provento({
        id: 'prv_div',
        stockId: itub4.id,
        companyName: itub4.name,
        ticker: itub4.ticker,
        type: 'dividendo',
        valuePerShare: 0.1,
        comDate: '2026-01-15',
        paymentDate: '2026-01-25',
        source: 'brapi',
      }),
      provento({
        id: 'prv_jcp',
        stockId: petr4.id,
        companyName: petr4.name,
        ticker: petr4.ticker,
        type: 'jcp',
        valuePerShare: 0.9,
        comDate: '2026-01-15',
        paymentDate: '2026-01-28',
        source: 'dadosb3',
      }),
      provento({
        id: 'prv_fii',
        stockId: hglg11.id,
        companyName: hglg11.name,
        ticker: hglg11.ticker,
        type: 'rendimento',
        valuePerShare: 1.17,
        comDate: '2026-01-12',
        paymentDate: '2026-01-20',
        source: 'brapi',
      }),
      provento({
        id: 'prv_missing_pay',
        stockId: itub4.id,
        companyName: itub4.name,
        ticker: itub4.ticker,
        type: 'dividendo',
        valuePerShare: 0.05,
        comDate: '2026-02-10',
        paymentDate: null,
        source: 'manual',
      }),
    ],
    receipts: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}

describe('simulação completa de carteira', () => {
  it('compra antes da data com entra no direito; compra depois não entra', () => {
    const receipts = rebuildReceipts(baseState(), '2026-01-20')
    const dividend = receipts.find((item) => item.proventoId === 'prv_div')
    const jcp = receipts.find((item) => item.proventoId === 'prv_jcp')

    expect(dividend?.eligibleQuantity).toBe(1000)
    expect(dividend?.grossAmount).toBe(100)
    expect(jcp?.eligibleQuantity).toBe(100)
    expect(jcp?.grossAmount).toBe(90)
  })

  it('venda depois da data com preserva o direito histórico', () => {
    const sold: AppState = {
      ...baseState(),
      stocks: baseState().stocks.map((item) => (item.ticker === 'ITUB4' ? { ...item, quantity: 800 } : item)),
      movements: [
        ...baseState().movements,
        movement({
          id: 'm_itub_sell',
          stockId: 'stk_itub4',
          ticker: 'ITUB4',
          date: '2026-01-18',
          kind: 'saida',
          quantityDelta: -200,
          previousQuantity: 1000,
          newQuantity: 800,
        }),
      ],
    }

    const dividend = rebuildReceipts(sold, '2026-01-20').find((item) => item.proventoId === 'prv_div')
    expect(dividend?.eligibleQuantity).toBe(1000)
    expect(dividend?.grossAmount).toBe(100)
  })

  it('aplica dividendo isento, JCP com 17,5% e rendimento de FII sem retenção', () => {
    const receipts = rebuildReceipts(baseState(), '2026-01-20')
    const dividend = receipts.find((item) => item.proventoId === 'prv_div')
    const jcp = receipts.find((item) => item.proventoId === 'prv_jcp')
    const fii = receipts.find((item) => item.proventoId === 'prv_fii')

    expect(dividend?.taxRate).toBe(0)
    expect(dividend?.netAmount).toBe(100)
    expect(jcp?.taxRate).toBe(0.175)
    expect(jcp?.taxAmount).toBe(15.75)
    expect(jcp?.netAmount).toBe(74.25)
    expect(fii?.taxRate).toBe(0)
    expect(fii?.grossAmount).toBe(11.7)
    expect(fii?.netAmount).toBe(11.7)
  })

  it('não inventa data de pagamento ausente e não marca pagamento sozinho', () => {
    const receipts = rebuildReceipts(baseState(), '2026-01-26')
    const missing = receipts.find((item) => item.proventoId === 'prv_missing_pay')
    const dividend = receipts.find((item) => item.proventoId === 'prv_div')

    expect(missing?.paymentDate).toBeNull()
    expect(dividend?.status).toBe('pendente')
    expect(receipts.every((item) => item.status !== 'pago')).toBe(true)
  })

  it('confirma o pagamento só depois da ação do usuário e congela o valor', () => {
    const pending = { ...baseState(), receipts: rebuildReceipts(baseState(), '2026-01-26') }
    const dividend = pending.receipts.find((item) => item.proventoId === 'prv_div')
    expect(dividend).toBeTruthy()

    const paid = markReceiptPaid(pending, dividend!.id, '2026-01-26')
    const confirmed = paid.receipts.find((item) => item.proventoId === 'prv_div')
    expect(confirmed?.status).toBe('pago')
    expect(confirmed?.paidAmount).toBe(100)

    const afterBuy: AppState = {
      ...paid,
      stocks: paid.stocks.map((item) => (item.ticker === 'ITUB4' ? { ...item, quantity: 1500 } : item)),
      movements: [
        ...paid.movements,
        movement({
          id: 'm_itub_later',
          stockId: 'stk_itub4',
          ticker: 'ITUB4',
          date: '2026-02-01',
          kind: 'entrada',
          quantityDelta: 500,
          previousQuantity: 1000,
          newQuantity: 1500,
        }),
      ],
    }

    const frozen = rebuildReceipts(afterBuy, '2026-02-02').find((item) => item.proventoId === 'prv_div')
    expect(frozen?.status).toBe('pago')
    expect(frozen?.eligibleQuantity).toBe(1000)
    expect(frozen?.paidAmount).toBe(100)
  })

  it('ignora provento duplicado pela chave ticker+tipo+data com+pagamento+valor', () => {
    const existing = baseState().proventos[0]
    const incoming = {
      ticker: existing.ticker,
      type: existing.type,
      comDate: existing.comDate,
      paymentDate: existing.paymentDate,
      valuePerShare: existing.valuePerShare,
    }
    expect(duplicateKey(existing)).toBe(duplicateKey(incoming))
  })

  it('preserva histórico e recebimentos quando o ativo é removido da carteira', () => {
    const paidBase = { ...baseState(), receipts: rebuildReceipts(baseState(), '2026-01-26') }
    const dividend = paidBase.receipts.find((item) => item.proventoId === 'prv_div')
    const paid = markReceiptPaid(paidBase, dividend!.id, '2026-01-26')

    const archived: AppState = {
      ...paid,
      stocks: paid.stocks.map((item) => (item.ticker === 'HGLG11' ? { ...item, quantity: 0, archived: true } : item)),
      movements: [
        ...paid.movements,
        movement({
          id: 'm_hglg_exit',
          stockId: 'stk_hglg11',
          ticker: 'HGLG11',
          date: '2026-02-01',
          kind: 'saida',
          quantityDelta: -10,
          previousQuantity: 10,
          newQuantity: 0,
        }),
      ],
    }

    const receipts = rebuildReceipts(archived, '2026-02-02')
    expect(receipts.find((item) => item.proventoId === 'prv_div')?.status).toBe('pago')
    expect(receipts.find((item) => item.proventoId === 'prv_fii')?.eligibleQuantity).toBe(10)
    expect(archived.proventos.some((item) => item.ticker === 'HGLG11')).toBe(true)
    expect(archived.movements.some((item) => item.ticker === 'HGLG11')).toBe(true)
  })

  it('exporta e restaura o backup sem perder carteira, proventos e recebimentos', () => {
    const memory = new Map<string, string>()
    const original = globalThis.localStorage
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => {
          memory.set(key, value)
        },
        removeItem: (key: string) => {
          memory.delete(key)
        },
      },
    })

    try {
      const state = { ...baseState(), receipts: rebuildReceipts(baseState(), '2026-01-20') }
      const restored = parseBackup(exportBackup(state))
      expect(restored.stocks).toHaveLength(3)
      expect(restored.proventos).toHaveLength(4)
      expect(restored.receipts).toHaveLength(4)
      expect(restored.movements).toHaveLength(4)
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: original,
      })
    }
  })

  it('monta o painel, o calendário e os próximos pagamentos com os mesmos recebimentos', () => {
    const state = { ...baseState(), receipts: rebuildReceipts(baseState(), '2026-01-20') }
    const metrics = dashboardMetrics(state, '2026-01-20')
    expect(metrics.expectedThisMonth).toBeGreaterThan(0)
    expect(metrics.receivedThisMonth).toBe(0)
    expect(calendarEvents(state.receipts, 2026, 1).map((item) => item.ticker)).toEqual(['HGLG11', 'ITUB4', 'PETR4'])
    expect(calendarComEvents(state.receipts, 2026, 1).map((item) => item.ticker)).toEqual(['HGLG11', 'ITUB4', 'PETR4'])
    expect(upcomingPayments(state.receipts, '2026-01-20').map((item) => item.ticker)).toEqual(['HGLG11', 'ITUB4', 'PETR4'])
  })
})
