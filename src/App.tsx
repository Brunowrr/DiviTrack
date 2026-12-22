import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthGate } from './components/AuthGate'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/Toast'
import { CalendarPage } from './pages/CalendarPage'
import { DashboardPage } from './pages/DashboardPage'
import { GoalsPage } from './pages/GoalsPage'
import { HistoryPage } from './pages/HistoryPage'
import { IntegrationsPage } from './pages/IntegrationsPage'
import { MovementsPage } from './pages/MovementsPage'
import { PortfolioPage } from './pages/PortfolioPage'
import { ProventosPage } from './pages/ProventosPage'
import { ReceiptsPage } from './pages/ReceiptsPage'
import { SettingsPage } from './pages/SettingsPage'
import { AppStoreProvider } from './store/AppStore'

export default function App() {
  return (
    <ErrorBoundary>
      <AuthGate>
        <AppStoreProvider>
          <ToastProvider>
            <HashRouter>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/carteira" element={<PortfolioPage />} />
                  <Route path="/proventos" element={<ProventosPage />} />
                  <Route path="/recebimentos" element={<ReceiptsPage />} />
                  <Route path="/calendario" element={<CalendarPage />} />
                  <Route path="/metas" element={<GoalsPage />} />
                  <Route path="/movimentacoes" element={<MovementsPage />} />
                  <Route path="/historico" element={<HistoryPage />} />
                  <Route path="/integracoes" element={<IntegrationsPage />} />
                  <Route path="/configuracoes" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </HashRouter>
          </ToastProvider>
        </AppStoreProvider>
      </AuthGate>
    </ErrorBoundary>
  )
}
