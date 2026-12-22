import { PROVENTO_TYPE_LABEL } from '../lib/labels'
import type { ProventoType } from '../types'

export function TypeBadge({ type }: { type: ProventoType }) {
  return <span className={`type-badge type-${type}`}>{PROVENTO_TYPE_LABEL[type]}</span>
}
