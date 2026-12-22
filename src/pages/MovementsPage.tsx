import { useMemo, useState } from 'react'
import { DataTable } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SearchField } from '../components/SearchField'
import { formatDateBR } from '../lib/dates'
import { formatQuantity } from '../lib/money'
import { movementRows } from '../lib/movementsView'
import { useAppStore } from '../store/useAppStore'

export function MovementsPage() {
  const { state } = useAppStore()
  const [query, setQuery] = useState('')
  const [tickerFilter, setTickerFilter] = useState('todos')
  const allRows = useMemo(() => movementRows(state), [state])
  const tickers = useMemo(() => [...new Set(allRows.map((row) => row.ticker))], [allRows])
  const rows = useMemo(() => {
    const term = query.trim().toUpperCase()
    return allRows.filter((row) => {
      if (tickerFilter !== 'todos' && row.ticker !== tickerFilter) return false
      if (!term) return true
      return row.ticker.includes(term) || row.name.toUpperCase().includes(term)
    })
  }, [allRows, query, tickerFilter])
  const added = rows.reduce((sum, row) => sum + row.added, 0)
  const removed = rows.reduce((sum, row) => sum + row.removed, 0)

  return (
    <section className="page">
      <PageHeader
        eyebrow="Carteira"
        title="Movimentações"
        description="Cada alteração de quantidade fica registrada. Direitos da data com não mudam com compras ou vendas futuras."
      />

      <div className="metric-tiles">
        <article className="metric-tile">
          <span>Registros</span>
          <strong>{rows.length}</strong>
        </article>
        <article className="metric-tile tone-positive">
          <span>Entradas</span>
          <strong>{formatQuantity(added)}</strong>
        </article>
        <article className="metric-tile tone-purple">
          <span>Saídas</span>
          <strong>{formatQuantity(removed)}</strong>
        </article>
      </div>

      <div className="toolbar">
        <SearchField value={query} onChange={setQuery} placeholder="Pesquisar por código ou nome" />
        <button type="button" className={tickerFilter === 'todos' ? 'chip active' : 'chip'} onClick={() => setTickerFilter('todos')}>
          Todos
        </button>
        {tickers.map((ticker) => (
          <button
            key={ticker}
            type="button"
            className={tickerFilter === ticker ? 'chip active' : 'chip'}
            onClick={() => setTickerFilter(ticker)}
          >
            {ticker}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Nenhuma movimentação registrada"
          description="Cadastre um ativo ou atualize a quantidade para começar o histórico."
        />
      ) : (
        <div className="table-wrap panel">
          <DataTable>
            <thead>
              <tr>
                <th>Ativo</th>
                <th>Data</th>
                <th>Entrada</th>
                <th>Saída</th>
                <th>Saldo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.ticker}</strong>
                    <small>
                      {row.name} · {row.kindLabel}
                    </small>
                  </td>
                  <td>{formatDateBR(row.date)}</td>
                  <td className={row.added > 0 ? 'positive' : undefined}>{row.added > 0 ? `+${formatQuantity(row.added)}` : '—'}</td>
                  <td className={row.removed > 0 ? 'negative' : undefined}>{row.removed > 0 ? `-${formatQuantity(row.removed)}` : '—'}</td>
                  <td>{formatQuantity(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}
    </section>
  )
}
