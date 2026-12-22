import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Briefcase,
  CalendarClock,
  CalendarDays,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Repeat,
  Settings,
  Sun,
  Target,
  Wallet,
} from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { formatDateTimeBR } from '../lib/dates'
import { useAuth } from '../store/auth-context'
import { useAppStore } from '../store/useAppStore'

const NAV = [
  { to: '/', label: 'Dashboard', short: 'Painel', icon: LayoutDashboard, group: 'Principal' },
  { to: '/carteira', label: 'Minha Carteira', short: 'Carteira', icon: Briefcase, group: 'Principal' },
  { to: '/proventos', label: 'Proventos', short: 'Proventos', icon: Wallet, group: 'Principal' },
  { to: '/recebimentos', label: 'Recebimentos', short: 'Receber', icon: Receipt, group: 'Principal' },
  { to: '/calendario', label: 'Calendário', short: 'Agenda', icon: CalendarDays, group: 'Acompanhamento' },
  { to: '/metas', label: 'Metas', short: 'Metas', icon: Target, group: 'Acompanhamento' },
  { to: '/movimentacoes', label: 'Movimentações', short: 'Movim.', icon: Repeat, group: 'Acompanhamento' },
  { to: '/historico', label: 'Histórico', short: 'Histórico', icon: History, group: 'Acompanhamento' },
  { to: '/integracoes', label: 'Integrações', short: 'APIs', icon: Activity, group: 'Sistema' },
  { to: '/configuracoes', label: 'Configurações', short: 'Ajustes', icon: Settings, group: 'Sistema' },
] as const

const MOBILE_PRIMARY = ['/', '/carteira', '/recebimentos', '/calendario']
const SIDEBAR_KEY = 'divitrack:ui:sidebar'

export function Layout() {
  const { state, updateSettings } = useAppStore()
  const { user, logout } = useAuth()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === 'collapsed')
  const [moreOpen, setMoreOpen] = useState(false)

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'open')
  }, [collapsed])

  const current = useMemo(
    () => NAV.find((item) => (item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to))),
    [location.pathname],
  )

  const groups = useMemo(() => {
    const map = new Map<string, typeof NAV[number][]>()
    for (const item of NAV) {
      const list = map.get(item.group) ?? []
      list.push(item)
      map.set(item.group, list)
    }
    return [...map.entries()]
  }, [])

  const mobilePrimary = NAV.filter((item) => MOBILE_PRIMARY.includes(item.to))
  const mobileMore = NAV.filter((item) => !MOBILE_PRIMARY.includes(item.to))
  const moreActive = mobileMore.some((item) =>
    item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
  )
  const dark = state.settings.theme === 'dark'

  return (
    <div className={collapsed ? 'app-shell sidebar-collapsed' : 'app-shell'}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <CalendarClock size={18} />
          </div>
          <div className="brand-copy">
            <strong>DiviTrack</strong>
            <span>Renda passiva</span>
          </div>
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setCollapsed((current) => !current)}
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
            data-tooltip={collapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>
        {collapsed ? (
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setCollapsed(false)}
            aria-label="Expandir menu"
            data-tooltip="Expandir menu"
          >
            <PanelLeftOpen size={16} />
          </button>
        ) : null}
        <nav>
          {groups.map(([group, items]) => (
            <div key={group} className="nav-group">
              <p className="nav-group-label">{group}</p>
              {items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
                    title={item.label}
                    data-tooltip={item.label}
                  >
                    <Icon size={18} />
                    <span className="nav-label">{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <CalendarClock size={16} />
          <div className="sidebar-foot-copy">
            <small>Última atualização</small>
            <strong>{formatDateTimeBR(state.settings.lastSyncAt)}</strong>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-copy">
            <strong>{current?.label ?? 'DiviTrack'}</strong>
            <small>
              {state.settings.lastSyncSource
                ? `Fonte ${state.settings.lastSyncSource}`
                : 'Dados locais neste navegador'}
            </small>
          </div>
          <div className="topbar-actions">
            <span className="session-user">{user}</span>
            <button
              type="button"
              className="theme-toggle"
              onClick={() => updateSettings({ theme: dark ? 'light' : 'dark' })}
              aria-label={dark ? 'Ativar tema claro' : 'Ativar tema escuro'}
              data-tooltip={dark ? 'Tema claro' : 'Tema escuro'}
            >
              {dark ? <Sun size={16} /> : <Moon size={16} />}
              {dark ? 'Claro' : 'Escuro'}
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={logout}
              aria-label="Sair"
              data-tooltip="Sair"
            >
              <LogOut size={16} />
              Sair
            </button>
          </div>
        </header>
        <div className="content">
          <div className="page-transition" key={location.pathname}>
            <Outlet />
          </div>
        </div>
      </div>
      <nav className="mobile-nav">
        {mobilePrimary.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => (isActive ? 'mobile-link active' : 'mobile-link')}
              onClick={() => setMoreOpen(false)}
            >
              <Icon size={16} />
              {item.short}
            </NavLink>
          )
        })}
        <button
          type="button"
          className={moreOpen || moreActive ? 'mobile-more active' : 'mobile-more'}
          onClick={() => setMoreOpen((current) => !current)}
          aria-expanded={moreOpen}
        >
          <Menu size={16} />
          Mais
        </button>
      </nav>
      {moreOpen ? (
        <>
        <button type="button" className="more-backdrop" aria-label="Fechar menu" onClick={() => setMoreOpen(false)} />
        <div className="more-sheet" role="dialog" aria-label="Mais páginas">
          <p className="more-sheet-title">Menu</p>
          {mobileMore.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
                onClick={() => setMoreOpen(false)}
              >
                <Icon size={18} />
                {item.label}
              </NavLink>
            )
          })}
          <button type="button" className="nav-link" onClick={logout}>
            <LogOut size={18} />
            Sair
          </button>
        </div>
        </>
      ) : null}
    </div>
  )
}
