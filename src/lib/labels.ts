import type { DataSource, MovementKind, ProventoType, ReceiptStatus } from '../types'

export const SOURCE_LABEL: Record<DataSource, string> = {
  manual: 'Manual',
  brapi: 'Brapi',
  dadosb3: 'Dados B3',
}

export const PROVENTO_TYPE_LABEL: Record<ProventoType, string> = {
  dividendo: 'Dividendo',
  jcp: 'JCP',
  rendimento: 'Rendimento',
}

export const RECEIPT_STATUS_LABEL: Record<ReceiptStatus, string> = {
  previsto: 'Previsto',
  confirmado: 'Confirmado',
  pendente: 'Pendente',
  pago: 'Pago',
}

export const MOVEMENT_KIND_LABEL: Record<MovementKind, string> = {
  inicial: 'Posição inicial',
  entrada: 'Entrada',
  saida: 'Saída',
}
