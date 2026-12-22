import { createContext } from 'react'
import type { AppState, ISODate, ProventoType, Settings } from '../types'

export interface AddStockInput {
  name: string
  ticker: string
  quantity: number
  positionDate: ISODate
}

export interface ChangeQuantityInput {
  stockId: string
  delta: number
  date: ISODate
  note?: string
}

export interface ProventoInput {
  ticker: string
  companyName: string
  type: ProventoType
  valuePerShare: number
  announcementDate: ISODate | null
  comDate: ISODate
  exDate: ISODate | null
  paymentDate: ISODate | null
  notes?: string
}

export interface AppStoreValue {
  state: AppState
  addStock: (input: AddStockInput) => void
  updateStock: (stockId: string, input: { name: string; ticker: string }) => void
  updatePositionDate: (stockId: string, positionDate: ISODate) => void
  archiveStock: (stockId: string) => void
  changeQuantity: (input: ChangeQuantityInput) => void
  addProvento: (input: ProventoInput) => void
  updateProvento: (proventoId: string, input: ProventoInput) => void
  deleteProvento: (proventoId: string) => void
  confirmPayment: (receiptId: string, paidAt: ISODate, paidAmount?: number) => void
  undoPayment: (receiptId: string) => void
  updateSettings: (patch: Partial<Settings>) => void
  syncProventos: (ticker?: string) => Promise<string>
  testConnections: () => Promise<string>
  downloadBackup: () => void
  restoreBackup: (raw: string) => void
  resetAll: () => void
}

export const AppStoreContext = createContext<AppStoreValue | null>(null)
