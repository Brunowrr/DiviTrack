import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { STORAGE_KEY } from './lib/storage'

function initialTheme() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return 'dark'
    const parsed = JSON.parse(raw) as { settings?: { theme?: string } }
    return parsed.settings?.theme === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

document.documentElement.dataset.theme = initialTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
