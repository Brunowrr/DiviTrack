import { useMemo, useState, type ReactNode } from 'react'
import { LoginPage } from '../pages/LoginPage'
import { clearSession, readSession, writeSession } from '../lib/auth'
import { clearSyncKey, hasSyncKey, rememberSyncKey } from '../lib/cloudSync'
import { AuthContext } from '../store/auth-context'

const SLIDE_MS = 720

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(() => (hasSyncKey() ? readSession() : null))
  const [phase, setPhase] = useState<'login' | 'leaving' | 'app'>(() => (readSession() && hasSyncKey() ? 'app' : 'login'))

  const value = useMemo(
    () => ({
      user: session?.user ?? '',
      logout: () => {
        clearSession()
        clearSyncKey()
        setSession(null)
        setPhase('login')
      },
    }),
    [session],
  )

  async function handleSuccess(user: string, password: string) {
    await rememberSyncKey(password)
    const next = writeSession(user)
    setSession(next)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      setPhase('app')
      return
    }
    setPhase('leaving')
    window.setTimeout(() => setPhase('app'), SLIDE_MS)
  }

  return (
    <div className={`auth-stage phase-${phase}`}>
      {phase !== 'app' ? <LoginPage leaving={phase === 'leaving'} onSuccess={handleSuccess} /> : null}
      {phase !== 'login' ? (
        <div className={phase === 'leaving' ? 'auth-app entering' : 'auth-app'}>
          <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
        </div>
      ) : null}
    </div>
  )
}
