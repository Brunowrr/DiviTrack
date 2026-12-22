import type { AppState, Settings, Stock } from '../types'
import { classifyAsset } from './assets'

export const STORAGE_KEY = 'divitrack:v1'
export const CREDENTIALS_KEY = 'divitrack:credentials'

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  lastSyncAt: null,
  lastSyncSource: null,
  lastSyncMessage: null,
  lastSyncError: null,
  lastSyncReports: [],
  lastConnectionCheckAt: null,
  lastConnectionStatus: null,
  lastSyncImported: 0,
  lastSyncSkipped: 0,
  lastSyncConsulted: [],
  monthlyGoal: null,
  importLookbackMonths: 18,
  brapiToken: '',
  dadosB3ApiKey: '',
}

interface StoredCredentials {
  brapiToken: string
  dadosB3ApiKey: string
}

export function createEmptyState(): AppState {
  return {
    version: 1,
    stocks: [],
    movements: [],
    proventos: [],
    receipts: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}

function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<AppState>
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.stocks) &&
    Array.isArray(candidate.movements) &&
    Array.isArray(candidate.proventos) &&
    Array.isArray(candidate.receipts) &&
    Boolean(candidate.settings)
  )
}

function readCredentials(): StoredCredentials {
  try {
    const raw = localStorage.getItem(CREDENTIALS_KEY)
    if (!raw) return { brapiToken: '', dadosB3ApiKey: '' }
    const parsed = JSON.parse(raw) as Partial<StoredCredentials>
    return {
      brapiToken: typeof parsed.brapiToken === 'string' ? parsed.brapiToken : '',
      dadosB3ApiKey: typeof parsed.dadosB3ApiKey === 'string' ? parsed.dadosB3ApiKey : '',
    }
  } catch {
    return { brapiToken: '', dadosB3ApiKey: '' }
  }
}

function writeCredentials(settings: Settings): void {
  localStorage.setItem(
    CREDENTIALS_KEY,
    JSON.stringify({
      brapiToken: settings.brapiToken,
      dadosB3ApiKey: settings.dadosB3ApiKey,
    }),
  )
}

function mergeSettings(settings: Partial<Settings> | undefined): Settings {
  const stored = readCredentials()
  const merged: Settings = {
    ...DEFAULT_SETTINGS,
    ...settings,
    lastSyncReports: Array.isArray(settings?.lastSyncReports) ? settings.lastSyncReports : [],
    lastSyncConsulted: Array.isArray(settings?.lastSyncConsulted) ? settings.lastSyncConsulted : [],
    lastSyncImported: typeof settings?.lastSyncImported === 'number' ? settings.lastSyncImported : 0,
    lastSyncSkipped: typeof settings?.lastSyncSkipped === 'number' ? settings.lastSyncSkipped : 0,
    monthlyGoal:
      typeof settings?.monthlyGoal === 'number' && settings.monthlyGoal > 0 ? settings.monthlyGoal : null,
  }
  if (!merged.brapiToken && stored.brapiToken) merged.brapiToken = stored.brapiToken
  if (!merged.dadosB3ApiKey && stored.dadosB3ApiKey) merged.dadosB3ApiKey = stored.dadosB3ApiKey
  return merged
}

function normalizeStocks(stocks: Stock[]): Stock[] {
  return stocks.map((stock) => ({
    ...stock,
    kind: classifyAsset(stock.ticker, stock.name),
  }))
}

function publicSettings(settings: Settings): Settings {
  return {
    ...settings,
    brapiToken: '',
    dadosB3ApiKey: '',
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const empty = createEmptyState()
      return { ...empty, settings: mergeSettings(empty.settings) }
    }
    const parsed: unknown = JSON.parse(raw)
    if (!isAppState(parsed)) return createEmptyState()
    return {
      ...createEmptyState(),
      ...parsed,
      stocks: normalizeStocks(parsed.stocks),
      settings: mergeSettings(parsed.settings),
    }
  } catch {
    return createEmptyState()
  }
}

export function saveState(state: AppState): void {
  writeCredentials(state.settings)
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      ...state,
      settings: publicSettings(state.settings),
    }),
  )
}

export function clearCredentials(): void {
  localStorage.removeItem(CREDENTIALS_KEY)
}

export function exportBackup(state: AppState): string {
  return JSON.stringify(
    {
      app: 'DiviTrack',
      exportedAt: new Date().toISOString(),
      state: {
        ...state,
        settings: publicSettings(state.settings),
      },
    },
    null,
    2,
  )
}

export function parseBackup(raw: string): AppState {
  const parsed: unknown = JSON.parse(raw)
  const currentCredentials = readCredentials()

  const restore = (state: AppState): AppState => ({
    ...createEmptyState(),
    ...state,
    stocks: normalizeStocks(state.stocks),
    settings: {
      ...mergeSettings(state.settings),
      brapiToken: currentCredentials.brapiToken || state.settings.brapiToken || '',
      dadosB3ApiKey: currentCredentials.dadosB3ApiKey || state.settings.dadosB3ApiKey || '',
    },
  })

  if (isAppState(parsed)) return restore(parsed)

  if (parsed && typeof parsed === 'object' && 'state' in parsed) {
    const nested = (parsed as { state: unknown }).state
    if (isAppState(nested)) return restore(nested)
  }

  throw new Error('Arquivo de backup inválido.')
}
