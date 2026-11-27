import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/app/index.css'
import App from '@/app/App'
import { DataMigrationGate } from '@/app/dataMigrations/DataMigrationGate'
import { SettingsProvider } from '@/app/settings/SettingsContext'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { initAttempts } from '@/core/scoring/attemptStore'
import {
  applyWorldCountriesCapitalBackfill,
  planWorldCountriesCapitalBackfill,
} from '@/features/world-countries'

// Open IndexedDB and run the one-time attempts migration at startup.
initAttempts()

// Recovery utilities are exposed for explicit console use in development only;
// nothing here runs on its own.
if (import.meta.env.DEV) {
  Object.assign(window, {
    planWorldCountriesCapitalBackfill,
    applyWorldCountriesCapitalBackfill,
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataMigrationGate>
      <SettingsProvider>
        <PageLayoutProvider>
          <App />
        </PageLayoutProvider>
      </SettingsProvider>
    </DataMigrationGate>
  </StrictMode>,
)
