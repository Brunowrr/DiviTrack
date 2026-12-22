import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  AppStoreContext,
  type AddStockInput,
  type AppStoreValue,
  type ChangeQuantityInput,
  type ProventoInput,
} from './context'
import { classifyAsset } from '../lib/assets'
import { todayISO } from '../lib/dates'
import { createId, normalizeTicker } from '../lib/ids'
import { duplicateKey, importPortfolioProventos, testDataConnections } from '../lib/importApi'
import { replayStockMovements, updateInitialPositionDate } from '../lib/quantity'
import {
  markReceiptPaid,
  unmarkReceiptPaid,
  withRebuiltReceipts,
} from '../lib/receipts'
import {
  hydrateFromCloud,
  pullNewerCloudState,
  pushStateToCloud,
} from '../lib/cloudSync'
import {
  clearCredentials,
  createEmptyState,
  exportBackup,
  loadState,
  parseBackup,
  saveState,
} from '../lib/storage'
import type {
  AppState,
  ISODate,
  Movement,
  Provento,
  Settings,
  Stock,
} from '../types'

function persist(state: AppState): AppState {
  const normalized: AppState = {
    ...state,
    stocks: state.stocks.map((stock) => ({
      ...stock,
      kind: classifyAsset(stock.ticker, stock.name),
    })),
  }
  const next = withRebuiltReceipts(normalized)
  saveState(next)
  return next
}

function findActiveStockByTicker(state: AppState, ticker: string): Stock | undefined {
  return state.stocks.find((stock) => stock.ticker === ticker && !stock.archived)
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => persist(loadState()))
  const [hydrated, setHydrated] = useState(false)
  const stateRef = useRef(state)
  const hydratedRef = useRef(false)
  const uploadTimer = useRef<number | null>(null)

  const scheduleUpload = useCallback((next: AppState) => {
    if (!hydratedRef.current) return
    if (uploadTimer.current) window.clearTimeout(uploadTimer.current)
    uploadTimer.current = window.setTimeout(() => {
      void pushStateToCloud(next).catch(() => undefined)
    }, 450)
  }, [])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme
  }, [state.settings.theme])

  useEffect(() => {
    let cancelled = false
    void hydrateFromCloud(stateRef.current).then((merged) => {
      if (cancelled) return
      const next = persist(merged)
      stateRef.current = next
      setState(next)
      hydratedRef.current = true
      setHydrated(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const refresh = () => {
      void pullNewerCloudState(stateRef.current)
        .then((remote) => {
          if (!remote) return
          const next = persist(remote)
          stateRef.current = next
          setState(next)
        })
        .catch(() => undefined)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisible)
    const interval = window.setInterval(refresh, 20000)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(interval)
    }
  }, [hydrated])

  const commit = useCallback((updater: (current: AppState) => AppState) => {
    const next = persist(updater(stateRef.current))
    stateRef.current = next
    setState(next)
    scheduleUpload(next)
  }, [scheduleUpload])

  const addStock = useCallback((input: AddStockInput) => {
    commit((current) => {
      const ticker = normalizeTicker(input.ticker)
      const name = input.name.trim()
      if (!name) throw new Error('Informe o nome da empresa.')
      if (!ticker) throw new Error('Informe o código da ação.')
      if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
        throw new Error('A quantidade deve ser um número inteiro maior que zero.')
      }
      if (current.stocks.some((stock) => stock.ticker === ticker && !stock.archived)) {
        throw new Error(`A ação ${ticker} já está cadastrada.`)
      }

      const archived = current.stocks.find((stock) => stock.ticker === ticker && stock.archived)
      const stockId = archived?.id ?? createId('stk')
      const now = new Date().toISOString()
      const stock: Stock = {
        id: stockId,
        name,
        ticker,
        quantity: input.quantity,
        archived: false,
        createdAt: archived?.createdAt ?? now,
        kind: classifyAsset(ticker, name),
      }

      const movement: Movement = {
        id: createId('mov'),
        stockId,
        ticker,
        date: input.positionDate,
        kind: current.movements.some((item) => item.stockId === stockId) ? 'entrada' : 'inicial',
        quantityDelta: input.quantity,
        previousQuantity: 0,
        newQuantity: input.quantity,
        note: archived ? 'Reativação da ação na carteira' : 'Cadastro inicial',
        createdAt: now,
      }

      const stocks = archived
        ? current.stocks.map((item) => (item.id === stockId ? stock : item))
        : [...current.stocks, stock]

      const replayed = replayStockMovements(stock, [...current.movements, movement])
      return {
        ...current,
        stocks: stocks.map((item) => (item.id === stockId ? replayed.stock : item)),
        movements: replayed.movements,
      }
    })
  }, [commit])

  const updateStock = useCallback((stockId: string, input: { name: string; ticker: string }) => {
    commit((current) => {
      const ticker = normalizeTicker(input.ticker)
      const name = input.name.trim()
      if (!name) throw new Error('Informe o nome da empresa.')
      if (!ticker) throw new Error('Informe o código da ação.')
      if (current.stocks.some((stock) => stock.id !== stockId && stock.ticker === ticker && !stock.archived)) {
        throw new Error(`A ação ${ticker} já está cadastrada.`)
      }

      const stocks = current.stocks.map((stock) =>
        stock.id === stockId ? { ...stock, name, ticker, kind: classifyAsset(ticker, name) } : stock,
      )
      const movements = current.movements.map((movement) =>
        movement.stockId === stockId ? { ...movement, ticker } : movement,
      )
      const proventos = current.proventos.map((provento) =>
        provento.stockId === stockId ? { ...provento, ticker, companyName: name } : provento,
      )

      return { ...current, stocks, movements, proventos }
    })
  }, [commit])

  const updatePositionDate = useCallback((stockId: string, positionDate: ISODate) => {
    commit((current) => {
      const stock = current.stocks.find((item) => item.id === stockId && !item.archived)
      if (!stock) throw new Error('Ação não encontrada.')
      if (!positionDate) throw new Error('Informe a data da posição.')

      const replayed = updateInitialPositionDate(stock, current.movements, positionDate)
      return {
        ...current,
        stocks: current.stocks.map((item) => (item.id === stock.id ? replayed.stock : item)),
        movements: replayed.movements,
      }
    })
  }, [commit])

  const archiveStock = useCallback((stockId: string) => {
    commit((current) => {
      const stock = current.stocks.find((item) => item.id === stockId && !item.archived)
      if (!stock) throw new Error('Ação não encontrada.')

      let movements = current.movements
      let nextStock = stock

      if (stock.quantity > 0) {
        const movement: Movement = {
          id: createId('mov'),
          stockId: stock.id,
          ticker: stock.ticker,
          date: todayISO(),
          kind: 'saida',
          quantityDelta: -stock.quantity,
          previousQuantity: stock.quantity,
          newQuantity: 0,
          note: 'Exclusão da carteira',
          createdAt: new Date().toISOString(),
        }
        const replayed = replayStockMovements(stock, [...current.movements, movement])
        movements = replayed.movements
        nextStock = replayed.stock
      }

      return {
        ...current,
        stocks: current.stocks.map((item) =>
          item.id === stockId ? { ...nextStock, archived: true } : item,
        ),
        movements,
      }
    })
  }, [commit])

  const changeQuantity = useCallback((input: ChangeQuantityInput) => {
    commit((current) => {
      const stock = current.stocks.find((item) => item.id === input.stockId && !item.archived)
      if (!stock) throw new Error('Ação não encontrada.')
      if (!Number.isInteger(input.delta) || input.delta === 0) {
        throw new Error('Informe uma quantidade inteira diferente de zero.')
      }

      const movement: Movement = {
        id: createId('mov'),
        stockId: stock.id,
        ticker: stock.ticker,
        date: input.date,
        kind: input.delta > 0 ? 'entrada' : 'saida',
        quantityDelta: input.delta,
        previousQuantity: stock.quantity,
        newQuantity: stock.quantity + input.delta,
        note: input.note?.trim() ?? '',
        createdAt: new Date().toISOString(),
      }

      const replayed = replayStockMovements(stock, [...current.movements, movement])
      return {
        ...current,
        stocks: current.stocks.map((item) => (item.id === stock.id ? replayed.stock : item)),
        movements: replayed.movements,
      }
    })
  }, [commit])

  const addProvento = useCallback((input: ProventoInput) => {
    commit((current) => {
      const ticker = normalizeTicker(input.ticker)
      const stock = findActiveStockByTicker(current, ticker)
      const provento: Provento = {
        id: createId('prv'),
        stockId: stock?.id ?? null,
        companyName: input.companyName.trim() || stock?.name || ticker,
        ticker,
        type: input.type,
        valuePerShare: input.valuePerShare,
        announcementDate: input.announcementDate,
        comDate: input.comDate,
        exDate: input.exDate,
        paymentDate: input.paymentDate,
        source: 'manual',
        sourceKey: `manual|${duplicateKey({ ...input, ticker })}|${Date.now()}`,
        importedAt: new Date().toISOString(),
        notes: input.notes?.trim() ?? '',
      }

      const exists = current.proventos.some(
        (item) => duplicateKey(item) === duplicateKey(provento),
      )
      if (exists) throw new Error('Este provento já está cadastrado.')
      if (!provento.comDate) throw new Error('Informe a data com.')
      if (!(provento.valuePerShare > 0)) throw new Error('Informe o valor por ação.')

      return { ...current, proventos: [...current.proventos, provento] }
    })
  }, [commit])

  const updateProvento = useCallback((proventoId: string, input: ProventoInput) => {
    commit((current) => {
      const ticker = normalizeTicker(input.ticker)
      const stock = findActiveStockByTicker(current, ticker)
      const nextKey = duplicateKey({ ...input, ticker })
      const conflict = current.proventos.some(
        (item) => item.id !== proventoId && duplicateKey(item) === nextKey,
      )
      if (conflict) throw new Error('Já existe outro provento com os mesmos dados.')

      return {
        ...current,
        proventos: current.proventos.map((provento) =>
          provento.id === proventoId
            ? {
                ...provento,
                stockId: stock?.id ?? provento.stockId,
                companyName: input.companyName.trim() || stock?.name || ticker,
                ticker,
                type: input.type,
                valuePerShare: input.valuePerShare,
                announcementDate: input.announcementDate,
                comDate: input.comDate,
                exDate: input.exDate,
                paymentDate: input.paymentDate,
                notes: input.notes?.trim() ?? '',
              }
            : provento,
        ),
      }
    })
  }, [commit])

  const deleteProvento = useCallback((proventoId: string) => {
    commit((current) => ({
      ...current,
      proventos: current.proventos.filter((provento) => provento.id !== proventoId),
      receipts: current.receipts.filter((receipt) => receipt.proventoId !== proventoId),
    }))
  }, [commit])

  const confirmPayment = useCallback((receiptId: string, paidAt: ISODate, paidAmount?: number) => {
    commit((current) => markReceiptPaid(current, receiptId, paidAt, paidAmount))
  }, [commit])

  const undoPayment = useCallback((receiptId: string) => {
    commit((current) => unmarkReceiptPaid(current, receiptId))
  }, [commit])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    commit((current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }))
  }, [commit])

  const syncProventos = useCallback(async (ticker?: string) => {
    const snapshot = stateRef.current
    const startedAt = new Date().toISOString()
    const wanted = ticker ? normalizeTicker(ticker) : null
    const stocksToSync = wanted
      ? snapshot.stocks.filter((stock) => stock.ticker === wanted && !stock.archived)
      : snapshot.stocks
    if (wanted && stocksToSync.length === 0) {
      throw new Error(`O ativo ${wanted} não está na carteira.`)
    }
    const result = await importPortfolioProventos(stocksToSync, snapshot.settings)
    let imported = 0
    let skipped = 0

    commit((current) => {
      const existing = new Set(current.proventos.map((item) => duplicateKey(item)))
      const nextProventos = [...current.proventos]

      for (const item of result.items) {
        const key = duplicateKey(item)
        if (existing.has(key)) {
          skipped += 1
          continue
        }
        const stock = findActiveStockByTicker(current, item.ticker)
        nextProventos.push({
          id: createId('prv'),
          stockId: stock?.id ?? null,
          companyName: stock?.name || item.companyName,
          ticker: item.ticker,
          type: item.type,
          valuePerShare: item.valuePerShare,
          announcementDate: item.announcementDate,
          comDate: item.comDate,
          exDate: item.exDate,
          paymentDate: item.paymentDate,
          source: item.source,
          sourceKey: item.sourceKey,
          importedAt: new Date().toISOString(),
          notes: '',
        })
        existing.add(key)
        imported += 1
      }

      const stocks = current.stocks.map((stock) => {
        const apiName = result.companyNames[stock.ticker]
        if (!apiName || stock.name.trim()) return stock
        return { ...stock, name: apiName, kind: classifyAsset(stock.ticker, apiName) }
      })

      const nextReports = result.reports.map((report) => {
        if (report.status !== 'updated') return report
        const importedForTicker = nextProventos.filter(
          (item) => item.ticker === report.ticker && item.importedAt >= startedAt,
        ).length
        if (importedForTicker === 0) {
          return {
            ...report,
            status: 'unchanged' as const,
            message: `${report.ticker}: nenhum provento novo. Os anúncios já estavam cadastrados.`,
          }
        }
        return {
          ...report,
          message: `${report.ticker}: ${importedForTicker} novo(s) via ${report.source}.`,
        }
      })

      const messageParts = [
        `${imported} novo(s)`,
        `${skipped} já existente(s)`,
      ]
      if (result.errors.length > 0) {
        messageParts.push(`${result.errors.length} falha(s): ${result.errors.join(' | ')}`)
      }

      const reports = wanted
        ? [
            ...current.settings.lastSyncReports.filter((report) => report.ticker !== wanted),
            ...nextReports,
          ]
        : nextReports

      return {
        ...current,
        stocks,
        proventos: nextProventos,
        settings: {
          ...current.settings,
          lastSyncAt: new Date().toISOString(),
          lastSyncSource: result.source,
          lastSyncMessage: messageParts.join(' · '),
          lastSyncError: result.errors.length > 0 ? result.errors.join(' | ') : null,
          lastSyncReports: reports,
          lastSyncImported: imported,
          lastSyncSkipped: skipped,
          lastSyncConsulted: stocksToSync.filter((stock) => !stock.archived).map((stock) => stock.ticker),
        },
      }
    })

    if (result.errors.length > 0 && imported === 0 && skipped === 0) {
      throw new Error(result.errors.join(' | '))
    }

    const summary = `${imported} provento(s) importado(s), ${skipped} duplicado(s) ignorado(s).`
    if (result.errors.length > 0) {
      return `${summary} Algumas ações falharam: ${result.errors.join(' | ')}`
    }
    return summary
  }, [commit])

  const testConnections = useCallback(async () => {
    const checks = await testDataConnections(stateRef.current.settings)
    const status = checks
      .map((check) => `${check.source}: ${check.ok ? 'conectada' : check.message}`)
      .join(' · ')
    commit((current) => ({
      ...current,
      settings: {
        ...current.settings,
        lastConnectionCheckAt: new Date().toISOString(),
        lastConnectionStatus: status,
        lastSyncError: checks.some((check) => !check.ok)
          ? checks.filter((check) => !check.ok).map((check) => check.message).join(' | ')
          : current.settings.lastSyncError,
      },
    }))
    if (checks.every((check) => !check.ok)) {
      throw new Error(status)
    }
    return status
  }, [commit])

  const downloadBackup = useCallback(() => {
    const blob = new Blob([exportBackup(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `divitrack-backup-${todayISO()}.json`
    link.click()
    URL.revokeObjectURL(url)
  }, [state])

  const restoreBackup = useCallback((raw: string) => {
    const restored = parseBackup(raw)
    const next = persist(restored)
    stateRef.current = next
    setState(next)
    scheduleUpload(next)
  }, [scheduleUpload])

  const resetAll = useCallback(() => {
    clearCredentials()
    const next = persist(createEmptyState())
    stateRef.current = next
    setState(next)
    scheduleUpload(next)
  }, [scheduleUpload])

  const value = useMemo<AppStoreValue>(
    () => ({
      state,
      addStock,
      updateStock,
      updatePositionDate,
      archiveStock,
      changeQuantity,
      addProvento,
      updateProvento,
      deleteProvento,
      confirmPayment,
      undoPayment,
      updateSettings,
      syncProventos,
      testConnections,
      downloadBackup,
      restoreBackup,
      resetAll,
    }),
    [
      state,
      addStock,
      updateStock,
      updatePositionDate,
      archiveStock,
      changeQuantity,
      addProvento,
      updateProvento,
      deleteProvento,
      confirmPayment,
      undoPayment,
      updateSettings,
      syncProventos,
      testConnections,
      downloadBackup,
      restoreBackup,
      resetAll,
    ],
  )

  if (!hydrated) {
    return <div className="sync-boot">Carregando sua carteira...</div>
  }

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}
