import { RECEIPT_STATUS_LABEL } from '../lib/labels'
import type { ReceiptStatus } from '../types'

export function StatusBadge({ status }: { status: ReceiptStatus }) {
  return <span className={`badge badge-${status}`}>{RECEIPT_STATUS_LABEL[status]}</span>
}
