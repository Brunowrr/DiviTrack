import { formatDateBR, formatDateTimeBR } from '../lib/dates'
import { PROVENTO_TYPE_LABEL, RECEIPT_STATUS_LABEL, SOURCE_LABEL } from '../lib/labels'
import { formatBRL, formatPerShare, formatPercent, formatQuantity } from '../lib/money'
import { receivedAmount } from '../lib/receipts'
import type { DataSource, Receipt } from '../types'
import { StatusBadge } from './StatusBadge'
import { TypeBadge } from './TypeBadge'

export function ReceiptDetail({
  receipt,
  source,
  importedAt,
  reason,
  onConfirm,
}: {
  receipt: Receipt
  source?: DataSource
  importedAt?: string
  reason?: string
  onConfirm?: () => void
}) {
  const amount = receipt.status === 'pago' ? receivedAmount(receipt) : receipt.netAmount

  return (
    <dl className="status-list receipt-detail">
      <div>
        <dt>Ativo</dt>
        <dd>
          {receipt.ticker} · {receipt.companyName}
        </dd>
      </div>
      <div>
        <dt>Tipo de provento</dt>
        <dd>
          <TypeBadge type={receipt.type} /> {PROVENTO_TYPE_LABEL[receipt.type]}
        </dd>
      </div>
      <div>
        <dt>Valor previsto</dt>
        <dd>{formatBRL(amount)}</dd>
      </div>
      <div>
        <dt>Valor por cota/ação</dt>
        <dd>{formatPerShare(receipt.valuePerShare)}</dd>
      </div>
      <div>
        <dt>Quantidade elegível</dt>
        <dd>{formatQuantity(receipt.eligibleQuantity)}</dd>
      </div>
      <div>
        <dt>Data com</dt>
        <dd>{formatDateBR(receipt.comDate)}</dd>
      </div>
      <div>
        <dt>Data de pagamento</dt>
        <dd>{formatDateBR(receipt.paymentDate)}</dd>
      </div>
      <div>
        <dt>Imposto</dt>
        <dd>
          {receipt.taxAmount > 0 ? `${formatBRL(receipt.taxAmount)} · ${formatPercent(receipt.taxRate)}` : 'Isento'}
        </dd>
      </div>
      <div>
        <dt>Situação</dt>
        <dd>
          <StatusBadge status={receipt.status} /> {RECEIPT_STATUS_LABEL[receipt.status]}
        </dd>
      </div>
      <div>
        <dt>Fonte</dt>
        <dd>{source ? SOURCE_LABEL[source] : 'Não identificada'}</dd>
      </div>
      <div>
        <dt>Última atualização</dt>
        <dd>{formatDateTimeBR(importedAt)}</dd>
      </div>
      {reason ? <p className="muted">{reason}</p> : null}
      {receipt.status !== 'pago' ? (
        <p className="muted">Este valor é uma previsão com base no anúncio e na quantidade elegível. Não é um pagamento garantido.</p>
      ) : (
        <p className="muted">Pagamento confirmado em {formatDateBR(receipt.paidAt)}.</p>
      )}
      {onConfirm ? (
        <button type="button" className="btn btn-primary" onClick={onConfirm}>
          Confirmar recebimento
        </button>
      ) : null}
    </dl>
  )
}
