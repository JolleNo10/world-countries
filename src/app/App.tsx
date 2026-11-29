import { useState, useCallback, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { useAnswerMode } from '@/core/ui/useAnswerMode'
import { useSettings } from '@/app/settings/SettingsContext'
import { usePwaUpdate } from '@/app/settings/usePwaUpdate'
import { PageLayout } from '@/app/layout/PageLayout'
import { AnswerModeToggle } from '@/core/ui/AnswerModeToggle'
import { SettingsOverlay } from '@/app/settings/SettingsOverlay'
import { WorldCountries } from '@/features/world-countries'

export default function App() {
  const [showSettings, setShowSettings] = useState(false)
  const [restoreSuspended, setRestoreSuspended] = useState(false)
  const { mode: answerMode, toggle: toggleAnswerMode } = useAnswerMode()
  const { settings } = useSettings()
  const pwa = usePwaUpdate(settings.offlineMode ? 'manual-only' : 'automatic')

  const closeSettings = useCallback(() => setShowSettings(false), [])
  const suspendForRestore = useCallback((suspended: boolean) => {
    // Finish unmounting the workflow and its rails before starting replacement.
    if (suspended) flushSync(() => setRestoreSuspended(true))
    else setRestoreSuspended(false)
  }, [])

  return (
    <div
      className="min-h-dvh bg-zinc-950 flex flex-col"
      // Vertical chrome the page content sits inside: the h-14 header plus its
      // 1px bottom border, plus main's py-6. Full-height surfaces subtract this
      // instead of restating it, so they cannot drift from the header.
      style={{ '--app-chrome': 'calc(3.5rem + 1px + 3rem)' } as CSSProperties}
    >
      {/* Header */}
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur border-b border-zinc-800/60">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <span className="text-xl shrink-0" aria-hidden="true">🌍</span>
          <span className="font-bold text-zinc-100 flex-1 truncate">World Countries</span>

          {!restoreSuspended && (
            <div className="flex items-center gap-2 shrink-0">
              <AnswerModeToggle mode={answerMode} onToggle={toggleAnswerMode} />
              <button
                onClick={() => setShowSettings(true)}
                title="Settings"
                aria-label="Settings"
                className="flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg bg-zinc-800 border border-zinc-700 hover:border-violet-500 transition-colors text-zinc-300 hover:text-zinc-100"
              >
                <span aria-hidden="true">⚙️</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main content — PageLayout owns the center column + optional rails (ADR 0001). */}
      <main className="flex-1 w-full px-4 py-6">
        {!restoreSuspended && (
          <PageLayout>
            <WorldCountries answerMode={answerMode} />
          </PageLayout>
        )}
      </main>

      {/* Settings overlay */}
      {showSettings && (
        <SettingsOverlay
          onClose={closeSettings}
          pwa={pwa}
          answerMode={answerMode}
          onRestoreSuspensionChange={suspendForRestore}
          onRestart={() => window.location.reload()}
        />
      )}
    </div>
  )
}
