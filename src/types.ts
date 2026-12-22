export type ISODate = string

export type ProventoType = 'dividendo' | 'jcp' | 'rendimento'

export type ReceiptStatus = 'previsto' | 'confirmado' | 'pendente' | 'pago'

export type MovementKind = 'inicial' | 'entrada' | 'saida'

export type ThemeMode = 'dark' | 'light'

export type DataSource = 'manual' | 'brapi' | 'dadosb3'

export type AssetKind = 'acao' | 'fii'

export interface Stock {
  id: string
  name: string
  ticker: string
  quantity: number
  archived: boolean
  createdAt: string
  kind?: AssetKind
}

export interface Movement {
  id: string
  stockId: string
  ticker: string
  date: ISODate
  kind: MovementKind
  quantityDelta: number
  previousQuantity: number
  newQuantity: number
  note: string
  createdAt: string
}

export interface Provento {
  id: string
  stockId: string | null
  companyName: string
  ticker: string
  type: ProventoType
  valuePerShare: number
  announcementDate: ISODate | null
  comDate: ISODate
  exDate: ISODate | null
  paymentDate: ISODate | null
  source: DataSource
  sourceKey: string
  importedAt: string
  notes: string
}

export interface Receipt {
  id: string
  proventoId: string
  stockId: string | null
  companyName: string
  ticker: string
  type: ProventoType
  valuePerShare: number
  announcementDate: ISODate | null
  comDate: ISODate
  exDate: ISODate | null
  paymentDate: ISODate | null
  eligibleQuantity: number
  grossAmount: number
  taxRate: number
  taxAmount: number
  netAmount: number
  status: ReceiptStatus
  paidAt: ISODate | null
  paidAmount: number | null
}

export interface TickerSyncReport {
  ticker: string
  status: 'updated' | 'unchanged' | 'empty' | 'failed'
  source: string | null
  message: string
  itemCount: number
}

export interface Settings {
  theme: ThemeMode
  lastSyncAt: string | null
  lastSyncSource: string | null
  lastSyncMessage: string | null
  lastSyncError: string | null
  lastSyncReports: TickerSyncReport[]
  lastConnectionCheckAt: string | null
  lastConnectionStatus: string | null
  lastSyncImported: number
  lastSyncSkipped: number
  lastSyncConsulted: string[]
  monthlyGoal: number | null
  importLookbackMonths: number
  brapiToken: string
  dadosB3ApiKey: string
}

export interface AppState {
  version: 1
  stocks: Stock[]
  movements: Movement[]
  proventos: Provento[]
  receipts: Receipt[]
  settings: Settings
}

export interface ImportedProvento {
  ticker: string
  companyName: string
  type: ProventoType
  valuePerShare: number
  announcementDate: ISODate | null
  comDate: ISODate
  exDate: ISODate | null
  paymentDate: ISODate | null
  source: Exclude<DataSource, 'manual'>
  sourceKey: string
}
