import { useState } from 'react'
import { GoalChart, MonthlyBarChart } from '../components/Charts'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { useToast } from '../components/toast-context'
import { todayISO, yearOf } from '../lib/dates'
import { goalProgress, monthlyGoalSeries } from '../lib/income'
import { dashboardMetrics, monthlyReceivedSeries } from '../lib/metrics'
import { formatBRL } from '../lib/money'
import { useAppStore } from '../store/useAppStore'

const PRESETS = [100, 500, 1000, 2000]

export function GoalsPage() {
  const { state, updateSettings } = useAppStore()
  const { push } = useToast()
  const today = todayISO()
  const year = yearOf(today)
  const metrics = dashboardMetrics(state, today)
  const progress = goalProgress(metrics.receivedThisMonth, state.settings.monthlyGoal)
  const series = monthlyGoalSeries(state, year, state.settings.monthlyGoal)
  const monthly = monthlyReceivedSeries(state, year)
  const [draft, setDraft] = useState(state.settings.monthlyGoal ? String(state.settings.monthlyGoal) : '')

  function saveGoal(value: number | null) {
    updateSettings({ monthlyGoal: value })
    setDraft(value ? String(value) : '')
    push(value ? `Meta mensal definida em ${formatBRL(value)}.` : 'Meta mensal removida.', 'success')
  }

  return (
    <section className="page">
      <PageHeader
        eyebrow="Acompanhamento"
        title="Metas de renda passiva"
        description="A meta acompanha os recebimentos já confirmados. Ela não garante pagamentos futuros."
      />

      <article className="panel goal-hero">
        <div className="panel-head">
          <div>
            <h2>Meta mensal</h2>
            <p className="muted">O progresso usa somente o que já foi recebido neste mês.</p>
          </div>
          <strong className="goal-percent">{progress.goal ? `${Math.round(progress.ratio * 100)}%` : '—'}</strong>
        </div>
        <div className="toolbar">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={state.settings.monthlyGoal === preset ? 'chip active' : 'chip'}
              onClick={() => saveGoal(preset)}
            >
              {formatBRL(preset)}
            </button>
          ))}
        </div>
        <form
          className="goal-form"
          onSubmit={(event) => {
            event.preventDefault()
            const value = Number(draft.replace(',', '.'))
            if (!(value > 0)) {
              push('Informe uma meta maior que zero.', 'error')
              return
            }
            saveGoal(value)
          }}
        >
          <label>
            Outro valor
            <input inputMode="decimal" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ex.: 750" />
          </label>
          <button type="submit" className="btn btn-primary">
            Salvar meta
          </button>
          {state.settings.monthlyGoal ? (
            <button type="button" className="btn btn-ghost" onClick={() => saveGoal(null)}>
              Remover meta
            </button>
          ) : null}
        </form>
        <div className="goal-meter" aria-hidden="true">
          <span style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
        </div>
        <p className="muted">
          {progress.goal
            ? `${formatBRL(progress.received)} recebidos de ${formatBRL(progress.goal)}. Faltam ${formatBRL(progress.remaining)}.`
            : 'Nenhuma meta mensal definida.'}
        </p>
      </article>

      <div className="stats-grid four">
        <StatCard
          label="Recebido neste mês"
          value={formatBRL(metrics.receivedThisMonth)}
          hint="Somente pagamentos confirmados"
          tone="positive"
        />
        <StatCard
          label="Meta mensal"
          value={progress.goal ? formatBRL(progress.goal) : 'Não definida'}
          tone="petroleum"
        />
        <StatCard
          label="Falta para a meta"
          value={progress.goal ? formatBRL(progress.remaining) : '—'}
          tone="cyan"
        />
        <StatCard
          label="Previsto ainda não recebido"
          value={formatBRL(metrics.expectedTotal)}
          hint={`Neste mês: ${formatBRL(metrics.expectedThisMonth)}`}
          tone="purple"
        />
      </div>

      <div className="charts-grid">
        <article className="panel">
          <h2>Evolução da renda recebida em {year}</h2>
          <p className="muted">Somente pagamentos confirmados. Previsões não entram neste gráfico.</p>
          <MonthlyBarChart data={monthly} />
        </article>
        <article className="panel">
          <h2>Recebido e meta em {year}</h2>
          <p className="muted">As barras mostram apenas valores confirmados. A linha da meta é uma referência de acompanhamento.</p>
          <GoalChart data={series} />
        </article>
      </div>
    </section>
  )
}
