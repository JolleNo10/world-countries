import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/app/index.css'
import App from '@/app/App'
import { DataMigrationGate } from '@/app/dataMigrations/DataMigrationGate'
import { SettingsProvider } from '@/app/settings/SettingsContext'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { bootstrapPwaUpdateLifecycle } from '@/app/settings/usePwaUpdate'
bootstrapPwaUpdateLifecycle()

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
