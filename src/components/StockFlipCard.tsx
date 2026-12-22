import { Minus, Plus } from 'lucide-react'
import { assetKindLabel, assetKindOf } from '../lib/assets'
import { formatBRL, formatQuantity } from '../lib/money'
import type { Stock } from '../types'
import { CompanyLogo } from './CompanyLogo'

interface StockFlipCardProps {
  stock: Stock
  payouts: { count: number; received: number; expected: number; expectedLabel: string }
  positionDate: string | null
  flipped: boolean
  pulse: boolean
  onFlip: () => void
  onQuickChange: (amount: number) => void
  onAdd: () => void
  onRemove: () => void
  onHistory: () => void
  onEdit: () => void
  onDelete: () => void
}

export function StockFlipCard({
  stock,
  payouts,
  positionDate,
  flipped,
  pulse,
  onFlip,
  onQuickChange,
  onAdd,
  onRemove,
  onHistory,
  onEdit,
  onDelete,
}: StockFlipCardProps) {
  const kind = assetKindOf(stock)

  return (
    <div className={pulse ? 'stock-flip pulse' : 'stock-flip'}>
      <div className={flipped ? 'stock-flip-inner flipped' : 'stock-flip-inner'}>
        <div
          className="stock-card stock-card-face stock-card-front"
          role="button"
          onClick={onFlip}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onFlip()
            }
          }}
          aria-pressed={flipped}
          aria-hidden={flipped}
          tabIndex={flipped ? -1 : 0}
          inert={flipped}
          aria-label={`${stock.ticker} ${stock.name}. Quantidade ${formatQuantity(stock.quantity)}. A receber ${payouts.expectedLabel || formatBRL(payouts.expected)}. Toque para ver os detalhes.`}
        >
          <CompanyLogo ticker={stock.ticker} name={stock.name} />
          <p className="ticker">{stock.ticker}</p>
          <h2 title={stock.name}>
            <span>{stock.name}</span>
          </h2>
          <span className={`kind-badge kind-${kind}`}>{assetKindLabel(kind)}</span>
          <div
            className="qty-row front-qty"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="qty-btn"
              onClick={(event) => {
                event.stopPropagation()
                onQuickChange(-1)
              }}
              aria-label={`Remover 1 de ${stock.ticker}`}
              data-tooltip="Remover 1"
            >
              <Minus size={18} />
            </button>
            <strong>{formatQuantity(stock.quantity)}</strong>
            <button
              type="button"
              className="qty-btn plus"
              onClick={(event) => {
                event.stopPropagation()
                onQuickChange(1)
              }}
              aria-label={`Adicionar 1 de ${stock.ticker}`}
              data-tooltip="Adicionar 1"
            >
              <Plus size={18} />
            </button>
          </div>
          <p className="front-label">A receber</p>
          <strong className={payouts.expectedLabel ? 'front-value is-note' : 'front-value'}>
            {payouts.expectedLabel || formatBRL(payouts.expected)}
          </strong>
          {positionDate ? <small className="position-date">Posição desde {positionDate}</small> : null}
          <span className="flip-hint">Toque para virar</span>
        </div>

        <article
          className="stock-card stock-card-face stock-card-back"
          aria-hidden={!flipped}
          inert={!flipped}
          onClick={onFlip}
        >
          <div className="stock-card-top">
            <div>
              <p className="ticker">{stock.ticker}</p>
              <h2 title={stock.name}>
                <span>{stock.name}</span>
              </h2>
              <span className={`kind-badge kind-${kind}`}>{assetKindLabel(kind)}</span>
            </div>
            <span className="payout-pill">
              {payouts.count} provento{payouts.count === 1 ? '' : 's'}
            </span>
          </div>
          <div className="qty-row">
            <button
              type="button"
              className="qty-btn"
              onClick={(event) => {
                event.stopPropagation()
                onQuickChange(-1)
              }}
              aria-label={`Remover 1 de ${stock.ticker}`}
            >
              <Minus size={18} />
            </button>
            <strong>{formatQuantity(stock.quantity)}</strong>
            <button
              type="button"
              className="qty-btn plus"
              onClick={(event) => {
                event.stopPropagation()
                onQuickChange(1)
              }}
              aria-label={`Adicionar 1 de ${stock.ticker}`}
            >
              <Plus size={18} />
            </button>
          </div>
          <div className="payout-summary">
            <div>
              <span>Recebido</span>
              <strong>{formatBRL(payouts.received)}</strong>
            </div>
            <div>
              <span>A receber</span>
              <strong>{payouts.expectedLabel || formatBRL(payouts.expected)}</strong>
            </div>
          </div>
          <div className="card-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={(event) => {
                event.stopPropagation()
                onAdd()
              }}
            >
              Adicionar
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={(event) => {
                event.stopPropagation()
                onRemove()
              }}
            >
              Remover
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={(event) => {
                event.stopPropagation()
                onHistory()
              }}
            >
              Movimentações
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={(event) => {
                event.stopPropagation()
                onEdit()
              }}
            >
              Editar
            </button>
            <button
              type="button"
              className="btn btn-danger-ghost"
              onClick={(event) => {
                event.stopPropagation()
                onDelete()
              }}
            >
              Excluir
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={(event) => {
                event.stopPropagation()
                onFlip()
              }}
            >
              Voltar
            </button>
          </div>
          <span className="flip-hint">Toque no card para voltar</span>
        </article>
      </div>
    </div>
  )
}
