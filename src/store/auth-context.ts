import { createContext, useContext } from 'react'

export interface AuthContextValue {
  user: string
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth precisa estar dentro da sessão autenticada.')
  }
  return value
}
