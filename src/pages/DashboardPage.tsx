import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, LoaderCircle, RefreshCw } from 'lucide-react'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { AllocationChart, EvolutionLineChart, MonthlyBarChart } from '../components/Charts'
import { EmptyState } from '../components/EmptyState'
import { StatusBadge } from '../components/StatusBadge'
import { TypeBadge } from '../components/TypeBadge'
import { classifyAsset } from '../lib/assets'
import { formatDateBR, formatDateTimeBR, monthKey, todayISO, yearOf } from '../lib/dates'
import { SOURCE_LABEL } from '../lib/labels'
import {
  cumulativeReceivedSeries,
  dashboardMetrics,
  hasEntitlement,
  monthlyReceivedSeries,
} from '../lib/metrics'
import { goalProgress } from '../lib/income'
import { formatBRL, formatPerShare } from '../lib/money'
import { receivedAmount } from '../lib/receipts'
import { useToast } from '../components/toast-context'
import { useAppStore } from '../store/useAppStore'

function greetingForHour(hour: number) {
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function currentHour() {
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      hour12: false,
    }).format(new Date()),
  )
}

function previousMonthKey(today: string) {
  const [year, month] = today.split('-').map(Number)
  const date = new Date(year, month - 2, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function DashboardPage() {
  const { state, syncProventos, confirmPayment } = useAppStore()
  const { push } = useToast()
  const [syncing, setSyncing] = useState(false)
  const today = todayISO()
  const year = yearOf(today)
  const metrics = dashboardMetrics(state, today)
  const monthly = monthlyReceivedSeries(state, year)
  const evolution = cumulativeReceivedSeries(state, year)
  const failedAssets = state.settings.lastSyncReports.filter((report) => report.status === 'failed')
  const proventoById = new Map(state.proventos.map((provento) => [provento.id, provento]))
  const stockByTicker = new Map(state.stocks.map((stock) => [stock.ticker, stock]))
  const previousReceived = state.receipts
    .filter((receipt) => {
      if (receipt.status !== 'pago') return false
      const date = receipt.paidAt ?? receipt.paymentDate
      return Boolean(date && monthKey(date) === previousMonthKey(today))
    })
    .reduce((sum, receipt) => sum + receivedAmount(receipt), 0)
  const evolutionDelta = metrics.receivedThisMonth - previousReceived
  const upcoming = state.receipts
    .filter((receipt) => receipt.status !== 'pago' && hasEntitlement(receipt))
    .sort((a, b) => {
      const aFuture = a.paymentDate && a.paymentDate >= today ? 0 : 1
      const bFuture = b.paymentDate && b.paymentDate >= today ? 0 : 1
      if (aFuture !== bFuture) return aFuture - bFuture
      return (a.paymentDate ?? '9999').localeCompare(b.paymentDate ?? '9999')
    })
    .slice(0, 6)

  async function handleSync() {
    setSyncing(true)
    try {
      const message = await syncProventos()
      push(message, 'success')
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível atualizar os proventos.', 'error')
    } finally {
      setSyncing(false)
    }
  }

  const allocation = state.receipts.reduce(
    (acc, receipt) => {
      if (receipt.status !== 'pago' || !hasEntitlement(receipt)) return acc
      const date = receipt.paidAt ?? receipt.paymentDate
      if (!date || yearOf(date) !== year) return acc
      const stock = stockByTicker.get(receipt.ticker)
      const kind = stock ? (stock.kind ?? classifyAsset(stock.ticker, stock.name)) : classifyAsset(receipt.ticker, receipt.companyName)
      const amount = receivedAmount(receipt)
      if (kind === 'fii') acc.fii += amount
      else acc.acao += amount
      return acc
    },
    { acao: 0, fii: 0 },
  )

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <p className="greeting">{greetingForHour(currentHour())}</p>
          <h1>Renda passiva</h1>
        </div>
        <Link to="/carteira" className="btn btn-primary">
          Cadastrar ativo
        </Link>
      </header>

      <div className="status-bar">
        <span>
          Atualizado {formatDateTimeBR(state.settings.lastSyncAt)}
          {state.settings.lastSyncSource ? ` · ${state.settings.lastSyncSource}` : ''}
        </span>
        <span className={failedAssets.length > 0 ? 'status-warn' : 'status-ok'}>
          {failedAssets.length === 0
            ? 'Nenhuma falha'
            : `Falha: ${failedAssets.map((report) => report.ticker).join(', ')}`}
        </span>
        <button type="button" className="btn btn-primary" onClick={handleSync} disabled={syncing}>
          {syncing ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />}
          {syncing ? 'Atualizando...' : 'Atualizar'}
        </button>
      </div>

      <div className="income-board">
        <article className="hero-card compact-hero">
          <p className="eyebrow">Recebido no mês</p>
          <strong className="hero-value">
            <AnimatedMoney value={metrics.receivedThisMonth} />
          </strong>
          <p className="muted">
            Recebido no ano {formatBRL(metrics.receivedThisYear)}
            {metrics.nextPayment
              ? ` · Próximo ${metrics.nextPayment.ticker} ${formatDateBR(metrics.nextPayment.paymentDate)}`
              : ''}
          </p>
          <p className={evolutionDelta >= 0 ? 'positive' : 'negative'}>
            {evolutionDelta === 0
              ? 'Recebido no mês igual ao anterior'
              : `${evolutionDelta > 0 ? '+' : ''}${formatBRL(evolutionDelta)} vs mês anterior`}
          </p>
        </article>
        <div className="metric-tiles two">
          <article className="metric-tile tone-cyan">
            <span>Recebido no ano</span>
            <strong>{formatBRL(metrics.receivedThisYear)}</strong>
          </article>
          <article className="metric-tile tone-purple">
            <span>Proventos previstos</span>
            <strong>{formatBRL(metrics.expectedTotal)}</strong>
          </article>
          <article className="metric-tile tone-warning">
            <span>Pendente</span>
            <strong>{formatBRL(metrics.pendingTotal)}</strong>
          </article>
          <article className="metric-tile">
            <span>Carteira</span>
            <strong>
              {metrics.stockCount} ativos · {metrics.shareCount.toLocaleString('pt-BR')}
            </strong>
          </article>
        </div>
      </div>

      {state.settings.monthlyGoal ? (
        <article className="panel compact-goal">
          <div className="panel-head">
            <h2>Meta mensal</h2>
            <Link to="/metas">Ver metas</Link>
          </div>
          <div className="goal-meter" aria-hidden="true">
            <span style={{ width: `${Math.round(goalProgress(metrics.receivedThisMonth, state.settings.monthlyGoal).ratio * 100)}%` }} />
          </div>
          <p className="muted">
            {formatBRL(metrics.receivedThisMonth)} de {formatBRL(state.settings.monthlyGoal)}
          </p>
        </article>
      ) : null}

      {state.stocks.filter((stock) => !stock.archived).length === 0 ? (
        <EmptyState
          title="Sua carteira ainda está vazia"
          description="Cadastre a empresa, o código e a quantidade. O DiviTrack calcula os proventos pela data com."
          action={
            <Link to="/carteira" className="btn btn-primary">
              Abrir Minha Carteira
            </Link>
          }
        />
      ) : (
        <>
          <div className="charts-grid">
            <article className="panel">
              <h2>Evolução dos recebimentos</h2>
              <p className="muted">Somente valores confirmados em {year}.</p>
              <MonthlyBarChart data={monthly} />
            </article>
            <article className="panel">
              <h2>Acumulado no ano</h2>
              <p className="muted">Recebimentos confirmados ao longo de {year}.</p>
              <EvolutionLineChart data={evolution} />
            </article>
          </div>

          <div className="split-grid">
            <article className="panel">
              <h2>Distribuição entre ações e FIIs</h2>
              <p className="muted">Recebimentos confirmados em {year}, separados pelo tipo do ativo.</p>
              <AllocationChart
                data={[
                  { name: 'Ações', value: allocation.acao, color: 'var(--cyan)' },
                  { name: 'FIIs', value: allocation.fii, color: 'var(--purple)' },
                ]}
              />
            </article>
            <article className="panel">
              <div className="panel-head">
                <h2>Próximos pagamentos</h2>
                <Link to="/recebimentos">
                  Ver todos <ArrowUpRight size={14} />
                </Link>
              </div>
              {upcoming.length === 0 ? (
                <p className="muted">Nenhum provento pendente. Importe ou cadastre anúncios em Proventos.</p>
              ) : (
                <div className="upcoming-list">
                  {upcoming.map((receipt) => {
                    const source = proventoById.get(receipt.proventoId)?.source
                    return (
                      <div key={receipt.id} className="upcoming-item">
                        <div>
                          <p className="ticker">{receipt.ticker}</p>
                          <strong>{receipt.companyName}</strong>
                          <small>
                            {formatPerShare(receipt.valuePerShare)}
                            {source ? ` · ${SOURCE_LABEL[source]}` : ''}
                          </small>
                        </div>
                        <TypeBadge type={receipt.type} />
                        <span className="money">{formatBRL(receipt.netAmount)}</span>
                        <div>
                          <small>{formatDateBR(receipt.paymentDate)}</small>
                          <StatusBadge status={receipt.status} />
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => {
                              confirmPayment(receipt.id, today)
                              push(`${receipt.ticker} confirmado como recebido.`, 'success')
                            }}
                          >
                            Confirmar
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </article>
          </div>
        </>
      )}
    </section>
  )
}
