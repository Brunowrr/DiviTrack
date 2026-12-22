import { useContext } from 'react'
import { AppStoreContext, type AppStoreValue } from './context'

export function useAppStore(): AppStoreValue {
  const context = useContext(AppStoreContext)
  if (!context) throw new Error('useAppStore deve ser usado dentro de AppStoreProvider.')
  return context
}
