import { useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { Cloud, Database, KeyRound, LogOut, Moon, Palette, ShieldAlert, Sun, Wallet } from 'lucide-react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/toast-context'
import { formatDateTimeBR } from '../lib/dates'
import { useAuth } from '../store/auth-context'
import { useAppStore } from '../store/useAppStore'

export function SettingsPage() {
  const { state, updateSettings, downloadBackup, restoreBackup, resetAll } = useAppStore()
  const { user, logout } = useAuth()
  const { push } = useToast()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [brapiDraft, setBrapiDraft] = useState('')
  const [b3Draft, setB3Draft] = useState('')

  const brapiConfigured = Boolean(state.settings.brapiToken.trim())
  const b3Configured = Boolean(state.settings.dadosB3ApiKey.trim())

  async function handleRestore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const raw = await file.text()
      restoreBackup(raw)
      setMessage('Backup restaurado com sucesso.')
      setError('')
      push('Backup restaurado com sucesso.', 'success')
    } catch (err) {
      const nextError = err instanceof Error ? err.message : 'Não foi possível restaurar o backup.'
      setError(nextError)
      push(nextError, 'error')
    } finally {
      event.target.value = ''
    }
  }

  return (
    <section className="page">
      <PageHeader
        eyebrow="Sistema"
        title="Ajustes"
        description="Tema, backup, credenciais e regras usadas no cálculo. A carteira sincroniza entre celular e navegador."
      />

      {message ? <div className="success">{message}</div> : null}
      {error ? <div className="alert">{error}</div> : null}

      <div className="settings-stack">
        <article className="panel settings-section">
          <div>
            <span className="settings-icon" aria-hidden="true"><Palette size={18} /></span>
            <h2>Aparência</h2>
            <p className="muted">Escolha o tema. A preferência fica salva neste navegador.</p>
          </div>
          <div className="card-actions">
            <button
              type="button"
              className={state.settings.theme === 'dark' ? 'btn btn-primary' : 'btn btn-ghost'}
              onClick={() => updateSettings({ theme: 'dark' })}
            >
              <Moon size={16} />
              Escuro
            </button>
            <button
              type="button"
              className={state.settings.theme === 'light' ? 'btn btn-primary' : 'btn btn-ghost'}
              onClick={() => updateSettings({ theme: 'light' })}
            >
              <Sun size={16} />
              Claro
            </button>
          </div>
        </article>

        <article className="panel settings-section">
          <div>
            <span className="settings-icon" aria-hidden="true"><Cloud size={18} /></span>
            <h2>Sincronização</h2>
            <p className="muted">
              O que você cadastrar entra na mesma carteira no celular e no navegador. Os tokens das APIs continuam só neste aparelho.
            </p>
          </div>
        </article>

        <article className="panel settings-section">
          <div>
            <span className="settings-icon" aria-hidden="true"><Database size={18} /></span>
            <h2>Backup</h2>
            <p className="muted">Exporte tudo ou restaure um arquivo. Os tokens não entram no backup.</p>
          </div>
          <div className="card-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                downloadBackup()
                push('Backup baixado.', 'success')
              }}
            >
              Baixar backup
            </button>
            <label className="btn btn-ghost file-btn">
              Restaurar backup
              <input type="file" accept="application/json" onChange={handleRestore} />
            </label>
          </div>
        </article>

        <article className="panel settings-section">
          <div>
            <span className="settings-icon" aria-hidden="true"><KeyRound size={18} /></span>
            <h2>Credenciais das APIs</h2>
            <p className="muted">
              Os tokens ficam só neste navegador. A consulta e o teste de conexão ficam em{' '}
              <Link to="/integracoes">APIs</Link>.
            </p>
            <p className="muted">
              Última consulta: {formatDateTimeBR(state.settings.lastSyncAt)}
              {state.settings.lastSyncSource ? ` · ${state.settings.lastSyncSource}` : ''}
            </p>
          </div>
          <div className="settings-fields">
            <label>
              Meses de histórico na importação
              <input
                type="number"
                min="1"
                max="120"
                value={state.settings.importLookbackMonths}
                onChange={(event) => updateSettings({ importLookbackMonths: Number(event.target.value) || 18 })}
              />
            </label>
            <label>
              Token da Brapi {brapiConfigured ? '· configurado' : '· opcional'}
              <input
                type="password"
                value={brapiDraft}
                onChange={(event) => setBrapiDraft(event.target.value)}
                placeholder={brapiConfigured ? 'Token já configurado' : 'Opcional'}
                autoComplete="off"
              />
            </label>
            <div className="card-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  if (!brapiDraft.trim()) {
                    push('Informe um token para salvar.', 'error')
                    return
                  }
                  updateSettings({ brapiToken: brapiDraft.trim() })
                  setBrapiDraft('')
                  push('Token da Brapi salvo.', 'success')
                }}
              >
                Salvar token
              </button>
              {brapiConfigured ? (
                <button
                  type="button"
                  className="btn btn-danger-ghost"
                  onClick={() => {
                    updateSettings({ brapiToken: '' })
                    setBrapiDraft('')
                    push('Token da Brapi removido.', 'success')
                  }}
                >
                  Remover token
                </button>
              ) : null}
            </div>
            <label>
              Chave da Dados B3 {b3Configured ? '· configurada' : '· opcional'}
              <input
                type="password"
                value={b3Draft}
                onChange={(event) => setB3Draft(event.target.value)}
                placeholder={b3Configured ? 'Chave já configurada' : 'Opcional'}
                autoComplete="off"
              />
            </label>
            <div className="card-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  if (!b3Draft.trim()) {
                    push('Informe uma chave para salvar.', 'error')
                    return
                  }
                  updateSettings({ dadosB3ApiKey: b3Draft.trim() })
                  setB3Draft('')
                  push('Chave da Dados B3 salva.', 'success')
                }}
              >
                Salvar chave
              </button>
              {b3Configured ? (
                <button
                  type="button"
                  className="btn btn-danger-ghost"
                  onClick={() => {
                    updateSettings({ dadosB3ApiKey: '' })
                    setB3Draft('')
                    push('Chave da Dados B3 removida.', 'success')
                  }}
                >
                  Remover chave
                </button>
              ) : null}
            </div>
          </div>
        </article>

        <article className="panel settings-section">
          <div>
            <span className="settings-icon" aria-hidden="true"><Wallet size={18} /></span>
            <h2>Impostos</h2>
            <p className="muted">Estas regras já estão no cálculo. Não é preciso configurar nada aqui.</p>
          </div>
          <ul className="plain-list">
            <li>JCP até 2025: 15%. A partir de 2026: 17,5%.</li>
            <li>Dividendos: isentos, salvo 10% se a mesma empresa pagar mais de R$ 50 mil no mês a partir de 2026.</li>
            <li>Dividendos aprovados até 31/12/2025 e pagos até 2028 permanecem isentos.</li>
            <li>Rendimentos de FII entram sem retenção automática.</li>
          </ul>
        </article>

        <article className="panel settings-section">
          <div>
            <span className="settings-icon" aria-hidden="true"><LogOut size={18} /></span>
            <h2>Sessão</h2>
            <p className="muted">Você está conectado como {user}. Ao sair, será preciso entrar de novo.</p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            Sair
          </button>
        </article>

        <article className="panel settings-section danger-zone">
          <div>
            <span className="settings-icon" aria-hidden="true"><ShieldAlert size={18} /></span>
            <h2>Apagar dados</h2>
            <p className="muted">Remove carteira, movimentações, proventos e recebimentos deste aparelho e da sincronização.</p>
          </div>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}>
            Apagar todos os dados
          </button>
        </article>
      </div>

      {confirmReset ? (
        <ConfirmDialog
          title="Apagar dados"
          message="Isso remove carteira, movimentações, proventos e recebimentos deste aparelho e da sincronização."
          confirmLabel="Apagar tudo"
          danger
          onClose={() => setConfirmReset(false)}
          onConfirm={() => {
            resetAll()
            setConfirmReset(false)
            setMessage('Dados apagados.')
            push('Dados apagados.', 'success')
          }}
        />
      ) : null}
    </section>
  )
}
