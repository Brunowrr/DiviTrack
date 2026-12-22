import { useMemo, useState } from 'react'
import { LoaderCircle, RefreshCw, Unplug } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/toast-context'
import { assetKindLabel, assetKindOf } from '../lib/assets'
import { formatDateTimeBR } from '../lib/dates'
import { useAppStore } from '../store/useAppStore'

export function IntegrationsPage() {
  const { state, syncProventos, testConnections } = useAppStore()
  const { push } = useToast()
  const [syncing, setSyncing] = useState<string | 'all' | null>(null)
  const [testing, setTesting] = useState(false)
  const stocks = state.stocks.filter((stock) => !stock.archived)
  const reports = state.settings.lastSyncReports
  const failed = reports.filter((report) => report.status === 'failed')
  const consulted =
    state.settings.lastSyncConsulted.length > 0
      ? state.settings.lastSyncConsulted
      : state.settings.lastSyncReports.map((report) => report.ticker)

  const sourceLabel = useMemo(() => {
    if (state.settings.lastSyncSource) return state.settings.lastSyncSource
    return state.settings.brapiToken.trim()
      ? 'Brapi, com Dados B3 como alternativa'
      : 'Brapi para tickers de teste; Dados B3 para as demais ações e FIIs'
  }, [state.settings.brapiToken, state.settings.lastSyncSource])

  const connection = state.settings.lastConnectionStatus || 'Ainda não testada'
  const brapiOk = /Brapi:\s*conectada/i.test(connection)
  const b3Ok = /Dados B3:\s*conectada/i.test(connection)

  async function handleSync(ticker?: string) {
    setSyncing(ticker ?? 'all')
    try {
      const summary = await syncProventos(ticker)
      push(summary, 'success')
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível atualizar os proventos.', 'error')
    } finally {
      setSyncing(null)
    }
  }

  async function handleTest() {
    setTesting(true)
    try {
      const status = await testConnections()
      push(status, 'success')
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível testar as conexões.', 'error')
    } finally {
      setTesting(false)
    }
  }

  return (
    <section className="page">
      <PageHeader
        eyebrow="Integrações"
        title="Saúde das APIs"
        description="Ações e FIIs usam rotas diferentes. Se a fonte principal falhar, a alternativa é consultada. Nenhum provento é inventado."
        actions={
          <div className="card-actions">
            <button type="button" className="btn btn-ghost" onClick={handleTest} disabled={testing || Boolean(syncing)}>
              {testing ? <LoaderCircle size={16} className="spin" /> : <Unplug size={16} />}
              {testing ? 'Testando...' : 'Testar conexão'}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => handleSync()} disabled={Boolean(syncing) || testing}>
              {syncing === 'all' ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} className={syncing ? 'spin' : undefined} />}
              {syncing === 'all' ? 'Atualizando...' : 'Atualizar todos'}
            </button>
          </div>
        }
      />

      <div className="api-grid">
        <article className={`api-card ${brapiOk ? 'online' : ''}`}>
          <span className={`pulse-dot ${brapiOk ? 'on' : ''}`} />
          <div>
            <p className="eyebrow">Fonte principal</p>
            <h2>Brapi</h2>
            <p className="muted">{brapiOk ? 'Conectada' : connection === 'Ainda não testada' ? 'Ainda não testada' : 'Sem confirmação recente'}</p>
          </div>
        </article>
        <article className={`api-card ${b3Ok ? 'online' : ''}`}>
          <span className={`pulse-dot ${b3Ok ? 'on' : ''}`} />
          <div>
            <p className="eyebrow">Alternativa</p>
            <h2>Dados B3</h2>
            <p className="muted">{b3Ok ? 'Conectada' : connection === 'Ainda não testada' ? 'Ainda não testada' : 'Sem confirmação recente'}</p>
          </div>
        </article>
      </div>

      <div className="metric-tiles">
        <article className="metric-tile">
          <span>Fonte usada</span>
          <strong>{sourceLabel}</strong>
        </article>
        <article className="metric-tile tone-cyan">
          <span>Última atualização</span>
          <strong>{formatDateTimeBR(state.settings.lastSyncAt)}</strong>
        </article>
        <article className="metric-tile">
          <span>Consultados</span>
          <strong>{consulted.length}</strong>
        </article>
        <article className={`metric-tile ${failed.length > 0 ? 'tone-purple' : 'tone-positive'}`}>
          <span>Com erro</span>
          <strong>{failed.length}</strong>
        </article>
        <article className="metric-tile tone-positive">
          <span>Novos</span>
          <strong>{state.settings.lastSyncImported}</strong>
        </article>
        <article className="metric-tile tone-cyan">
          <span>Duplicatas</span>
          <strong>{state.settings.lastSyncSkipped}</strong>
        </article>
      </div>

      {state.settings.lastSyncError ? <div className="alert">{state.settings.lastSyncError}</div> : null}

      <div className="api-asset-list">
        {stocks.map((stock) => {
          const report = reports.find((item) => item.ticker === stock.ticker)
          const failedAsset = report?.status === 'failed'
          return (
            <article key={stock.id} className={`api-asset ${failedAsset ? 'failed' : ''} ${syncing === stock.ticker ? 'syncing' : ''}`}>
              <div>
                <p className="ticker">{stock.ticker}</p>
                <strong>{stock.name}</strong>
                <small>{assetKindLabel(assetKindOf(stock))}</small>
              </div>
              <p className="muted">{report?.message || 'Ainda não consultado nesta atualização.'}</p>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={Boolean(syncing) || testing}
                onClick={() => handleSync(stock.ticker)}
              >
                {syncing === stock.ticker ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />}
                Atualizar
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}
