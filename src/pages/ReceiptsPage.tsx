import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { PaymentTimeline } from '../components/PaymentTimeline'
import { ReceiptDetail } from '../components/ReceiptDetail'
import { SearchField } from '../components/SearchField'
import { StatusBadge } from '../components/StatusBadge'
import { TypeBadge } from '../components/TypeBadge'
import { useToast } from '../components/toast-context'
import { formatDateBR, formatDateTimeBR, todayISO, yearOf } from '../lib/dates'
import { SOURCE_LABEL } from '../lib/labels'
import {
  bucketTotal,
  receiptsForPeriod,
  splitReceiptBuckets,
  type ReceiptPeriod,
} from '../lib/income'
import { formatBRL, formatPerShare, formatPercent, formatQuantity } from '../lib/money'
import { hasEntitlement } from '../lib/metrics'
import { hasNoEntitlement, noEntitlementReason } from '../lib/entitlement'
import { receivedAmount } from '../lib/receipts'
import { useAppStore } from '../store/useAppStore'
import type { Receipt, ReceiptStatus } from '../types'

const PERIODS: Array<{ id: ReceiptPeriod; label: string }> = [
  { id: 'este-mes', label: 'Este mês' },
  { id: 'proximo-mes', label: 'Próximo mês' },
  { id: '3m', label: 'Próximos 3 meses' },
  { id: '6m', label: 'Próximos 6 meses' },
  { id: '12m', label: 'Próximos 12 meses' },
  { id: 'ano', label: 'Histórico anual' },
]

export function ReceiptsPage() {
  const { state, confirmPayment, undoPayment } = useAppStore()
  const { push } = useToast()
  const today = todayISO()
  const [period, setPeriod] = useState<ReceiptPeriod>('este-mes')
  const [year, setYear] = useState(yearOf(today))
  const [filter, setFilter] = useState<'todos' | ReceiptStatus>('todos')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Receipt | null>(null)
  const proventoById = useMemo(
    () => new Map(state.proventos.map((provento) => [provento.id, provento])),
    [state.proventos],
  )
  const selectedProvento = selected ? proventoById.get(selected.proventoId) : undefined

  const years = useMemo(() => {
    const values = new Set<number>([yearOf(today)])
    for (const receipt of state.receipts) {
      if (receipt.paymentDate) values.add(yearOf(receipt.paymentDate))
    }
    return [...values].sort((a, b) => b - a)
  }, [state.receipts, today])

  const periodReceipts = useMemo(
    () => receiptsForPeriod(state.receipts, period, today, year),
    [period, state.receipts, today, year],
  )
  const buckets = splitReceiptBuckets(periodReceipts.filter((receipt) => hasEntitlement(receipt)))
  const stockById = useMemo(() => new Map(state.stocks.map((stock) => [stock.id, stock])), [state.stocks])

  const nextDate = state.receipts
    .filter(
      (receipt) =>
        receipt.status !== 'pago' &&
        receipt.paymentDate &&
        receipt.paymentDate >= today &&
        hasEntitlement(receipt),
    )
    .sort((a, b) => (a.paymentDate ?? '').localeCompare(b.paymentDate ?? ''))[0]?.paymentDate ?? null

  const rows = useMemo(() => {
    const term = query.trim().toUpperCase()
    const list = filter === 'todos' ? periodReceipts : periodReceipts.filter((receipt) => receipt.status === filter)
    return [...list]
      .filter((receipt) => {
        if (!term) return true
        return receipt.ticker.includes(term) || receipt.companyName.toUpperCase().includes(term)
      })
      .sort((a, b) => (a.paymentDate ?? '9999').localeCompare(b.paymentDate ?? '9999'))
  }, [filter, periodReceipts, query])

  return (
    <section className="page">
      <PageHeader
        eyebrow="Caixa"
        title="Central de recebimentos"
        description="Pagamentos anunciados, direitos já calculados e valores efetivamente recebidos ficam separados. Previsões não são valores garantidos."
        meta={`Última atualização: ${formatDateTimeBR(state.settings.lastSyncAt)}${state.settings.lastSyncSource ? ` · Fonte: ${state.settings.lastSyncSource}` : ''}`}
        actions={
          <Link to="/calendario" className="btn btn-ghost">
            Abrir calendário
          </Link>
        }
      />

      <div className="toolbar">
        {PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={period === item.id ? 'chip active' : 'chip'}
            onClick={() => setPeriod(item.id)}
          >
            {item.label}
          </button>
        ))}
        {period === 'ano' ? (
          <label>
            Ano
            <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="metric-tiles five">
        <article className="metric-tile">
          <span>Previstos / anunciados</span>
          <strong>{formatBRL(bucketTotal(buckets.announced))}</strong>
        </article>
        <article className="metric-tile tone-purple">
          <span>Direitos calculados</span>
          <strong>{formatBRL(bucketTotal(buckets.entitled))}</strong>
        </article>
        <article className="metric-tile tone-positive">
          <span>Recebidos</span>
          <strong>{formatBRL(bucketTotal(buckets.received))}</strong>
        </article>
        <article className="metric-tile tone-cyan">
          <span>No período</span>
          <strong>{periodReceipts.length}</strong>
        </article>
        <article className="metric-tile tone-warning">
          <span>Próxima data</span>
          <strong>{formatDateBR(nextDate)}</strong>
        </article>
      </div>

      <PaymentTimeline
        receipts={[...rows]
          .sort((a, b) => {
            const aFuture = a.paymentDate && a.paymentDate >= today ? 0 : 1
            const bFuture = b.paymentDate && b.paymentDate >= today ? 0 : 1
            if (aFuture !== bFuture) return aFuture - bFuture
            return (a.paymentDate ?? '9999').localeCompare(b.paymentDate ?? '9999')
          })
          .slice(0, 8)}
      />

      <div className="toolbar">
        <SearchField value={query} onChange={setQuery} placeholder="Pesquisar por código ou empresa" />
        {(['todos', 'previsto', 'confirmado', 'pendente', 'pago'] as const).map((item) => (
          <button
            key={item}
            type="button"
            className={filter === item ? 'chip active' : 'chip'}
            onClick={() => setFilter(item)}
          >
            {item === 'todos' ? 'Todos' : item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Nenhum recebimento para mostrar"
          description="Cadastre ativos e importe os proventos. O valor a receber usa a quantidade na data com."
        />
      ) : (
        <div className="table-wrap panel">
          <DataTable>
            <thead>
              <tr>
                <th>Ativo</th>
                <th>Tipo</th>
                <th>Valor por ação</th>
                <th>Qtde elegível</th>
                <th>Bruto</th>
                <th>Imposto</th>
                <th>Líquido a receber</th>
                <th>Pagamento</th>
                <th>Fonte</th>
                <th>Situação</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((receipt) => {
                const source = proventoById.get(receipt.proventoId)?.source
                const stock = receipt.stockId ? stockById.get(receipt.stockId) : state.stocks.find((item) => item.ticker === receipt.ticker)
                const reason = noEntitlementReason(receipt, stock, state.movements)
                return (
                <tr key={receipt.id} className={reason ? 'no-entitlement' : undefined}>
                  <td>
                    <button type="button" className="linkish" onClick={() => setSelected(receipt)}>
                      <strong>{receipt.ticker}</strong>
                      <small>{receipt.companyName}</small>
                    </button>
                  </td>
                  <td>
                    <TypeBadge type={receipt.type} />
                  </td>
                  <td>{formatPerShare(receipt.valuePerShare)}</td>
                  <td>{formatQuantity(receipt.eligibleQuantity)}</td>
                  <td>{formatBRL(receipt.grossAmount)}</td>
                  <td>
                    {receipt.taxAmount > 0 ? `${formatBRL(receipt.taxAmount)} · ${formatPercent(receipt.taxRate)}` : 'Isento'}
                  </td>
                  <td className="money" title={reason || undefined}>
                    {reason ? 'Sem direito nesta data com' : formatBRL(receipt.status === 'pago' ? receivedAmount(receipt) : receipt.netAmount)}
                  </td>
                  <td>{formatDateBR(receipt.paymentDate)}</td>
                  <td>{source ? SOURCE_LABEL[source] : 'Não identificada'}</td>
                  <td>
                    <StatusBadge status={receipt.status} />
                  </td>
                  <td>
                    {receipt.status === 'pago' ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          undoPayment(receipt.id)
                          push('Confirmação desfeita.', 'info')
                        }}
                      >
                        Desfazer
                      </button>
                    ) : hasNoEntitlement(receipt) ? (
                      <span className="muted">Sem direito</span>
                    ) : (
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
                    )}
                  </td>
                </tr>
                )
              })}
            </tbody>
          </DataTable>
        </div>
      )}

      {selected ? (
        <Modal title={`${selected.ticker} · ${formatDateBR(selected.paymentDate)}`} onClose={() => setSelected(null)}>
          <ReceiptDetail
            receipt={selected}
            source={selectedProvento?.source}
            importedAt={selectedProvento?.importedAt}
            reason={noEntitlementReason(
              selected,
              selected.stockId ? stockById.get(selected.stockId) : state.stocks.find((item) => item.ticker === selected.ticker),
              state.movements,
            )}
            onConfirm={
              selected.status !== 'pago' && !hasNoEntitlement(selected)
                ? () => {
                    confirmPayment(selected.id, today)
                    push(`${selected.ticker} confirmado como recebido.`, 'success')
                    setSelected(null)
                  }
                : undefined
            }
          />
        </Modal>
      ) : null}
    </section>
  )
}
