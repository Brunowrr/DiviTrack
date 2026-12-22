import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  canUseBrapiWithoutToken,
  classifyHttpError,
  duplicateKey,
  importPortfolioProventos,
  isListedFundTicker,
  mapType,
} from './importApi'
import { shareClassFromTicker, shareClassMatches } from './ids'
import type { Settings, Stock } from '../types'

const settings: Settings = {
  theme: 'dark',
  lastSyncAt: null,
  lastSyncSource: null,
  lastSyncMessage: null,
  lastSyncError: null,
  lastSyncReports: [],
  lastConnectionCheckAt: null,
  lastConnectionStatus: null,
  importLookbackMonths: 18,
  brapiToken: '',
  dadosB3ApiKey: '',
}

const stock = (ticker: string): Stock => ({
  id: ticker,
  name: ticker,
  ticker,
  quantity: 10,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
})

describe('deduplicação de proventos', () => {
  it('gera a mesma chave para o mesmo evento', () => {
    const a = duplicateKey({
      ticker: 'itub4',
      type: 'jcp',
      comDate: '2026-11-30',
      paymentDate: '2027-01-04',
      valuePerShare: 0.018182,
    })
    const b = duplicateKey({
      ticker: 'ITUB4',
      type: 'jcp',
      comDate: '2026-11-30',
      paymentDate: '2027-01-04',
      valuePerShare: 0.018182,
    })
    expect(a).toBe(b)
  })
})

describe('importação de proventos', () => {
  it('reconhece os tipos vindos da API', () => {
    expect(mapType('JCP')).toBe('jcp')
    expect(mapType('DIVIDENDO')).toBe('dividendo')
    expect(mapType('RENDIMENTO')).toBe('rendimento')
    expect(mapType('BONIFICACAO')).toBeNull()
    expect(mapType('AMORTIZAÇÃO')).toBeNull()
  })

  it('libera a Brapi sem token só para os tickers de teste', () => {
    expect(canUseBrapiWithoutToken('ITUB4')).toBe(true)
    expect(canUseBrapiWithoutToken('PETR4')).toBe(true)
    expect(canUseBrapiWithoutToken('BBAS3')).toBe(false)
    expect(canUseBrapiWithoutToken('WEGE3')).toBe(false)
    expect(canUseBrapiWithoutToken('HGLG11')).toBe(true)
    expect(canUseBrapiWithoutToken('MXRF11')).toBe(true)
    expect(canUseBrapiWithoutToken('KNRI11')).toBe(false)
    expect(isListedFundTicker('HGLG11')).toBe(true)
    expect(isListedFundTicker('TAEE11')).toBe(false)
    expect(isListedFundTicker('PETR4')).toBe(false)
  })

  it('separa a classe da ação para filtrar a Dados B3', () => {
    expect(shareClassFromTicker('BBAS3')).toBe('ON')
    expect(shareClassFromTicker('ITUB4')).toBe('PN')
    expect(shareClassFromTicker('TAEE11')).toBe('UNIT')
    expect(shareClassMatches('UNIT', 'UNT')).toBe(true)
    expect(shareClassMatches('UNIT', 'ON')).toBe(false)
    expect(shareClassMatches('ON', 'ON')).toBe(true)
  })

  it('classifica autenticação, limite, código ausente e detalhe da Dados B3', () => {
    expect(classifyHttpError('Brapi', 401, { code: 'INVALID_TOKEN' }).code).toBe('auth')
    expect(classifyHttpError('Brapi', 429, {}).message).toContain('Limite de consultas')
    expect(classifyHttpError('Dados B3', 404, { detail: 'Not Found' }, 'XXXX99').message).toContain('XXXX99')
  })
})

describe('fluxo de importação', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('usa a fonte alternativa quando a principal falha e não interrompe as outras ações', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('brapi.dev') && url.includes('BBAS3')) {
          return new Response(JSON.stringify({ error: true, message: 'Token ausente', code: 'MISSING_TOKEN' }), {
            status: 401,
          })
        }
        if (url.includes('dadosb3.com') && url.includes('BBAS3')) {
          return new Response(
            JSON.stringify({
              proventos: [
                {
                  tipo_acao: 'ON',
                  tipo: 'DIVIDENDO',
                  valor: 0.5,
                  data_com: '2026-11-10',
                  data_pagamento: '2026-12-10',
                },
              ],
            }),
            { status: 200 },
          )
        }
        if (url.includes('XXXX99')) {
          return new Response(JSON.stringify({ detail: 'Not Found' }), { status: 404 })
        }
        return new Response(JSON.stringify({ results: [] }), { status: 200 })
      }),
    )

    const result = await importPortfolioProventos([stock('BBAS3'), stock('XXXX99')], {
      ...settings,
      brapiToken: 'token-de-teste',
    })
    expect(result.items).toHaveLength(1)
    expect(result.items[0]?.ticker).toBe('BBAS3')
    expect(result.items[0]?.source).toBe('dadosb3')
    expect(result.errors.some((error) => error.includes('XXXX99'))).toBe(true)
    expect(result.reports.find((report) => report.ticker === 'BBAS3')?.status).toBe('updated')
    expect(result.reports.find((report) => report.ticker === 'XXXX99')?.status).toBe('failed')
  })

  it('importa rendimento de FII pela rota própria e ignora amortização', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/v2/fii/dividends') && url.includes('HGLG11')) {
          return new Response(
            JSON.stringify({
              dividends: [
                {
                  symbol: 'HGLG11',
                  label: 'RENDIMENTO',
                  rawRate: 1.17,
                  rate: 1.17,
                  lastDatePrior: '2026-11-30T03:00:00.000Z',
                  paymentDate: '2026-12-14T03:00:00.000Z',
                  approvedOn: null,
                  exDate: null,
                },
                {
                  symbol: 'HGLG11',
                  label: 'AMORTIZAÇÃO',
                  rawRate: 2,
                  lastDatePrior: '2026-10-30T03:00:00.000Z',
                  paymentDate: '2026-11-16T03:00:00.000Z',
                },
              ],
            }),
            { status: 200 },
          )
        }
        return new Response(JSON.stringify({ error: true, code: 'MISSING_TOKEN' }), { status: 401 })
      }),
    )

    const result = await importPortfolioProventos([stock('HGLG11')], settings)
    expect(result.items).toHaveLength(1)
    expect(result.items[0]?.type).toBe('rendimento')
    expect(result.items[0]?.valuePerShare).toBe(1.17)
    expect(result.items[0]?.comDate).toBe('2026-11-30')
    expect(result.items[0]?.paymentDate).toBe('2026-12-14')
    expect(result.items[0]?.announcementDate).toBeNull()
    expect(result.items[0]?.exDate).toBeNull()
  })

  it('usa a ficha de FII da Dados B3 quando a rota de empresas não encontra o código', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/empresas/KNRI11/')) {
          return new Response(
            JSON.stringify({
              detail: 'HGLG11 é cota de FII',
              tipo_do_codigo: 'fii',
            }),
            { status: 404 },
          )
        }
        if (url.includes('/fiis/KNRI11')) {
          return new Response(
            JSON.stringify({
              cadastro: { nome: 'Kinea Renda Imobiliaria' },
              proventos_recentes: [
                {
                  tipo: 'RENDIMENTO',
                  valor: 1.1,
                  data_com: '2026-11-30',
                  data_pagamento: '2026-12-14',
                },
              ],
            }),
            { status: 200 },
          )
        }
        return new Response(JSON.stringify({ error: true, code: 'MISSING_TOKEN' }), { status: 401 })
      }),
    )

    const result = await importPortfolioProventos([stock('KNRI11')], settings)
    expect(result.items).toHaveLength(1)
    expect(result.items[0]?.source).toBe('dadosb3')
    expect(result.items[0]?.companyName).toBe('Kinea Renda Imobiliaria')
    expect(result.items[0]?.valuePerShare).toBe(1.1)
  })

  it('importa units da Dados B3 quando a classe vem como UNT', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/empresas/TAEE11/')) {
          return new Response(
            JSON.stringify({
              proventos: [
                {
                  tipo_acao: 'ON',
                  tipo: 'DIVIDENDO',
                  valor: 0.35,
                  data_com: '2026-11-16',
                  data_pagamento: '2027-01-27',
                },
                {
                  tipo_acao: 'UNT',
                  tipo: 'DIVIDENDO',
                  valor: 1.05,
                  data_com: '2026-11-16',
                  data_pagamento: '2027-01-27',
                },
              ],
            }),
            { status: 200 },
          )
        }
        return new Response(JSON.stringify({ error: true, code: 'MISSING_TOKEN' }), { status: 401 })
      }),
    )

    const result = await importPortfolioProventos([stock('TAEE11')], settings)
    expect(result.items).toHaveLength(1)
    expect(result.items[0]?.valuePerShare).toBe(1.05)
    expect(result.items[0]?.source).toBe('dadosb3')
    expect(result.errors).toHaveLength(0)
  })

  it('não importa provento antigo fora do período consultado', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/empresas/USIM3/')) {
        return new Response(
          JSON.stringify({
            proventos: [
              {
                tipo_acao: 'ON',
                tipo: 'DIVIDENDO',
                valor: 0.25,
                data_com: '2024-04-25',
                data_pagamento: null,
              },
            ],
            cobertura: { situacao: 'com_proventos' },
          }),
          { status: 200 },
        )
      }
      return new Response(JSON.stringify({ error: true, code: 'MISSING_TOKEN' }), { status: 401 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await importPortfolioProventos([stock('USIM3')], settings)
    expect(result.items).toHaveLength(0)
    expect(result.reports[0]?.status).toBe('empty')
    expect(result.errors[0]).toContain('18 meses')
    expect(result.errors[0]).not.toContain('Brapi')
    expect(fetchMock.mock.calls.every((call) => !String(call[0]).includes('brapi.dev'))).toBe(true)
  })

  it('não consulta a Brapi sem token quando a Dados B3 não traz proventos no período', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('dadosb3.com')) {
        return new Response(
          JSON.stringify({
            proventos: [],
            cobertura: { situacao: 'sem_proventos' },
          }),
          { status: 200 },
        )
      }
      return new Response(JSON.stringify({ error: true, code: 'MISSING_TOKEN' }), { status: 401 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await importPortfolioProventos([stock('AMOB3')], settings)
    expect(result.items).toHaveLength(0)
    expect(result.reports[0]?.status).toBe('empty')
    expect(result.errors[0]).toContain('AMOB3')
    expect(result.errors[0]).toContain('não tem proventos')
    expect(result.errors[0]).not.toContain('Brapi')
    expect(fetchMock.mock.calls.every((call) => !String(call[0]).includes('brapi.dev'))).toBe(true)
  })

  it('não inventa data de pagamento quando a fonte omite o campo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            results: [
              {
                data: {
                  cashDividends: [
                    {
                      label: 'DIVIDENDO',
                      rate: 0.2,
                      lastDatePrior: '2026-11-10T03:00:00.000Z',
                      paymentDate: null,
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        )
      }),
    )

    const result = await importPortfolioProventos([stock('ITUB4')], settings)
    expect(result.items[0]?.paymentDate).toBeNull()
  })
})
