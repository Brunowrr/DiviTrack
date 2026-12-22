import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SearchField } from '../components/SearchField'
import { StatusBadge } from '../components/StatusBadge'
import { TypeBadge } from '../components/TypeBadge'
import { formatDateBR, monthLabel, todayISO, yearOf } from '../lib/dates'
import { receiptsForMonth } from '../lib/metrics'
import { formatBRL, formatPerShare, formatQuantity } from '../lib/money'
import { receivedAmount } from '../lib/receipts'
import { useAppStore } from '../store/useAppStore'

export function HistoryPage() {
  const { state } = useAppStore()
  const today = todayISO()
  const [year, setYear] = useState(yearOf(today))
  const [month, setMonth] = useState(Number(today.slice(5, 7)))
  const [query, setQuery] = useState('')

  const years = useMemo(() => {
    const values = new Set<number>([yearOf(today)])
    for (const receipt of state.receipts) {
      if (receipt.paymentDate) values.add(yearOf(receipt.paymentDate))
    }
    return [...values].sort((a, b) => b - a)
  }, [state.receipts, today])

  const monthRows = receiptsForMonth(state, year, month)
  const rows = useMemo(() => {
    const term = query.trim().toUpperCase()
    if (!term) return monthRows
    return monthRows.filter(
      (receipt) => receipt.ticker.includes(term) || receipt.companyName.toUpperCase().includes(term),
    )
  }, [monthRows, query])
  const total = rows.reduce(
    (sum, receipt) => sum + (receipt.status === 'pago' ? receivedAmount(receipt) : receipt.netAmount),
    0,
  )
  const received = rows
    .filter((receipt) => receipt.status === 'pago')
    .reduce((sum, receipt) => sum + receivedAmount(receipt), 0)
  const pending = rows
    .filter((receipt) => receipt.status !== 'pago')
    .reduce((sum, receipt) => sum + receipt.netAmount, 0)

  return (
    <section className="page">
      <PageHeader
        eyebrow="Consulta"
        title="Histórico"
        description="A quantidade elegível da data com permanece mesmo depois de novas compras ou vendas."
        actions={
          <Link to="/calendario" className="btn btn-ghost">
            Abrir calendário
          </Link>
        }
      />

      <div className="metric-tiles three">
        <article className="metric-tile">
          <span>Total do período</span>
          <strong>{formatBRL(total)}</strong>
        </article>
        <article className="metric-tile tone-positive">
          <span>Recebido</span>
          <strong>{formatBRL(received)}</strong>
        </article>
        <article className="metric-tile tone-warning">
          <span>Ainda não recebido</span>
          <strong>{formatBRL(pending)}</strong>
        </article>
      </div>

      <div className="toolbar">
        <SearchField value={query} onChange={setQuery} placeholder="Pesquisar por código ou empresa" />
        <label>
          Mês
          <select value={month} onChange={(event) => setMonth(Number(event.target.value))}>
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {monthLabel(index + 1)}
              </option>
            ))}
          </select>
        </label>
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
        <div className="history-total">
          <span>Total do período</span>
          <strong>{formatBRL(total)}</strong>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Nenhum provento neste período"
          description="Selecione outro mês ou importe os anúncios das empresas da carteira."
        />
      ) : (
        <div className="table-wrap panel">
          <DataTable>
            <thead>
              <tr>
                <th>Empresa pagadora</th>
                <th>Tipo</th>
                <th>Valor por ação</th>
                <th>Quantidade elegível</th>
                <th>Valor total</th>
                <th>Data de pagamento</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((receipt) => (
                <tr key={receipt.id}>
                  <td>
                    <strong>{receipt.companyName}</strong>
                    <small>{receipt.ticker}</small>
                  </td>
                  <td>
                    <TypeBadge type={receipt.type} />
                  </td>
                  <td>{formatPerShare(receipt.valuePerShare)}</td>
                  <td>{formatQuantity(receipt.eligibleQuantity)}</td>
                  <td className="money">{formatBRL(receipt.status === 'pago' ? receivedAmount(receipt) : receipt.netAmount)}</td>
                  <td>{formatDateBR(receipt.paymentDate)}</td>
                  <td>
                    <StatusBadge status={receipt.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}
    </section>
  )
}
