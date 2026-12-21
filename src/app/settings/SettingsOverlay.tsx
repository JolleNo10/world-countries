import { voiceSetting, saveVoiceSetting } from '@/core/voiceInput'
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { CURRENT_DATA_MODEL_VERSION } from '@/app/dataMigrations/migrationRegistry'
import { IncompleteFullDataRestoreError, restoreFullData, resumeFullDataRestore } from '@/app/dataMigrations/fullDataRestore'
import type { AnswerMode } from '@/core/types'
import { useSettings } from '@/app/settings/SettingsContext'
import { WORLD_COUNTRIES_NEW_ITEMS_PER_SET_OPTIONS } from '@/app/settings/settings'
import { Overlay } from '@/app/layout/Overlay'
import { Switch } from '@/core/ui/Switch'
import {
  exportWorldCountriesData,
  exportWorldCountriesOrder,
  parseWorldCountriesData,
  parseWorldCountriesOrder,
  resetWorldCountriesOrder,
  restoreWorldCountriesOrder,
  WORLD_COUNTRIES_ENTITY_GROUP_DEFINITIONS,
  UN_MEMBER_COUNTRY_IDS,
} from '@/features/world-countries'
import type { ParsedWorldCountriesData, WorldCountriesOrderBackup } from '@/features/world-countries'
import type { PwaUpdate } from '@/app/settings/usePwaUpdate'
import { PWA_UPDATE_STATUS_LABELS } from '@/app/settings/pwaUpdateStatus'

interface Props {
  onClose: () => void
  pwa: PwaUpdate
  answerMode: AnswerMode
  onRestoreSuspensionChange: (suspended: boolean) => void
  onRestart: () => void
}

export function SettingsOverlay({ onClose, pwa, answerMode, onRestoreSuspensionChange, onRestart }: Props) {
  const { settings, update } = useSettings()
  const [orderState, setOrderState] = useState<GeographyOrderState>({ kind: 'idle' })
  const [transferState, setTransferState] = useState<'idle' | 'exporting' | 'error'>('idle')
  const [restoreState, setRestoreState] = useState<FullRestoreState>({ kind: 'idle' })
  const restoreInFlight = useRef(false)
  const completeFileInputRef = useRef<HTMLInputElement>(null)
  const orderFileInputRef = useRef<HTMLInputElement>(null)

  const buildLabel = (() => {
    const d = new Date(pwa.buildTime)
    return isNaN(d.getTime()) ? pwa.buildTime : d.toLocaleString()
  })()
  const updateStatus = PWA_UPDATE_STATUS_LABELS[pwa.status]

  const exportCompleteData = async () => {
    setTransferState('exporting')
    const exportedAt = new Date()
    try {
      const blob = await exportWorldCountriesData(CURRENT_DATA_MODEL_VERSION, {
        worldCountriesIncludedEntityGroups: settings.worldCountriesIncludedEntityGroups,
        worldCountriesFuzzyAnswerMatching: settings.worldCountriesFuzzyAnswerMatching,
        worldCountriesNewItemsPerSet: settings.worldCountriesNewItemsPerSet,
        worldCountriesFlagColours: settings.worldCountriesFlagColours,
        offlineMode: settings.offlineMode,
        answerMode,
      }, exportedAt)
      downloadBlob(blob, `world-countries-full-${formatLocalDate(exportedAt)}.json`)
      setTransferState('idle')
    } catch {
      setTransferState('error')
    }
  }


  const selectCompleteFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = selectedFile(event)
    if (!file) return
    setRestoreState({ kind: 'reading' })
    let text: string
    try {
      text = await readFileAsText(file)
    } catch {
      setRestoreState({ kind: 'error', message: 'The selected file could not be read.' })
      return
    }
    try {
      setRestoreState({ kind: 'confirm', data: parseWorldCountriesData(text) })
    } catch (error) {
      setRestoreState({ kind: 'error', message: restoreErrorMessage(error) })
    }
  }

  const performRestore = async (data?: ParsedWorldCountriesData) => {
    if (restoreInFlight.current) return
    if (data && (transferState === 'exporting' || !pwa.tryBeginRestore())) return
    restoreInFlight.current = true
    setRestoreState({ kind: 'restoring' })
    try {
      if (data) {
        onRestoreSuspensionChange(true)
        await restoreFullData(data)
      } else {
        await resumeFullDataRestore()
      }
      setRestoreState({ kind: 'complete' })
    } catch (error) {
      const message = restoreErrorMessage(error)
      if (!data || error instanceof IncompleteFullDataRestoreError) {
        setRestoreState({ kind: 'incomplete', message })
      } else {
        onRestoreSuspensionChange(false)
        pwa.endRestore()
        setRestoreState({ kind: 'failed', message: 'The replacement could not be saved. ' + message })
      }
    } finally {
      restoreInFlight.current = false
    }
  }

  const exportOrder = () => {
    try {
      downloadBlob(exportWorldCountriesOrder(), `world-countries-order-${formatLocalDate(new Date())}.json`)
      setOrderState({ kind: 'success', message: 'Geography order exported' })
    } catch {
      setOrderState({ kind: 'error', message: 'Geography order could not be exported.' })
    }
  }

  const selectOrderFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = selectedFile(event)
    if (!file) return
    setOrderState({ kind: 'reading' })
    void readFileAsText(file).then(text => {
      try {
        setOrderState({ kind: 'confirm', payload: parseWorldCountriesOrder(text) })
      } catch (error) {
        setOrderState({ kind: 'error', message: getOrderParseErrorMessage(error) })
      }
    }).catch(() => {
      setOrderState({ kind: 'error', message: 'The selected file could not be read.' })
    })
  }

  const confirmOrderImport = () => {
    if (orderState.kind !== 'confirm') return
    setOrderState({ kind: 'importing' })
    try {
      restoreWorldCountriesOrder(orderState.payload)
      setOrderState({ kind: 'success', message: 'Geography order imported' })
    } catch {
      setOrderState({ kind: 'error', message: 'Geography order could not be saved. Please verify the current order.' })
    }
  }

  const confirmOrderReset = () => {
    if (orderState.kind !== 'reset-confirm') return
    setOrderState({ kind: 'importing' })
    try {
      resetWorldCountriesOrder()
      setOrderState({ kind: 'success', message: 'Geography order reset' })
    } catch {
      setOrderState({ kind: 'error', message: 'Geography order could not be reset. Please verify the current order.' })
    }
  }

  const orderActionsDisabled = orderState.kind === 'reading'
    || orderState.kind === 'confirm'
    || orderState.kind === 'importing'
    || orderState.kind === 'reset-confirm'


  if (restoreState.kind === 'restoring' || restoreState.kind === 'incomplete' || restoreState.kind === 'complete') {
    return (
      <Overlay
        key={restoreState.kind}
        onClose={onClose}
        dismissible={false}
        ariaLabel="Restore World Countries data"
        header={<h2 className="text-lg font-semibold text-zinc-100">Restore World Countries data</h2>}
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          {restoreState.kind === 'restoring' && (
            <p role="status" className="text-sm text-zinc-300">Restoring your data. Keep this tab open.</p>
          )}
          {restoreState.kind === 'complete' && (
            <p role="status" className="text-sm text-green-300">Restore complete. Restart World Countries to open Home with your restored data.</p>
          )}
          {restoreState.kind === 'incomplete' && (
            <p role="alert" className="text-sm text-red-300">
              Your learning history and mnemonics were replaced. The remaining storage writes could not be completed. {restoreState.message}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {restoreState.kind === 'incomplete' && (
              <button type="button" onClick={() => void performRestore()} className="rounded-lg bg-cyan-600 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-500">
                Retry recovery
              </button>
            )}
            {restoreState.kind !== 'restoring' && (
              <button type="button" onClick={onRestart} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm font-semibold text-zinc-100 hover:border-cyan-600">
                Restart application
              </button>
            )}
          </div>
        </div>
      </Overlay>
    )
  }

  return (
    <Overlay
      onClose={onClose}
      ariaLabel="Settings"
      header={<h2 className="font-bold text-zinc-100 text-lg">⚙️ Settings</h2>}
      maxWidth="max-w-xl"
      bodyClassName="space-y-10"
    >
      {restoreState.kind === 'failed' && (
        <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-300">
          {restoreState.message}
        </p>
      )}
          <SettingsGroup label="World Countries">
          <section>
            <h3 className="font-semibold text-zinc-100">Flag colours</h3>
            <p className="mt-1 text-sm text-zinc-500">Choose whether Construct the Flag asks about the main flag design or every colour, including emblems.</p>
            <div className="mt-3 flex gap-2" role="group" aria-label="Flag colours">
              {(['primary', 'all'] as const).map(mode => <button key={mode} type="button"
                aria-pressed={settings.worldCountriesFlagColours === mode}
                onClick={() => update({ worldCountriesFlagColours: mode })}
                className={`rounded-lg border px-3 py-2 text-sm font-semibold ${settings.worldCountriesFlagColours === mode ? 'border-cyan-500 bg-cyan-500/15 text-cyan-200' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}`}>
                {mode === 'primary' ? 'Primary colours only' : 'Include emblem colours'}
              </button>)}
            </div>
          </section>

          <section>
            <h3 className="font-semibold text-zinc-100">Primary Country set</h3>
            <p className="mt-1 text-sm text-zinc-500">UN Member States ({UN_MEMBER_COUNTRY_IDS.length}) are always included. Add optional geopolitical groups below.</p>
            <div className="mt-4 space-y-3">
              {WORLD_COUNTRIES_ENTITY_GROUP_DEFINITIONS.map(group => {
                const checked = settings.worldCountriesIncludedEntityGroups.includes(group.id)
                return (
                  <div key={group.id} className="flex items-start justify-between gap-4 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-zinc-200">{group.label}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-500">{group.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="group relative">
                        <span
                          tabIndex={0}
                          className="flex h-8 w-8 cursor-help items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                          aria-label={`Show entities in ${group.label}`}
                          aria-describedby={`world-countries-${group.id}-members`}
                          title={`Show entities in ${group.label}`}
                        >
                          <span aria-hidden="true" className="text-base">ⓘ</span>
                        </span>
                        <div
                          id={`world-countries-${group.id}-members`}
                          role="tooltip"
                          className="pointer-events-none invisible absolute right-0 top-10 z-20 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-left opacity-0 shadow-xl transition-opacity group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Included entities</p>
                            <span className="text-xs tabular-nums text-cyan-300">{group.members.length}</span>
                          </div>
                          <ul className="mt-2 max-h-48 space-y-0.5 overflow-y-auto pr-1 text-xs leading-5 text-zinc-300">
                            {group.members.map(member => <li key={member}>{member}</li>)}
                          </ul>
                        </div>
                      </div>
                      <Switch
                        checked={checked}
                        onChange={enabled => update({
                          worldCountriesIncludedEntityGroups: enabled
                            ? [...settings.worldCountriesIncludedEntityGroups, group.id]
                            : settings.worldCountriesIncludedEntityGroups.filter(id => id !== group.id),
                        })}
                        label={`Include ${group.label}`}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="font-semibold">Voice answers</h3>
            {(['server', 'model'] as const).map(key => <label key={key} className="block">
              {key === 'server' ? 'Transcription server URL' : 'Transcription model'}
              <input className="block w-full rounded bg-zinc-900 p-2" defaultValue={voiceSetting(key)} onBlur={event => saveVoiceSetting(key, event.target.value)} />
            </label>)}
          </section>

          <section>
            <div className="flex items-center justify-between gap-4 mb-1">
              <h3 className="font-semibold text-zinc-100">Fuzzy answer matching</h3>
              <Switch
                checked={settings.worldCountriesFuzzyAnswerMatching}
                onChange={value => update({ worldCountriesFuzzyAnswerMatching: value })}
                label="World Countries fuzzy answer matching"
              />
            </div>
            <p className="text-sm text-zinc-500">
              Accept a small spelling error in typed country and capital answers only when it is unambiguous.
            </p>
          </section>

          <section>
            <h3 className="font-semibold text-zinc-100">New items per set</h3>
            <p className="text-sm text-zinc-500 mb-4">
              Maximum number of new items introduced together during Learn Countries or Learn Capitals.
              The value is captured when a multi-Subregion Learning run starts.
            </p>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="New items per set">
              {WORLD_COUNTRIES_NEW_ITEMS_PER_SET_OPTIONS.map(option => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={settings.worldCountriesNewItemsPerSet === option}
                  onClick={() => update({ worldCountriesNewItemsPerSet: option })}
                  className={`rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${settings.worldCountriesNewItemsPerSet === option ? 'border-cyan-500 bg-cyan-500/15 text-cyan-200' : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-cyan-700 hover:text-zinc-200'}`}
                >
                  {option === 'all' ? 'All' : option}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="font-semibold text-zinc-100">Transfer World Countries data</h3>
            <p className="mt-1 text-sm text-zinc-500">
              Restore or back up your learning history, mnemonics, custom ordering and preferences.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportCompleteData}
                disabled={transferState === 'exporting'}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:border-cyan-600 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {transferState === 'exporting' ? 'Exporting complete data...' : 'Export complete data'}
              </button>
              <button
                type="button"
                onClick={() => completeFileInputRef.current?.click()}
                disabled={transferState === 'exporting' || restoreState.kind === 'reading' || restoreState.kind === 'confirm'}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:border-cyan-600 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Import complete data
              </button>
              <input
                ref={completeFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={event => void selectCompleteFile(event)}
                disabled={transferState === 'exporting' || restoreState.kind === 'reading' || restoreState.kind === 'confirm'}
                className="sr-only"
                aria-label="Import World Countries complete backup"
              />
            </div>
            {restoreState.kind === 'reading' && <p role="status" className="mt-3 text-sm text-zinc-400">Reading complete backup...</p>}
            {restoreState.kind === 'error' && <p role="alert" className="mt-3 text-sm text-red-300">{restoreState.message}</p>}
            {restoreState.kind === 'confirm' && (
              <div className="mt-4 space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100" role="group" aria-labelledby="full-restore-heading">
                <h4 id="full-restore-heading" className="font-semibold">Restore complete data?</h4>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <dt>Export date</dt>
                  <dd><time dateTime={restoreState.data.exportedAt}>{new Date(restoreState.data.exportedAt).toLocaleString()}</time></dd>
                  <dt>Attempt records</dt><dd>{restoreState.data.attempts.length}</dd>
                  <dt>Mnemonics</dt><dd>{restoreState.data.mnemonics.length}</dd>
                  <dt>Source data-model version</dt><dd>{restoreState.data.sourceDataModelVersion}</dd>
                </dl>
                <p>Your current learning history, mnemonics, order, and transferred preferences will be replaced. Export your current data first if you want to keep a backup.</p>
                <p>Close all other World Countries tabs before restoring. Any learning session in progress will be abandoned.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setRestoreState({ kind: 'idle' })} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 font-semibold text-zinc-300 hover:border-zinc-500">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void performRestore(restoreState.data)}
                    disabled={transferState === 'exporting' || pwa.busy}
                    className="rounded-lg bg-amber-600 px-3 py-2 font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                  >
                    Restore complete data
                  </button>
                </div>
              </div>
            )}
            {transferState === 'error' && (
              <p role="alert" className="mt-2 text-sm text-red-300">
                World Countries data could not be exported. Please try again.
              </p>
            )}
          </section>

          <section>
            <h3 className="font-semibold text-zinc-100">Geography order</h3>
            <p className="mt-1 text-sm text-zinc-500">
              Back up or restore your custom Continent, Subregion and Country order.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportOrder}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:border-cyan-600 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Export order
              </button>
              <button
                type="button"
                onClick={() => orderFileInputRef.current?.click()}
                disabled={orderActionsDisabled}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:border-cyan-600 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Import order
              </button>
              <button
                type="button"
                onClick={() => setOrderState({ kind: 'reset-confirm' })}
                disabled={orderActionsDisabled}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:border-amber-600 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Reset Geography order
              </button>
              <input
                ref={orderFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={selectOrderFile}
                className="sr-only"
                aria-label="Import World Countries order backup"
              />
            </div>

            {orderState.kind === 'confirm' && (
              <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4" role="group" aria-labelledby="geography-order-confirm-heading">
                <h4 id="geography-order-confirm-heading" className="font-semibold text-amber-100">Import geography order?</h4>
                <p className="mt-2 text-sm leading-relaxed text-amber-100/80">
                  This replaces your current Continent, Subregion and Country ordering.
                  Learning progress, recorded Drill evidence, historical recall data, mnemonics, settings and Country-set selection are not changed.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderState({ kind: 'idle' })}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmOrderImport}
                    className="rounded-lg bg-cyan-600 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-500"
                  >
                    Import order
                  </button>
                </div>
              </div>
            )}
            {orderState.kind === 'reset-confirm' && (
              <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4" role="group" aria-labelledby="geography-order-reset-heading">
                <h4 id="geography-order-reset-heading" className="font-semibold text-amber-100">Reset Geography order?</h4>
                <p className="mt-2 text-sm leading-relaxed text-amber-100/80">
                  This removes all custom World, Continent, Subregion and Country ordering and restores the canonical defaults.
                  Learning progress, recorded Drill evidence, historical recall data and mnemonics are not changed.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderState({ kind: 'idle' })}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmOrderReset}
                    className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-500"
                  >
                    Reset Geography order
                  </button>
                </div>
              </div>
            )}
            {orderState.kind === 'reading' && <p className="mt-3 text-sm text-zinc-400" role="status">Reading backup…</p>}
            {orderState.kind === 'importing' && <p className="mt-3 text-sm text-zinc-400" role="status">Importing order…</p>}
            {orderState.kind === 'success' && <p className="mt-3 text-sm text-green-300" role="status">{orderState.message}</p>}
            {orderState.kind === 'error' && <p className="mt-3 text-sm text-red-300" role="alert">{orderState.message}</p>}
          </section>
          </SettingsGroup>

          <SettingsGroup label="App">
          <section>
            <div className="flex items-center justify-between gap-4 mb-1">
              <h3 className="font-semibold text-zinc-100">Offline mode</h3>
              <Switch
                checked={settings.offlineMode}
                onChange={v => update({ offlineMode: v })}
                label="Offline mode"
              />
            </div>
            <p className="text-sm text-zinc-500">
              When on, the app disables its automatic update checks and continues serving its cached version.
              The browser may still contact the server independently. You can also check manually below.
            </p>
          </section>

          <section>
            <div className="flex items-baseline justify-between mb-1">
              <h3 className="font-semibold text-zinc-100">App version</h3>
              <span className="text-sm font-mono tabular-nums text-violet-300">{updateStatus}</span>
            </div>
            <p className="text-sm text-zinc-500 mb-1">
              Version {pwa.version} · {pwa.buildCommit}
            </p>
            <p className="text-xs text-zinc-600 mb-4">
              Built {buildLabel}
              {pwa.lastChecked != null && ` · Last checked ${new Date(pwa.lastChecked).toLocaleTimeString()}`}
            </p>
            {pwa.restartRequired && pwa.status !== 'restart-required' && (
              <p className="text-sm text-violet-300 mb-3">Restart required</p>
            )}
            {pwa.updateError && (
              <p role="alert" className="text-sm text-rose-400 mb-3">{pwa.updateError}</p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => { void pwa.checkForUpdate() }}
                disabled={pwa.busy}
                className="px-3 min-h-[36px] rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-zinc-100 hover:border-zinc-500 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {pwa.busy ? updateStatus : 'Check for updates'}
              </button>
            </div>
          </section>
          </SettingsGroup>
    </Overlay>
  )
}

type FullRestoreState =
  | { kind: 'idle' | 'reading' | 'restoring' | 'complete' }
  | { kind: 'confirm'; data: ParsedWorldCountriesData }
  | { kind: 'error' | 'failed' | 'incomplete'; message: string }

function selectedFile(event: ChangeEvent<HTMLInputElement>): File | undefined {
  const file = event.currentTarget.files?.[0]
  event.currentTarget.value = ''
  return file
}

function restoreErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'An unexpected restore error occurred.'
}

type GeographyOrderState =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'confirm'; payload: WorldCountriesOrderBackup }
  | { kind: 'reset-confirm' }
  | { kind: 'importing' }
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string }

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

function getOrderParseErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.includes('JSON')) return 'Could not read the selected file as JSON.'
  return 'The selected file is not a supported World Countries order backup.'
}

function formatLocalDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function SettingsGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-3 mb-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{label}</h2>
        <div className="flex-1 h-px bg-zinc-800" />
      </div>
      <div className="space-y-8">{children}</div>
    </div>
  )
}
