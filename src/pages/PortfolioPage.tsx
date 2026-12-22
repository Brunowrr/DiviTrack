import { useMemo, useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DataTable } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { StockFlipCard } from '../components/StockFlipCard'
import { TickerAutocomplete } from '../components/TickerAutocomplete'
import { useToast } from '../components/toast-context'
import { assetKindLabel, assetKindOf, classifyAsset } from '../lib/assets'
import { formatDateBR, todayISO } from '../lib/dates'
import { stockExpectedLabel, positionStartDate } from '../lib/entitlement'
import { MOVEMENT_KIND_LABEL } from '../lib/labels'
import { formatBRL, formatQuantity, parseShareQuantity } from '../lib/money'
import { hasEntitlement } from '../lib/metrics'
import { receivedAmount } from '../lib/receipts'
import { useAppStore } from '../store/useAppStore'
import type { AssetKind, Stock } from '../types'

export function PortfolioPage() {
  const { state, addStock, updateStock, updatePositionDate, archiveStock, changeQuantity, syncProventos } = useAppStore()
  const [saving, setSaving] = useState(false)
  const { push } = useToast()
  const stocks = state.stocks.filter((stock) => !stock.archived)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Stock | null>(null)
  const [historyStock, setHistoryStock] = useState<Stock | null>(null)
  const [adjust, setAdjust] = useState<{ stock: Stock; mode: 'in' | 'out' } | null>(null)
  const [removing, setRemoving] = useState<Stock | null>(null)
  const [pulseId, setPulseId] = useState<string | null>(null)
  const [flippedId, setFlippedId] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [ticker, setTicker] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [positionDate, setPositionDate] = useState(todayISO())
  const [delta, setDelta] = useState('1')
  const [moveDate, setMoveDate] = useState(todayISO())

  const payoutsByTicker = useMemo(() => {
    const map = new Map<string, { count: number; entitled: number; received: number; expected: number; expectedLabel: string }>()
    for (const provento of state.proventos) {
      const current = map.get(provento.ticker) ?? { count: 0, entitled: 0, received: 0, expected: 0, expectedLabel: '' }
      current.count += 1
      map.set(provento.ticker, current)
    }
    for (const receipt of state.receipts) {
      if (!hasEntitlement(receipt)) continue
      const current = map.get(receipt.ticker) ?? { count: 0, entitled: 0, received: 0, expected: 0, expectedLabel: '' }
      current.entitled += 1
      if (receipt.status === 'pago') current.received += receivedAmount(receipt)
      else current.expected += receipt.netAmount
      map.set(receipt.ticker, current)
    }
    for (const [tickerKey, current] of map) {
      current.expectedLabel = stockExpectedLabel(current.expected, current.count, current.entitled)
      map.set(tickerKey, current)
    }
    return map
  }, [state.proventos, state.receipts])

  const grouped = useMemo(() => {
    const acoes = stocks.filter((stock) => assetKindOf(stock) === 'acao')
    const fiis = stocks.filter((stock) => assetKindOf(stock) === 'fii')
    return { acoes, fiis }
  }, [stocks])

  const history = useMemo(() => {
    if (!historyStock) return []
    return state.movements
      .filter((movement) => movement.stockId === historyStock.id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  }, [historyStock, state.movements])

  const previewKind: AssetKind | null = ticker.trim() ? classifyAsset(ticker, name) : null
  const portfolioExpected = stocks.reduce((sum, stock) => sum + (payoutsByTicker.get(stock.ticker)?.expected ?? 0), 0)
  const portfolioReceived = stocks.reduce((sum, stock) => sum + (payoutsByTicker.get(stock.ticker)?.received ?? 0), 0)
  const portfolioShares = stocks.reduce((sum, stock) => sum + stock.quantity, 0)

  function resetForm() {
    setName('')
    setTicker('')
    setQuantity('1')
    setPositionDate(todayISO())
    setEditing(null)
    setError('')
  }

  function openCreate() {
    resetForm()
    setShowForm(true)
  }

  function openEdit(stock: Stock) {
    setEditing(stock)
    setName(stock.name)
    setTicker(stock.ticker)
    setPositionDate(positionStartDate(state.movements, stock.id) ?? todayISO())
    setShowForm(true)
    setError('')
  }

  function pulse(stockId: string) {
    setPulseId(stockId)
    window.setTimeout(() => setPulseId((current) => (current === stockId ? null : current)), 420)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      if (editing) {
        updateStock(editing.id, { name, ticker })
        updatePositionDate(editing.id, positionDate)
        push(`${ticker} atualizado.`, 'success')
      } else {
        const createdTicker = ticker.toUpperCase()
        addStock({
          name,
          ticker,
          quantity: parseShareQuantity(quantity),
          positionDate,
        })
        push(`${createdTicker} adicionado à carteira. Buscando proventos...`, 'success')
        try {
          const summary = await syncProventos(createdTicker)
          push(summary, 'success')
        } catch (syncError) {
          const message = syncError instanceof Error ? syncError.message : 'Não foi possível buscar os proventos agora.'
          push(message, 'error')
        }
      }
      setShowForm(false)
      resetForm()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível salvar.'
      setError(message)
      push(message, 'error')
    } finally {
      setSaving(false)
    }
  }

  function applyQuick(stock: Stock, amount: number) {
    try {
      changeQuantity({ stockId: stock.id, delta: amount, date: todayISO() })
      pulse(stock.id)
      setError('')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível atualizar a quantidade.'
      setError(message)
      push(message, 'error')
    }
  }

  function applyAdjust(event: FormEvent) {
    event.preventDefault()
    if (!adjust) return
    const amount = parseShareQuantity(delta)
    try {
      changeQuantity({
        stockId: adjust.stock.id,
        delta: adjust.mode === 'in' ? amount : -amount,
        date: moveDate,
      })
      pulse(adjust.stock.id)
      setAdjust(null)
      setDelta('1')
      setError('')
      push('Movimentação registrada.', 'success')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível registrar a movimentação.'
      setError(message)
      push(message, 'error')
    }
  }

  function renderGroup(kind: AssetKind, items: Stock[]) {
    return (
      <section className={`category-block kind-${kind}`}>
        <div className="panel-head">
          <div>
            <p className="eyebrow">{kind === 'fii' ? 'Fundos imobiliários' : 'Ações'}</p>
            <h2>{kind === 'fii' ? 'FIIs' : 'Ações'}</h2>
          </div>
          <span className="payout-pill">
            {items.length} ativo{items.length === 1 ? '' : 's'}
          </span>
        </div>
        {items.length === 0 ? (
          <p className="muted">Nenhum {kind === 'fii' ? 'FII' : 'ação'} cadastrado nesta categoria.</p>
        ) : (
          <div className="stock-grid">
            {items.map((stock) => {
              const payouts = payoutsByTicker.get(stock.ticker) ?? {
                count: 0,
                entitled: 0,
                received: 0,
                expected: 0,
                expectedLabel: '',
              }
              const start = positionStartDate(state.movements, stock.id)
              return (
                <StockFlipCard
                  key={stock.id}
                  stock={stock}
                  payouts={payouts}
                  positionDate={start ? formatDateBR(start) : null}
                  flipped={flippedId === stock.id}
                  pulse={pulseId === stock.id}
                  onFlip={() => setFlippedId((current) => (current === stock.id ? null : stock.id))}
                  onQuickChange={(amount) => applyQuick(stock, amount)}
                  onAdd={() => {
                    setAdjust({ stock, mode: 'in' })
                    setDelta('10')
                    setMoveDate(todayISO())
                  }}
                  onRemove={() => {
                    setAdjust({ stock, mode: 'out' })
                    setDelta('10')
                    setMoveDate(todayISO())
                  }}
                  onHistory={() => setHistoryStock(stock)}
                  onEdit={() => openEdit(stock)}
                  onDelete={() => setRemoving(stock)}
                />
              )
            })}
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="page">
      <PageHeader
        eyebrow="Carteira"
        title="Minha Carteira"
        description="Ticker, quantidade e tipo ficam no card. Toque para ver recebimentos, movimentações e edição."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            Novo ativo
          </button>
        }
      />

      {error ? <div className="alert">{error}</div> : null}

      {stocks.length > 0 ? (
        <div className="metric-tiles">
          <article className="metric-tile">
            <span>Ativos</span>
            <strong>{stocks.length}</strong>
          </article>
          <article className="metric-tile tone-cyan">
            <span>Quantidade</span>
            <strong>{portfolioShares.toLocaleString('pt-BR')}</strong>
          </article>
          <article className="metric-tile tone-positive">
            <span>Recebido</span>
            <strong>{formatBRL(portfolioReceived)}</strong>
          </article>
          <article className="metric-tile tone-purple">
            <span>A receber</span>
            <strong>{formatBRL(portfolioExpected)}</strong>
          </article>
        </div>
      ) : null}

      {stocks.length === 0 ? (
        <EmptyState
          title="Nenhum ativo cadastrado"
          description="Informe nome, código e quantidade. Não é necessário informar preço de compra."
          action={
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              Cadastrar primeiro ativo
            </button>
          }
        />
      ) : (
        <>
          {renderGroup('acao', grouped.acoes)}
          {renderGroup('fii', grouped.fiis)}
        </>
      )}

      {showForm ? (
        <Modal title={editing ? 'Editar ativo' : 'Cadastrar ativo'} onClose={() => { setShowForm(false); resetForm() }}>
          <form className="form" onSubmit={handleSubmit}>
            <TickerAutocomplete
              ticker={ticker}
              name={name}
              onTickerChange={setTicker}
              onNameChange={setName}
              onSelect={(suggestion) => {
                setTicker(suggestion.ticker)
                setName(suggestion.name)
              }}
            />
            <p className="muted">Digite o código ou o nome. A lista completa o outro campo automaticamente.</p>
            {previewKind ? <p className="muted">Tipo identificado: {assetKindLabel(previewKind)}.</p> : null}
            {!editing ? (
              <label>
                Quantidade
                <input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
              </label>
            ) : null}
            <div className="position-callout">
              <label>
                Data da posição
                <input type="date" value={positionDate} onChange={(event) => setPositionDate(event.target.value)} required />
              </label>
              <p>Essa data diz desde quando você tem essas ações. Ela define o direito na data com.</p>
            </div>
            {error ? <div className="alert">{error}</div> : null}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => { setShowForm(false); resetForm() }}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {adjust ? (
        <Modal title={adjust.mode === 'in' ? `Adicionar ${adjust.stock.ticker}` : `Retirar ${adjust.stock.ticker}`} onClose={() => setAdjust(null)}>
          <form className="form" onSubmit={applyAdjust}>
            <label>
              Quantidade
              <input inputMode="numeric" value={delta} onChange={(event) => setDelta(event.target.value)} required />
            </label>
            <label>
              Data da movimentação
              <input type="date" value={moveDate} onChange={(event) => setMoveDate(event.target.value)} required />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setAdjust(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Confirmar
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {historyStock ? (
        <Modal title={`Movimentações de ${historyStock.ticker}`} onClose={() => setHistoryStock(null)}>
          <div className="table-wrap">
            <DataTable>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Tipo</th>
                  <th>Qtde</th>
                  <th>Anterior</th>
                  <th>Nova</th>
                </tr>
              </thead>
              <tbody>
                {history.map((movement) => (
                  <tr key={movement.id}>
                    <td>{formatDateBR(movement.date)}</td>
                    <td>{MOVEMENT_KIND_LABEL[movement.kind]}</td>
                    <td>{movement.quantityDelta > 0 ? `+${movement.quantityDelta}` : movement.quantityDelta}</td>
                    <td>{formatQuantity(movement.previousQuantity)}</td>
                    <td>{formatQuantity(movement.newQuantity)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </Modal>
      ) : null}

      {removing ? (
        <ConfirmDialog
          title="Excluir ativo"
          message={`Excluir ${removing.ticker} da carteira? O histórico de recebimentos será mantido.`}
          confirmLabel="Excluir"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            archiveStock(removing.id)
            push(`${removing.ticker} saiu da carteira. O histórico foi mantido.`, 'success')
            setRemoving(null)
          }}
        />
      ) : null}
    </section>
  )
}
