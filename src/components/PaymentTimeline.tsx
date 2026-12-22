import { formatDateBR } from '../lib/dates'
import { formatBRL } from '../lib/money'
import { hasNoEntitlement } from '../lib/entitlement'
import { receivedAmount } from '../lib/receipts'
import type { Receipt } from '../types'
import { StatusBadge } from './StatusBadge'
import { TypeBadge } from './TypeBadge'

export function PaymentTimeline({ receipts }: { receipts: Receipt[] }) {
  if (receipts.length === 0) return null

  return (
    <article className="panel">
      <div className="panel-head">
        <h2>Linha do tempo</h2>
        <p className="muted">Pagamentos em ordem cronológica.</p>
      </div>
      <div className="timeline">
        {receipts.map((receipt) => (
          <div key={receipt.id} className="timeline-item">
            <span className="timeline-date">{formatDateBR(receipt.paymentDate)}</span>
            <div>
              <strong>{receipt.ticker}</strong>
              <small>{receipt.companyName}</small>
              <div className="card-actions" style={{ marginTop: 8 }}>
                <TypeBadge type={receipt.type} />
                <StatusBadge status={receipt.status} />
              </div>
            </div>
            <strong className="money">
              {hasNoEntitlement(receipt)
                ? 'Sem direito nesta data com'
                : formatBRL(receipt.status === 'pago' ? receivedAmount(receipt) : receipt.netAmount)}
            </strong>
          </div>
        ))}
      </div>
    </article>
  )
}
