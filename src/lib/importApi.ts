import type { ImportedProvento, ProventoType, Settings, Stock } from '../types'
import { addMonths, apiDateToISO, todayISO } from './dates'
import { classifyAsset } from './assets'
import { normalizeTicker, shareClassFromTicker, shareClassMatches } from './ids'
import { roundRate } from './money'

const BRAPI_SANDBOX_TICKERS = new Set(['PETR4', 'MGLU3', 'VALE3', 'ITUB4'])
const BRAPI_FII_SANDBOX_TICKERS = new Set(['HGLG11', 'MXRF11'])

export type ImportErrorCode =
  | 'auth'
  | 'rate_limit'
  | 'unavailable'
  | 'not_found'
  | 'empty'
  | 'parse'
  | 'network'

export class ImportError extends Error {
  readonly code: ImportErrorCode
  readonly source: string
  readonly status?: number
  readonly ticker?: string

  constructor(
    code: ImportErrorCode,
    message: string,
    source: string,
    options?: { status?: number; ticker?: string },
  ) {
    super(message)
    this.name = 'ImportError'
    this.code = code
    this.source = source
    this.status = options?.status
    this.ticker = options?.ticker
  }
}

export interface TickerImportReport {
  ticker: string
  status: 'updated' | 'unchanged' | 'empty' | 'failed'
  source: string | null
  message: string
  itemCount: number
}

interface BrapiCashDividend {
  paymentDate?: string | null
  rate?: number
  approvedOn?: string | null
  label?: string
  lastDatePrior?: string | null
  exDate?: string | null
}

interface BrapiQuoteResponse {
  results?: Array<{
    symbol?: string
    longName?: string
    shortName?: string
    dividendsData?: {
      cashDividends?: BrapiCashDividend[]
    }
  }>
  error?: boolean
  message?: string
  code?: string
}

interface BrapiDividendsV2Response {
  results?: Array<{
    requestedSymbol?: string
    symbol?: string
    data?: {
      cashDividends?: BrapiCashDividend[]
    }
  }>
  error?: boolean
  message?: string
  code?: string
}

interface DadosB3Dividend {
  tipo_acao?: string | null
  tipo?: string | null
  valor?: number
  data_aprovacao?: string | null
  data_com?: string | null
  data_pagamento?: string | null
}

interface DadosB3Response {
  proventos?: DadosB3Dividend[]
  cobertura?: { situacao?: string; verificado_em?: string }
  detail?: unknown
  message?: string
  tipo_do_codigo?: string
}

interface SourceFetchResult {
  items: ImportedProvento[]
  companyName: string | null
  emptyReason?: string
}

interface BrapiFiiDividend {
  symbol?: string
  paymentDate?: string | null
  rate?: number
  rawRate?: number
  approvedOn?: string | null
  label?: string
  lastDatePrior?: string | null
  exDate?: string | null
}

interface BrapiFiiDividendsResponse {
  dividends?: BrapiFiiDividend[]
  error?: boolean
  message?: string
  code?: string
}

interface DadosB3FiiProvento {
  tipo?: string | null
  valor?: number
  data_com?: string | null
  data_pagamento?: string | null
}

interface DadosB3FiiResponse {
  cadastro?: { nome?: string; ticker?: string }
  proventos_recentes?: DadosB3FiiProvento[]
  detail?: unknown
  tipo_do_codigo?: string
}

export interface ImportResult {
  items: ImportedProvento[]
  companyNames: Record<string, string>
  source: string
  errors: string[]
  reports: TickerImportReport[]
}

export interface ConnectionCheck {
  source: 'Brapi' | 'Dados B3'
  ok: boolean
  message: string
  checkedAt: string
}

export function canUseBrapiWithoutToken(ticker: string): boolean {
  const normalized = normalizeTicker(ticker)
  return BRAPI_SANDBOX_TICKERS.has(normalized) || BRAPI_FII_SANDBOX_TICKERS.has(normalized)
}

export function isListedFundTicker(ticker: string, name = ''): boolean {
  return classifyAsset(ticker, name) === 'fii'
}

export function mapType(label: string | null | undefined): ProventoType | null {
  const value = (label ?? '').trim().toUpperCase()
  if (!value) return null
  if (value.includes('AMORT')) return null
  if (value.includes('JCP') || value.includes('JRS CAP') || value.includes('JUROS')) return 'jcp'
  if (value.includes('REND')) return 'rendimento'
  if (value.includes('DIV')) return 'dividendo'
  return null
}

function buildSourceKey(
  source: ImportedProvento['source'],
  ticker: string,
  type: ProventoType,
  comDate: string,
  paymentDate: string | null,
  valuePerShare: number,
): string {
  return [source, ticker, type, comDate, paymentDate ?? '', valuePerShare.toFixed(8)].join('|')
}

function withinLookback(comDate: string, paymentDate: string | null, lookbackMonths: number): boolean {
  const today = todayISO()
  const start = addMonths(today, -lookbackMonths)
  const reference = paymentDate ?? comDate
  return reference >= start
}

function redactUrl(url: string): string {
  try {
    const parsed = new URL(url)
    parsed.searchParams.delete('token')
    return `${parsed.origin}${parsed.pathname}`
  } catch {
    return url.split('?')[0] ?? url
  }
}

function logImport(level: 'info' | 'warn', details: Record<string, unknown>) {
  const payload = { ...details }
  delete payload.token
  delete payload.headers
  delete payload.authorization
  if (level === 'warn') console.warn('[DiviTrack import]', payload)
  else console.info('[DiviTrack import]', payload)
}

function readPayloadMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const record = payload as { message?: unknown; detail?: unknown; code?: unknown }
  if (typeof record.message === 'string' && record.message.trim()) return record.message.trim()
  if (typeof record.detail === 'string' && record.detail.trim()) return record.detail.trim()
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const first = record.detail[0]
    if (typeof first === 'string' && first.trim()) return first.trim()
    if (first && typeof first === 'object' && 'msg' in first && typeof first.msg === 'string') {
      return first.msg
    }
  }
  return null
}

export function classifyHttpError(
  source: string,
  status: number,
  payload: unknown,
  ticker?: string,
): ImportError {
  const remote = readPayloadMessage(payload)
  const code =
    payload && typeof payload === 'object' && 'code' in payload
      ? String((payload as { code?: unknown }).code ?? '')
      : ''

  if (status === 401 || status === 403 || code === 'MISSING_TOKEN' || code === 'INVALID_TOKEN') {
    return new ImportError(
      'auth',
      `Erro de autenticação na ${source}. Confira o token em Configurações.`,
      source,
      { status, ticker },
    )
  }
  if (status === 429) {
    return new ImportError(
      'rate_limit',
      `Limite de consultas atingido na ${source}. Espere um minuto e tente de novo.`,
      source,
      { status, ticker },
    )
  }
  if (status === 404) {
    return new ImportError(
      'not_found',
      ticker ? `Código não encontrado: ${ticker}.` : `Código não encontrado na ${source}.`,
      source,
      { status, ticker },
    )
  }
  if (status >= 500 || status === 408) {
    return new ImportError(
      'unavailable',
      `Fonte indisponível: ${source}.`,
      source,
      { status, ticker },
    )
  }
  return new ImportError(
    'unavailable',
    remote ? `Fonte indisponível: ${source}. ${remote}` : `Fonte indisponível: ${source}.`,
    source,
    { status, ticker },
  )
}

async function fetchJson<T>(
  url: string,
  source: string,
  ticker: string,
  headers?: HeadersInit,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { headers })
  } catch (error) {
    logImport('warn', {
      source,
      ticker,
      url: redactUrl(url),
      code: 'network',
      detail: error instanceof Error ? error.message : 'falha de rede',
    })
    throw new ImportError('network', `Fonte indisponível: ${source}.`, source, { ticker })
  }

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text) as unknown
    } catch {
      logImport('warn', {
        source,
        ticker,
        url: redactUrl(url),
        status: response.status,
        code: 'parse',
        detail: 'resposta não é JSON',
      })
      throw new ImportError(
        'parse',
        `Erro ao interpretar os dados recebidos da ${source}.`,
        source,
        { status: response.status, ticker },
      )
    }
  }

  if (!response.ok) {
    const classified = classifyHttpError(source, response.status, payload, ticker)
    logImport('warn', {
      source,
      ticker,
      url: redactUrl(url),
      status: response.status,
      code: classified.code,
      remote: readPayloadMessage(payload),
    })
    throw classified
  }

  if (payload === null) {
    throw new ImportError(
      'parse',
      `Erro ao interpretar os dados recebidos da ${source}.`,
      source,
      { status: response.status, ticker },
    )
  }

  return payload as T
}

function mapCashDividends(
  ticker: string,
  companyName: string,
  events: BrapiCashDividend[],
  lookbackMonths: number,
): ImportedProvento[] {
  const items: ImportedProvento[] = []

  for (const event of events) {
    const type = mapType(event.label)
    const comDate = apiDateToISO(event.lastDatePrior)
    const valuePerShare = typeof event.rate === 'number' ? roundRate(event.rate) : null
    if (!type || !comDate || valuePerShare === null || valuePerShare <= 0) continue

    const paymentDate = apiDateToISO(event.paymentDate)
    if (!withinLookback(comDate, paymentDate, lookbackMonths)) continue

    items.push({
      ticker,
      companyName,
      type,
      valuePerShare,
      announcementDate: apiDateToISO(event.approvedOn),
      comDate,
      exDate: apiDateToISO(event.exDate),
      paymentDate,
      source: 'brapi',
      sourceKey: buildSourceKey('brapi', ticker, type, comDate, paymentDate, valuePerShare),
    })
  }

  return items
}

function brapiHeaders(settings: Settings): HeadersInit | undefined {
  const token = settings.brapiToken.trim()
  if (!token) return undefined
  return { Authorization: `Bearer ${token}` }
}

function assertCashDividends(events: unknown, source: string, ticker: string): BrapiCashDividend[] {
  if (events == null) return []
  if (!Array.isArray(events)) {
    throw new ImportError(
      'parse',
      `Erro ao interpretar os dados recebidos da ${source}.`,
      source,
      { ticker },
    )
  }
  return events as BrapiCashDividend[]
}

async function fetchFromBrapiV2(
  stock: Stock,
  settings: Settings,
): Promise<{ items: ImportedProvento[]; companyName: string | null }> {
  const ticker = normalizeTicker(stock.ticker)
  const url = new URL('https://brapi.dev/api/v2/stocks/dividends')
  url.searchParams.set('symbols', ticker)

  const payload = await fetchJson<BrapiDividendsV2Response>(
    url.toString(),
    'Brapi',
    ticker,
    brapiHeaders(settings),
  )
  if (payload.error) {
    throw classifyHttpError('Brapi', 401, payload, ticker)
  }
  const result = payload.results?.[0]
  if (!result) {
    throw new ImportError('not_found', `Código não encontrado: ${ticker}.`, 'Brapi', { ticker })
  }

  return {
    items: mapCashDividends(
      ticker,
      stock.name,
      assertCashDividends(result.data?.cashDividends, 'Brapi', ticker),
      settings.importLookbackMonths,
    ),
    companyName: stock.name,
  }
}

async function fetchFromBrapiLegacy(
  stock: Stock,
  settings: Settings,
): Promise<{ items: ImportedProvento[]; companyName: string | null }> {
  const ticker = normalizeTicker(stock.ticker)
  const url = new URL(`https://brapi.dev/api/quote/${encodeURIComponent(ticker)}`)
  url.searchParams.set('dividends', 'true')

  const payload = await fetchJson<BrapiQuoteResponse>(
    url.toString(),
    'Brapi',
    ticker,
    brapiHeaders(settings),
  )
  if (payload.error) {
    throw classifyHttpError('Brapi', 401, payload, ticker)
  }
  const result = payload.results?.[0]
  if (!result) {
    throw new ImportError('not_found', `Código não encontrado: ${ticker}.`, 'Brapi', { ticker })
  }

  const companyName = result.longName || result.shortName || stock.name
  return {
    items: mapCashDividends(
      ticker,
      companyName,
      assertCashDividends(result.dividendsData?.cashDividends, 'Brapi', ticker),
      settings.importLookbackMonths,
    ),
    companyName,
  }
}

function mapFiiDividends(
  ticker: string,
  companyName: string,
  events: BrapiFiiDividend[],
  lookbackMonths: number,
): ImportedProvento[] {
  const items: ImportedProvento[] = []

  for (const event of events) {
    const type = mapType(event.label)
    const comDate = apiDateToISO(event.lastDatePrior)
    const rawValue = typeof event.rawRate === 'number' ? event.rawRate : event.rate
    const valuePerShare = typeof rawValue === 'number' ? roundRate(rawValue) : null
    if (!type || !comDate || valuePerShare === null || valuePerShare <= 0) continue

    const paymentDate = apiDateToISO(event.paymentDate)
    if (!withinLookback(comDate, paymentDate, lookbackMonths)) continue

    items.push({
      ticker,
      companyName,
      type,
      valuePerShare,
      announcementDate: apiDateToISO(event.approvedOn),
      comDate,
      exDate: apiDateToISO(event.exDate),
      paymentDate,
      source: 'brapi',
      sourceKey: buildSourceKey('brapi', ticker, type, comDate, paymentDate, valuePerShare),
    })
  }

  return items
}

async function fetchFromBrapiFii(
  stock: Stock,
  settings: Settings,
): Promise<{ items: ImportedProvento[]; companyName: string | null }> {
  const ticker = normalizeTicker(stock.ticker)
  const url = new URL('https://brapi.dev/api/v2/fii/dividends')
  url.searchParams.set('symbols', ticker)
  url.searchParams.set('startDate', addMonths(todayISO(), -settings.importLookbackMonths))
  url.searchParams.set('sortOrder', 'desc')

  const payload = await fetchJson<BrapiFiiDividendsResponse>(
    url.toString(),
    'Brapi',
    ticker,
    brapiHeaders(settings),
  )
  if (payload.error) {
    throw classifyHttpError('Brapi', 401, payload, ticker)
  }
  if (!Array.isArray(payload.dividends)) {
    throw new ImportError('parse', 'Erro ao interpretar os dados recebidos da Brapi.', 'Brapi', { ticker })
  }

  const events = payload.dividends.filter((event) => !event.symbol || normalizeTicker(event.symbol) === ticker)
  return {
    items: mapFiiDividends(ticker, stock.name, events, settings.importLookbackMonths),
    companyName: stock.name,
  }
}

async function fetchFromBrapi(
  stock: Stock,
  settings: Settings,
): Promise<SourceFetchResult> {
  const ticker = normalizeTicker(stock.ticker)
  if (isListedFundTicker(ticker, stock.name)) {
    try {
      const fiiResult = await fetchFromBrapiFii(stock, settings)
      if (fiiResult.items.length > 0) return fiiResult
    } catch (fiiError) {
      if (fiiError instanceof ImportError && fiiError.code === 'rate_limit') {
        throw fiiError
      }
    }
  }

  try {
    return await fetchFromBrapiV2(stock, settings)
  } catch (v2Error) {
    if (v2Error instanceof ImportError && (v2Error.code === 'auth' || v2Error.code === 'rate_limit')) {
      throw v2Error
    }
    try {
      return await fetchFromBrapiLegacy(stock, settings)
    } catch {
      throw v2Error
    }
  }
}

async function fetchFromDadosB3Fii(
  stock: Stock,
  settings: Settings,
): Promise<SourceFetchResult> {
  const ticker = normalizeTicker(stock.ticker)
  const headers: HeadersInit = { Accept: 'application/json' }
  if (settings.dadosB3ApiKey.trim()) {
    headers['X-API-Key'] = settings.dadosB3ApiKey.trim()
  }

  const payload = await fetchJson<DadosB3FiiResponse>(
    `https://dadosb3.com/fiis/${encodeURIComponent(ticker)}`,
    'Dados B3',
    ticker,
    headers,
  )

  if (!Array.isArray(payload.proventos_recentes)) {
    throw new ImportError(
      'parse',
      'Erro ao interpretar os dados recebidos da Dados B3.',
      'Dados B3',
      { ticker },
    )
  }

  const companyName = payload.cadastro?.nome?.trim() || stock.name
  const items: ImportedProvento[] = []

  for (const event of payload.proventos_recentes) {
    const type = mapType(event.tipo)
    const comDate = apiDateToISO(event.data_com)
    const valuePerShare = typeof event.valor === 'number' ? roundRate(event.valor) : null
    if (!type || !comDate || valuePerShare === null || valuePerShare <= 0) continue

    const paymentDate = apiDateToISO(event.data_pagamento)
    if (!withinLookback(comDate, paymentDate, settings.importLookbackMonths)) continue

    items.push({
      ticker,
      companyName,
      type,
      valuePerShare,
      announcementDate: null,
      comDate,
      exDate: null,
      paymentDate,
      source: 'dadosb3',
      sourceKey: buildSourceKey('dadosb3', ticker, type, comDate, paymentDate, valuePerShare),
    })
  }

  return { items, companyName }
}

function dadosB3EmptyReason(
  ticker: string,
  lookbackMonths: number,
  cobertura?: { situacao?: string },
): string {
  if (cobertura?.situacao === 'sem_proventos') {
    return `A Dados B3 confirmou que ${ticker} não tem proventos.`
  }
  return `Nenhum provento de ${ticker} na Dados B3 no período de ${lookbackMonths} meses.`
}

async function fetchFromDadosB3(
  stock: Stock,
  settings: Settings,
): Promise<SourceFetchResult> {
  const ticker = normalizeTicker(stock.ticker)
  const headers: HeadersInit = { Accept: 'application/json' }
  if (settings.dadosB3ApiKey.trim()) {
    headers['X-API-Key'] = settings.dadosB3ApiKey.trim()
  }

  if (isListedFundTicker(ticker, stock.name)) {
    try {
      const fiiResult = await fetchFromDadosB3Fii(stock, settings)
      if (fiiResult.items.length > 0) return fiiResult
    } catch (fiiError) {
      if (fiiError instanceof ImportError && fiiError.code === 'rate_limit') {
        throw fiiError
      }
    }
  }

  let payload: DadosB3Response
  try {
    payload = await fetchJson<DadosB3Response>(
      `https://dadosb3.com/empresas/${encodeURIComponent(ticker)}/dividendos`,
      'Dados B3',
      ticker,
      headers,
    )
  } catch (error) {
    if (error instanceof ImportError && error.code === 'not_found') {
      return fetchFromDadosB3Fii(stock, settings)
    }
    throw error
  }

  if (!Array.isArray(payload.proventos)) {
    throw new ImportError(
      'parse',
      'Erro ao interpretar os dados recebidos da Dados B3.',
      'Dados B3',
      { ticker },
    )
  }

  const expectedClass = shareClassFromTicker(ticker)
  const items: ImportedProvento[] = []

  for (const event of payload.proventos) {
    if (!shareClassMatches(expectedClass, event.tipo_acao)) {
      continue
    }

    const type = mapType(event.tipo)
    const comDate = apiDateToISO(event.data_com)
    const valuePerShare = typeof event.valor === 'number' ? roundRate(event.valor) : null
    if (!type || !comDate || valuePerShare === null || valuePerShare <= 0) continue

    const paymentDate = apiDateToISO(event.data_pagamento)
    if (!withinLookback(comDate, paymentDate, settings.importLookbackMonths)) continue

    items.push({
      ticker,
      companyName: stock.name,
      type,
      valuePerShare,
      announcementDate: apiDateToISO(event.data_aprovacao),
      comDate,
      exDate: null,
      paymentDate,
      source: 'dadosb3',
      sourceKey: buildSourceKey('dadosb3', ticker, type, comDate, paymentDate, valuePerShare),
    })
  }

  return {
    items,
    companyName: stock.name,
    emptyReason: items.length === 0 ? dadosB3EmptyReason(ticker, settings.importLookbackMonths, payload.cobertura) : undefined,
  }
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

async function importStockProventos(
  stock: Stock,
  settings: Settings,
): Promise<{ items: ImportedProvento[]; companyName: string | null; source: string }> {
  const ticker = normalizeTicker(stock.ticker)
  const canUseBrapi = Boolean(settings.brapiToken.trim()) || canUseBrapiWithoutToken(ticker)
  const preferBrapi = canUseBrapi
  const primary = preferBrapi ? fetchFromBrapi : fetchFromDadosB3
  const fallback = preferBrapi ? fetchFromDadosB3 : fetchFromBrapi
  const primaryName = preferBrapi ? 'Brapi' : 'Dados B3'
  const fallbackName = preferBrapi ? 'Dados B3' : 'Brapi'

  let primaryError: unknown = null
  try {
    const result = await primary(stock, settings)
    if (result.items.length > 0) {
      logImport('info', { ticker, source: primaryName, items: result.items.length, step: 'primary' })
      return { ...result, source: primaryName }
    }
    primaryError = new ImportError(
      'empty',
      result.emptyReason ??
        `Nenhum provento de ${ticker} na ${primaryName} no período de ${settings.importLookbackMonths} meses.`,
      primaryName,
      { ticker },
    )
  } catch (error) {
    primaryError = error
    logImport('warn', {
      ticker,
      source: primaryName,
      step: 'primary',
      code: error instanceof ImportError ? error.code : 'unknown',
      message: errorMessage(error, 'falha na fonte principal'),
    })
  }

  if (!canUseBrapi) {
    throw primaryError instanceof Error
      ? primaryError
      : new ImportError('unavailable', `Não foi possível importar proventos de ${ticker}.`, primaryName, { ticker })
  }

  try {
    const result = await fallback(stock, settings)
    if (result.items.length > 0) {
      logImport('info', { ticker, source: fallbackName, items: result.items.length, step: 'fallback' })
      return { ...result, source: fallbackName }
    }
    throw new ImportError(
      'empty',
      `Nenhum provento disponível para ${ticker}.`,
      fallbackName,
      { ticker },
    )
  } catch (fallbackError) {
    const first = errorMessage(primaryError, `erro na ${primaryName}`)
    const second = errorMessage(fallbackError, `erro na ${fallbackName}`)
    if (
      primaryError instanceof ImportError &&
      primaryError.code === 'empty' &&
      fallbackError instanceof ImportError &&
      fallbackError.code === 'empty'
    ) {
      throw new ImportError('empty', `Nenhum provento disponível para ${ticker}.`, fallbackName, {
        ticker,
      })
    }
    throw new ImportError(
      fallbackError instanceof ImportError ? fallbackError.code : 'unavailable',
      `${ticker}: ${first} ${second}`,
      fallbackName,
      { ticker },
    )
  }
}

export async function importPortfolioProventos(
  stocks: Stock[],
  settings: Settings,
): Promise<ImportResult> {
  const active = stocks.filter((stock) => !stock.archived)
  const items: ImportedProvento[] = []
  const companyNames: Record<string, string> = {}
  const errors: string[] = []
  const reports: TickerImportReport[] = []
  const sources = new Set<string>()

  for (const stock of active) {
    const ticker = normalizeTicker(stock.ticker)
    try {
      const result = await importStockProventos(stock, settings)
      items.push(...result.items)
      if (result.companyName) companyNames[stock.ticker] = result.companyName
      sources.add(result.source)
      reports.push({
        ticker,
        status: 'updated',
        source: result.source,
        message: `${result.items.length} provento(s) válido(s) em ${result.source}.`,
        itemCount: result.items.length,
      })
    } catch (error) {
      const message = errorMessage(error, `${ticker}: falha ao importar proventos.`)
      errors.push(message)
      reports.push({
        ticker,
        status: error instanceof ImportError && error.code === 'empty' ? 'empty' : 'failed',
        source: error instanceof ImportError ? error.source : null,
        message,
        itemCount: 0,
      })
      logImport('warn', { ticker, step: 'stock-failed', message })
    }
  }

  return {
    items,
    companyNames,
    source: [...sources].join(' + ') || 'nenhuma',
    errors,
    reports,
  }
}

export async function testDataConnections(settings: Settings): Promise<ConnectionCheck[]> {
  const checkedAt = new Date().toISOString()
  const checks: ConnectionCheck[] = []
  const hasToken = Boolean(settings.brapiToken.trim())
  const brapiTicker = hasToken ? 'BBAS3' : 'PETR4'

  try {
    const stock: Stock = {
      id: 'test',
      name: brapiTicker,
      ticker: brapiTicker,
      quantity: 1,
      archived: false,
      createdAt: checkedAt,
    }
    await fetchFromBrapi(stock, settings)
    checks.push({
      source: 'Brapi',
      ok: true,
      message: hasToken
        ? 'Conexão com a Brapi autenticada.'
        : 'Conexão com a Brapi disponível no modo de teste.',
      checkedAt,
    })
  } catch (error) {
    checks.push({
      source: 'Brapi',
      ok: false,
      message: errorMessage(error, 'Não foi possível conectar à Brapi.'),
      checkedAt,
    })
  }

  try {
    const stock: Stock = {
      id: 'test',
      name: 'PETR4',
      ticker: 'PETR4',
      quantity: 1,
      archived: false,
      createdAt: checkedAt,
    }
    await fetchFromDadosB3(stock, settings)
    checks.push({
      source: 'Dados B3',
      ok: true,
      message: 'Conexão com a Dados B3 disponível.',
      checkedAt,
    })
  } catch (error) {
    checks.push({
      source: 'Dados B3',
      ok: false,
      message: errorMessage(error, 'Não foi possível conectar à Dados B3.'),
      checkedAt,
    })
  }

  return checks
}

export function duplicateKey(item: {
  ticker: string
  type: ProventoType
  comDate: string
  paymentDate: string | null
  valuePerShare: number
}): string {
  return [
    normalizeTicker(item.ticker),
    item.type,
    item.comDate,
    item.paymentDate ?? '',
    roundRate(item.valuePerShare).toFixed(8),
  ].join('|')
}
