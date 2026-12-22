import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react'
import { verifyCredentials, type LoginFailure } from '../lib/auth'

interface LoginPageProps {
  leaving: boolean
  onSuccess: (user: string, password: string) => void | Promise<void>
}

const ALERTS: Record<LoginFailure, { title: string; message: string }> = {
  empty: {
    title: 'Campos incompletos',
    message: 'Preencha o usuário e a senha para entrar no DiviTrack.',
  },
  user: {
    title: 'Usuário incorreto',
    message: 'O usuário informado não confere. Verifique o login e tente novamente.',
  },
  password: {
    title: 'Senha incorreta',
    message: 'A senha informada não confere. Verifique a senha e tente novamente.',
  },
}

export function LoginPage({ leaving, onSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [alert, setAlert] = useState<(typeof ALERTS)[LoginFailure] | null>(null)
  const [shake, setShake] = useState(false)
  const [fieldsLocked, setFieldsLocked] = useState(true)

  function showAlert(reason: LoginFailure) {
    setAlert(ALERTS[reason])
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitting || leaving) return
    setSubmitting(true)
    try {
      const result = await verifyCredentials(username, password)
      if (!result.ok) {
        showAlert(result.reason)
        return
      }
      await onSuccess(result.user, password)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className={leaving ? 'login-screen leaving' : 'login-screen'} aria-hidden={leaving}>
      <div className="login-glow" aria-hidden="true" />
      <div className={shake ? 'login-card shake' : 'login-card'}>
        <div className="login-brand">
          <span className="login-mark" aria-hidden="true">
            <ShieldCheck size={22} />
          </span>
          <div>
            <p className="eyebrow">Acesso seguro</p>
            <h1>DiviTrack</h1>
          </div>
        </div>
        <p className="login-lead">Entre para acompanhar carteira, proventos e recebimentos.</p>

        <form className="login-form" autoComplete="off" onSubmit={handleSubmit}>
          <label>
            Usuário
            <span className="login-field">
              <UserRound size={16} aria-hidden="true" />
              <input
                name="divitrack-access-user"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                readOnly={fieldsLocked}
                value={username}
                onFocus={() => setFieldsLocked(false)}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Digite seu usuário"
                disabled={submitting || leaving}
              />
            </span>
          </label>
          <label>
            Senha
            <span className="login-field">
              <LockKeyhole size={16} aria-hidden="true" />
              <input
                name="divitrack-access-pass"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                readOnly={fieldsLocked}
                value={password}
                onFocus={() => setFieldsLocked(false)}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Digite sua senha"
                disabled={submitting || leaving}
              />
              <button
                type="button"
                className="login-eye"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>
          <button type="submit" className="btn btn-primary login-submit" disabled={submitting || leaving}>
            {submitting ? 'Verificando...' : 'Entrar'}
          </button>
        </form>
      </div>

      {alert ? (
        <div className="login-alert-backdrop" role="presentation">
          <div className="login-alert" role="alertdialog" aria-modal="true" aria-labelledby="login-alert-title">
            <span className="login-alert-icon" aria-hidden="true">
              <LockKeyhole size={20} />
            </span>
            <h2 id="login-alert-title">{alert.title}</h2>
            <p>{alert.message}</p>
            <button type="button" className="btn btn-primary" onClick={() => setAlert(null)}>
              Verificar
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
