import { useMemo, useState, type FormEvent } from 'react'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DataTable } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { SearchField } from '../components/SearchField'
import { Skeleton } from '../components/Skeleton'
import { TypeBadge } from '../components/TypeBadge'
import { useToast } from '../components/toast-context'
import { formatDateBR, formatDateTimeBR } from '../lib/dates'
import { SOURCE_LABEL } from '../lib/labels'
import { formatPerShare } from '../lib/money'
import { useAppStore } from '../store/useAppStore'
import type { Provento, ProventoType } from '../types'

const emptyForm = {
  ticker: '',
  companyName: '',
  type: 'dividendo' as ProventoType,
  valuePerShare: '',
  announcementDate: '',
  comDate: '',
  exDate: '',
  paymentDate: '',
  notes: '',
}

export function ProventosPage() {
  const { state, addProvento, updateProvento, deleteProvento, syncProventos } = useAppStore()
  const { push } = useToast()
  const stocks = state.stocks.filter((stock) => !stock.archived)
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState<Provento | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [removing, setRemoving] = useState<Provento | null>(null)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')
  const [tickerFilter, setTickerFilter] = useState('todos')
  const [typeFilter, setTypeFilter] = useState<'todos' | ProventoType>('todos')
  const [query, setQuery] = useState('')

  const typeCounts = useMemo(() => {
    return state.proventos.reduce(
      (acc, provento) => {
        acc[provento.type] += 1
        return acc
      },
      { dividendo: 0, jcp: 0, rendimento: 0 },
    )
  }, [state.proventos])

  const rows = useMemo(() => {
    const term = query.trim().toUpperCase()
    return [...state.proventos]
      .filter((provento) => tickerFilter === 'todos' || provento.ticker === tickerFilter)
      .filter((provento) => typeFilter === 'todos' || provento.type === typeFilter)
      .filter((provento) => {
        if (!term) return true
        return provento.ticker.includes(term) || provento.companyName.toUpperCase().includes(term)
      })
      .sort((a, b) => {
        const dateA = a.paymentDate ?? a.comDate
        const dateB = b.paymentDate ?? b.comDate
        return dateB.localeCompare(dateA)
      })
  }, [query, state.proventos, tickerFilter, typeFilter])

  function openCreate() {
    const first = stocks[0]
    setEditing(null)
    setForm({
      ...emptyForm,
      ticker: first?.ticker ?? '',
      companyName: first?.name ?? '',
    })
    setShowForm(true)
    setError('')
  }

  function openEdit(provento: Provento) {
    setEditing(provento)
    setForm({
      ticker: provento.ticker,
      companyName: provento.companyName,
      type: provento.type,
      valuePerShare: String(provento.valuePerShare),
      announcementDate: provento.announcementDate ?? '',
      comDate: provento.comDate,
      exDate: provento.exDate ?? '',
      paymentDate: provento.paymentDate ?? '',
      notes: provento.notes,
    })
    setShowForm(true)
    setError('')
  }

  function handleTicker(ticker: string) {
    const stock = stocks.find((item) => item.ticker === ticker)
    setForm((current) => ({
      ...current,
      ticker,
      companyName: stock?.name ?? current.companyName,
    }))
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const payload = {
      ticker: form.ticker,
      companyName: form.companyName,
      type: form.type,
      valuePerShare: Number(form.valuePerShare.replace(',', '.')),
      announcementDate: form.announcementDate || null,
      comDate: form.comDate,
      exDate: form.exDate || null,
      paymentDate: form.paymentDate || null,
      notes: form.notes,
    }
    try {
      if (editing) updateProvento(editing.id, payload)
      else addProvento(payload)
      push(editing ? 'Provento atualizado.' : 'Provento cadastrado.', 'success')
      setShowForm(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível salvar o provento.'
      setError(message)
      push(message, 'error')
    }
  }

  async function handleSync() {
    setSyncing(true)
    setSyncMessage('')
    setError('')
    try {
      const message = await syncProventos()
      setSyncMessage(message)
      push(message, 'success')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível atualizar os proventos.'
      setError(message)
      push(message, 'error')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <section className="page">
      <PageHeader
        eyebrow="Anúncios"
        title="Proventos"
        description="Dividendos, JCP e rendimentos anunciados pelas empresas da carteira."
        meta={`Última atualização: ${formatDateTimeBR(state.settings.lastSyncAt)}${state.settings.lastSyncSource ? ` · Fonte: ${state.settings.lastSyncSource}` : ''}`}
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={handleSync} disabled={syncing || stocks.length === 0}>
              {syncing ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />}
              {syncing ? 'Atualizando...' : 'Atualizar da API'}
            </button>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              Cadastrar manualmente
            </button>
          </>
        }
      />

      {error ? <div className="alert">{error}</div> : null}
      {syncMessage ? <div className="success">{syncMessage}</div> : null}
      {state.settings.lastSyncError && !error ? <div className="alert">{state.settings.lastSyncError}</div> : null}
      {state.settings.lastSyncMessage ? <p className="muted">{state.settings.lastSyncMessage}</p> : null}
      {state.settings.lastSyncReports.length > 0 ? (
        <details className="panel compact-details">
          <summary>Última consulta por ativo</summary>
          <ul className="report-list">
            {state.settings.lastSyncReports.map((report) => (
              <li key={report.ticker} className={`report-${report.status}`}>
                <strong>{report.ticker}</strong>
                <span>{report.message}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {syncing ? (
        <div className="sync-banner">
          <LoaderCircle size={16} className="spin" />
          Consultando as fontes de dados. Os valores só entram se a API devolver o anúncio.
        </div>
      ) : null}

      {state.proventos.length > 0 ? (
        <div className="metric-tiles three">
          <article className="metric-tile tone-positive">
            <span>Dividendos</span>
            <strong>{typeCounts.dividendo}</strong>
          </article>
          <article className="metric-tile">
            <span>JCP</span>
            <strong>{typeCounts.jcp}</strong>
          </article>
          <article className="metric-tile tone-purple">
            <span>Rendimentos de FIIs</span>
            <strong>{typeCounts.rendimento}</strong>
          </article>
        </div>
      ) : null}

      {state.proventos.length > 0 ? (
        <div className="toolbar">
          <SearchField value={query} onChange={setQuery} placeholder="Pesquisar por código ou empresa" />
          <button type="button" className={tickerFilter === 'todos' ? 'chip active' : 'chip'} onClick={() => setTickerFilter('todos')}>
            Todos
          </button>
          {stocks.map((stock) => (
            <button
              key={stock.id}
              type="button"
              className={tickerFilter === stock.ticker ? 'chip active' : 'chip'}
              onClick={() => setTickerFilter(stock.ticker)}
            >
              {stock.ticker}
            </button>
          ))}
          {(['todos', 'dividendo', 'jcp', 'rendimento'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={typeFilter === item ? 'chip active' : 'chip'}
              onClick={() => setTypeFilter(item)}
            >
              {item === 'todos' ? 'Todos os tipos' : item === 'jcp' ? 'JCP' : item === 'dividendo' ? 'Dividendo' : 'Rendimento'}
            </button>
          ))}
        </div>
      ) : null}

      {syncing ? (
        <div className="panel">
          <Skeleton height={18} width={180} />
          <div style={{ height: 12 }} />
          <Skeleton height={180} />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={state.proventos.length === 0 ? 'Nenhum provento registrado' : 'Nenhum provento neste filtro'}
          description="Importe os anúncios das ações da carteira ou cadastre manualmente valor por ação, data com e data de pagamento."
        />
      ) : (
        <div className="table-wrap panel">
          <DataTable>
            <thead>
              <tr>
                <th>Empresa</th>
                <th>Código</th>
                <th>Tipo</th>
                <th>Valor por ação</th>
                <th>Anúncio</th>
                <th>Data com</th>
                <th>Data ex</th>
                <th>Pagamento</th>
                <th>Fonte</th>
                <th>Atualizado em</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((provento) => (
                <tr key={provento.id}>
                  <td>{provento.companyName}</td>
                  <td className="ticker">{provento.ticker}</td>
                  <td>
                    <TypeBadge type={provento.type} />
                  </td>
                  <td className="money">{formatPerShare(provento.valuePerShare)}</td>
                  <td>{formatDateBR(provento.announcementDate)}</td>
                  <td>{formatDateBR(provento.comDate)}</td>
                  <td>{formatDateBR(provento.exDate)}</td>
                  <td>{formatDateBR(provento.paymentDate)}</td>
                  <td>{SOURCE_LABEL[provento.source]}</td>
                  <td>{formatDateTimeBR(provento.importedAt)}</td>
                  <td className="row-actions">
                    <button type="button" className="btn btn-ghost" onClick={() => openEdit(provento)}>
                      Editar
                    </button>
                    <button type="button" className="btn btn-danger-ghost" onClick={() => setRemoving(provento)}>
                      Excluir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}

      {showForm ? (
        <Modal title={editing ? 'Editar provento' : 'Cadastrar provento'} onClose={() => setShowForm(false)}>
          <form className="form" onSubmit={handleSubmit}>
            <label>
              Código da ação
              <input list="tickers" value={form.ticker} onChange={(event) => handleTicker(event.target.value.toUpperCase())} required />
              <datalist id="tickers">
                {stocks.map((stock) => (
                  <option key={stock.id} value={stock.ticker} />
                ))}
              </datalist>
            </label>
            <label>
              Empresa
              <input value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} required />
            </label>
            <label>
              Tipo
              <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as ProventoType })}>
                <option value="dividendo">Dividendo</option>
                <option value="jcp">JCP</option>
                <option value="rendimento">Rendimento</option>
              </select>
            </label>
            <label>
              Valor por ação
              <input value={form.valuePerShare} onChange={(event) => setForm({ ...form, valuePerShare: event.target.value })} required />
            </label>
            <label>
              Data de anúncio
              <input type="date" value={form.announcementDate} onChange={(event) => setForm({ ...form, announcementDate: event.target.value })} />
            </label>
            <label>
              Data com
              <input type="date" value={form.comDate} onChange={(event) => setForm({ ...form, comDate: event.target.value })} required />
            </label>
            <label>
              Data ex
              <input type="date" value={form.exDate} onChange={(event) => setForm({ ...form, exDate: event.target.value })} />
            </label>
            <label>
              Data de pagamento
              <input type="date" value={form.paymentDate} onChange={(event) => setForm({ ...form, paymentDate: event.target.value })} />
            </label>
            {error ? <div className="alert">{error}</div> : null}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {removing ? (
        <ConfirmDialog
          title="Excluir provento"
          message={`Excluir o provento de ${removing.ticker}? O recebimento correspondente também será removido.`}
          confirmLabel="Excluir"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            deleteProvento(removing.id)
            push('Provento excluído.', 'success')
            setRemoving(null)
          }}
        />
      ) : null}
    </section>
  )
}
