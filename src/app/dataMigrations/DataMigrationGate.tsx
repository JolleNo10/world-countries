import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Overlay } from '@/app/layout/Overlay'
import { PWA_UPDATE_STATUS_LABELS } from '@/app/settings/pwaUpdateStatus'
import { usePwaUpdate } from '@/app/settings/usePwaUpdate'
import { readDataModelVersion, writeDataModelVersion } from './dataModelVersion'
import { resumeFullDataRestore } from './fullDataRestore'
import { APP_DATA_MIGRATIONS } from './migrationRegistry'
import { getCurrentDataModelVersion, runDataMigrations, type AppDataMigration } from './migrationRunner'

type GateState =
  | { status: 'checking-restore' }
  | { status: 'restore-error'; message: string }
  | { status: 'current' }
  | { status: 'pending' | 'running' | 'newer'; version: number }
  | { status: 'error'; version: number | null; message: string }

export interface DataMigrationGateProps {
  children: ReactNode
  /** Injectable seams keep the app-owned migration lifecycle directly testable. */
  resumeRestore?: () => Promise<void>
  migrations?: readonly AppDataMigration[]
  readVersion?: () => number
  writeVersion?: (version: number) => void | Promise<void>
}

const ignoreClose = () => undefined

function stateForVersion(version: number, currentVersion: number): GateState {
  if (version > currentVersion) return { status: 'newer', version }
  if (version === currentVersion) return { status: 'current' }
  return { status: 'pending', version }
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'An unexpected error occurred.'
}

export function DataMigrationGate({
  children,
  resumeRestore = resumeFullDataRestore,
  migrations = APP_DATA_MIGRATIONS,
  readVersion = readDataModelVersion,
  writeVersion = writeDataModelVersion,
}: DataMigrationGateProps) {
  const currentVersion = getCurrentDataModelVersion(migrations)
  const [state, setState] = useState<GateState>({ status: 'checking-restore' })
  const [recoveryAttempt, setRecoveryAttempt] = useState(0)
  const recovery = useRef<{ attempt: number; promise: Promise<void> } | null>(null)
  const running = useRef(false)

  useEffect(() => {
    if (recovery.current?.attempt !== recoveryAttempt) {
      recovery.current = {
        attempt: recoveryAttempt,
        promise: Promise.resolve().then(resumeRestore),
      }
    }
    let active = true
    void recovery.current.promise.then(() => {
      if (!active) return
      try {
        setState(stateForVersion(readVersion(), currentVersion))
      } catch (error) {
        setState({ status: 'error', version: null, message: describeError(error) })
      }
    }, error => {
      if (active) setState({ status: 'restore-error', message: describeError(error) })
    })
    return () => { active = false }
  }, [currentVersion, readVersion, recoveryAttempt, resumeRestore])

  const retryRestore = () => {
    setState({ status: 'checking-restore' })
    setRecoveryAttempt(attempt => attempt + 1)
  }

  const startUpdate = async () => {
    if (running.current || (state.status !== 'pending' && state.status !== 'error')) return
    running.current = true
    setState({ status: 'running', version: state.version ?? 0 })
    try {
      const storedVersion = readVersion()
      const currentState = stateForVersion(storedVersion, currentVersion)
      if (currentState.status === 'current' || currentState.status === 'newer') {
        setState(currentState)
        return
      }
      await runDataMigrations(storedVersion, migrations, writeVersion)
      setState({ status: 'current' })
    } catch (error) {
      setState({ status: 'error', version: null, message: describeError(error) })
    } finally {
      running.current = false
    }
  }

  if (state.status === 'current') return <>{children}</>

  if (state.status === 'checking-restore' || state.status === 'restore-error') {
    return (
      <Overlay
        key={state.status}
        onClose={ignoreClose}
        dismissible={false}
        ariaLabel="Data recovery"
        header={<h1 className="text-lg font-semibold text-zinc-100">Data recovery</h1>}
        maxWidth="max-w-xl"
      >
        {state.status === 'restore-error' ? (
          <div className="space-y-5">
            <p role="alert" className="text-sm leading-6 text-red-300">
              Data recovery could not be completed. {state.message}
            </p>
            <button type="button" onClick={retryRestore} className="rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500">
              Retry recovery
            </button>
          </div>
        ) : (
          <p role="status" className="text-sm leading-6 text-zinc-300">
            Checking for an unfinished restore. Close other World Countries tabs if this takes longer than expected.
          </p>
        )}
      </Overlay>
    )
  }

  const newerData = state.status === 'newer'
  const isRunning = state.status === 'running'
  const hasError = state.status === 'error'

  return (
    <Overlay
      onClose={ignoreClose}
      dismissible={false}
      ariaLabel="Data compatibility"
      header={<h1 className="text-lg font-semibold text-zinc-100">{newerData ? 'Update World Countries to continue' : 'Data update required'}</h1>}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        {newerData ? (
          <NewerDataRecovery />
        ) : (
          <>
            <p className="text-sm leading-6 text-zinc-300">
              This version of World Countries needs to update your saved learning data before you continue. Your existing learning history will be kept.
            </p>
            {hasError && (
              <p role="alert" className="text-sm leading-6 text-red-300">
                The data update could not be completed: {state.message}
              </p>
            )}
            {isRunning && (
              <p role="status" className="text-sm text-cyan-200">Updating your saved learning data...</p>
            )}
            <button
              type="button"
              onClick={() => void startUpdate()}
              disabled={isRunning}
              className="rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cursor-wait disabled:opacity-60"
            >
              {isRunning ? 'Updating...' : hasError ? 'Retry' : 'Update data'}
            </button>
          </>
        )}
      </div>
    </Overlay>
  )
}

function NewerDataRecovery() {
  const { status, busy, updateError, checkForUpdate } = usePwaUpdate('manual-only')

  return (
    <>
      <p role="alert" className="text-sm leading-6 text-zinc-300">
        Your saved learning data belongs to a newer version of World Countries. Update World Countries to continue. Your saved data has not been changed.
      </p>
      <p role="status" className="text-sm leading-6 text-violet-300">
        {PWA_UPDATE_STATUS_LABELS[status]}
        {status === 'up-to-date' && '. No update is currently available. World Countries still needs a version that supports your saved data.'}
      </p>
      {updateError && <p role="alert" className="text-sm leading-6 text-red-300">{updateError}</p>}
      <button
        type="button"
        onClick={() => { void checkForUpdate() }}
        disabled={busy}
        className="rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 disabled:opacity-50"
      >
        Check for updates
      </button>
    </>
  )
}
