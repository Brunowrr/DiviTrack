import { describe, expect, it } from 'vitest'
import { createEmptyState } from './storage'
import {
  decryptEnvelope,
  encryptState,
  mergePortfolioStates,
  portfolioRichness,
} from './cloudSync'
import type { AppState } from '../types'

function sampleState(ticker: string, quantity: number): AppState {
  const empty = createEmptyState()
  return {
    ...empty,
    stocks: [
      {
        id: 'stk_1',
        name: 'Empresa',
        ticker,
        quantity,
        archived: false,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  }
}

describe('sincronização da carteira', () => {
  it('criptografa e recupera a mesma carteira', async () => {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const state = sampleState('ITUB4', 1002)
    const envelope = await encryptState(state, '2026-12-22T12:00:00.000Z', key)
    const restored = await decryptEnvelope(envelope, key)
    expect(restored.stocks[0]?.ticker).toBe('ITUB4')
    expect(restored.stocks[0]?.quantity).toBe(1002)
    expect(envelope.data).not.toContain('ITUB4')
  })

  it('não troca uma carteira preenchida por um remoto vazio mais antigo', () => {
    const local = sampleState('PETR4', 500)
    const decision = mergePortfolioStates(local, createEmptyState(), '2026-12-22T12:00:00.000Z', '2026-12-22T10:00:00.000Z')
    expect(decision.source).toBe('local')
    expect(decision.state.stocks[0]?.quantity).toBe(500)
    expect(decision.shouldUpload).toBe(true)
  })

  it('aplica um reset remoto mais novo', () => {
    const local = sampleState('PETR4', 500)
    const decision = mergePortfolioStates(local, createEmptyState(), '2026-12-22T10:00:00.000Z', '2026-12-22T12:00:00.000Z')
    expect(decision.source).toBe('remote')
    expect(decision.state.stocks).toHaveLength(0)
  })

  it('usa a carteira remota quando o aparelho ainda está vazio', () => {
    const remote = sampleState('BBAS3', 1000)
    const decision = mergePortfolioStates(createEmptyState(), remote, null, '2026-12-22T12:00:00.000Z')
    expect(decision.source).toBe('remote')
    expect(decision.state.stocks[0]?.ticker).toBe('BBAS3')
  })

  it('na primeira sincronização preserva a carteira local mais completa', () => {
    const local = sampleState('WEGE3', 1)
    const remote = createEmptyState()
    remote.stocks = []
    const richer = sampleState('WEGE3', 1)
    richer.receipts = [
      {
        id: 'rcp_1',
        proventoId: 'prv_1',
        stockId: 'stk_1',
        companyName: 'Empresa',
        ticker: 'WEGE3',
        type: 'jcp',
        valuePerShare: 0.1,
        announcementDate: null,
        comDate: '2026-12-18',
        exDate: null,
        paymentDate: '2027-03-10',
        eligibleQuantity: 0,
        grossAmount: 0,
        taxRate: 0,
        taxAmount: 0,
        netAmount: 0,
        status: 'previsto',
        paidAt: null,
        paidAmount: null,
      },
    ]
    expect(portfolioRichness(richer)).toBeGreaterThan(portfolioRichness(local))
    const decision = mergePortfolioStates(richer, local, null, '2026-12-22T12:00:00.000Z')
    expect(decision.source).toBe('local')
    expect(decision.shouldUpload).toBe(true)
  })
})
