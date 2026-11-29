import { useLayoutEffect, useSyncExternalStore } from 'react'

/** Controls launch checking while both policies keep registration and manual checks. */
type PwaUpdatePolicy = 'automatic' | 'manual-only'

export type PwaUpdateStatus =
  | 'not-checked'
  | 'checking'
  | 'installing'
  | 'applying'
  | 'up-to-date'
  | 'update-ready'
  | 'failed'
  | 'restart-required'

interface PwaSnapshot {
  status: PwaUpdateStatus
  restartRequired: boolean
  lastChecked: number | null
  updateError: string | null
}

export interface PwaUpdate extends PwaSnapshot {
  /** True while a bounded check, installation, or activation is in progress. */
  busy: boolean
  checkForUpdate: () => Promise<void>
  tryBeginRestore: () => boolean
  endRestore: () => void
  buildTime: string
  buildCommit: string
  version: string
}

const OPERATION_TIMEOUT_MS = 30_000
const INITIAL_SNAPSHOT: PwaSnapshot = { status: 'not-checked', restartRequired: false, lastChecked: null, updateError: null }

class PwaUpdateCoordinator {
  private snapshot = INITIAL_SNAPSHOT
  private listeners = new Set<() => void>()
  private container: ServiceWorkerContainer | null = null
  private registrationPromise: Promise<ServiceWorkerRegistration> | null = null
  private registrationAttempt = 0
  private registration: ServiceWorkerRegistration | null = null
  private observedWorkers = new Set<ServiceWorker>()
  private runningWorker: ServiceWorker | null = null
  private hasBeenControlled = false
  private ownership: 'idle' | 'updating' | 'restoring' = 'idle'
  private operation: Promise<void> | null = null
  private initialized = false
  private policy: PwaUpdatePolicy = 'manual-only'
  private manualCheckRequested = false
  private reloadRequested = false

  constructor(private reloadPage = () => window.location.reload()) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snapshot

  tryBeginRestore = (): boolean => {
    if (this.ownership !== 'idle') return false
    this.ownership = 'restoring'
    return true
  }

  endRestore = (): void => {
    if (this.ownership === 'restoring') this.ownership = 'idle'
  }

  initialize(policy: PwaUpdatePolicy): void {
    this.policy = policy
    this.bootstrap()
    if (this.initialized || import.meta.env.MODE === 'development') return
    this.initialized = true
    // Capture control before getRegistration() or register() yields.
    void this.getRegistration().then(() => {
      if (this.policy === 'automatic' && !this.manualCheckRequested) void this.run(false)
    }, error => {
      if (this.ownership !== 'updating') this.reportError(error)
    })
  }

  check = (): Promise<void> => {
    this.manualCheckRequested = true
    return this.run(true)
  }

  private publish(changes: Partial<PwaSnapshot>): void {
    const next = { ...this.snapshot, ...changes }
    if (next.status === this.snapshot.status && next.lastChecked === this.snapshot.lastChecked
      && next.updateError === this.snapshot.updateError && next.restartRequired === this.snapshot.restartRequired) return
    this.snapshot = next
    for (const listener of this.listeners) listener()
  }

  private getRegistration(): Promise<ServiceWorkerRegistration> {
    if (import.meta.env.MODE === 'development') {
      return Promise.reject(new UpdateFailure('Service worker updates are unavailable in development.'))
    }
    this.bootstrap()
    const container = this.container
    if (!container) return Promise.reject(new UpdateFailure('Service workers are not supported in this browser.'))
    if (!this.registrationPromise) {
      const attempt = ++this.registrationAttempt
      const registration = container.getRegistration('/').then(existing => {
        if (attempt !== this.registrationAttempt) {
          throw new UpdateFailure('The service worker registration attempt expired.')
        }
        return existing ?? container.register('/sw.js', { scope: '/' })
      }).then(registration => {
        if (attempt !== this.registrationAttempt) {
          throw new UpdateFailure('The service worker registration attempt expired.')
        }
        this.registration = registration
        registration.addEventListener('updatefound', this.reconcileLifecycle)
        this.reconcileLifecycle()
        return registration
      })
      let sharedAttempt!: Promise<ServiceWorkerRegistration>
      sharedAttempt = this.withTimeout(registration, 'Service worker registration timed out.').catch(error => {
        if (this.registrationPromise === sharedAttempt) {
          this.registrationPromise = null
          // Invalidate the underlying request too: it may complete after this timeout.
          this.registrationAttempt += 1
        }
        if (error instanceof UpdateFailure) throw error
        throw new UpdateFailure('The update service could not start.')
      })
      this.registrationPromise = sharedAttempt
    }
    return this.registrationPromise
  }

  bootstrap(): void {
    if (this.container || import.meta.env.MODE === 'development') return
    const container = navigator.serviceWorker
    if (!container) return
    this.container = container
    this.runningWorker = container.controller
    this.hasBeenControlled = Boolean(container.controller)
    container.addEventListener('controllerchange', this.reconcileLifecycle)
    this.reconcileLifecycle()
  }

  private reconcileLifecycle = (): void => {
    const controller = this.container?.controller
    this.hasBeenControlled ||= Boolean(controller)
    const active = this.registration?.active
    // The first worker establishes the baseline, including on uncontrolled pages.
    this.runningWorker ??= controller ?? active ?? null
    const restartRequired = this.snapshot.restartRequired
      || Boolean(this.runningWorker && (
        (controller && controller !== this.runningWorker)
        || (active?.state === 'activated' && active !== this.runningWorker)
      ))

    // Observe the current slots for their lifetime, even after an operation times out.
    const workers = new Set([this.registration?.installing, this.registration?.waiting, active, controller])
    for (const worker of this.observedWorkers) {
      if (workers.has(worker)) continue
      worker.removeEventListener('statechange', this.reconcileLifecycle)
      this.observedWorkers.delete(worker)
    }
    for (const worker of workers) {
      if (!worker || this.observedWorkers.has(worker)) continue
      worker.addEventListener('statechange', this.reconcileLifecycle)
      this.observedWorkers.add(worker)
    }
    if (this.ownership === 'updating') this.publish({ restartRequired })
    else this.publishIdleStatus({ restartRequired })
  }

  private waitingReplacement(): ServiceWorker | null {
    const waiting = this.registration?.waiting
    return this.runningWorker && waiting?.state === 'installed' && waiting !== this.runningWorker ? waiting : null
  }

  private publishIdleStatus(changes: Partial<PwaSnapshot>): void {
    const { restartRequired, updateError, lastChecked } = { ...this.snapshot, ...changes }
    let status: PwaUpdateStatus = 'not-checked'
    if (restartRequired) status = 'restart-required'
    else if (updateError) status = 'failed'
    else if (this.waitingReplacement()) status = 'update-ready'
    else if (lastChecked !== null) status = 'up-to-date'
    this.publish({ ...changes, status })
  }

  private run(manual: boolean): Promise<void> {
    if (this.ownership !== 'idle') return this.operation ?? Promise.resolve()
    // Acquire before publishing or invoking any browser APIs.
    this.ownership = 'updating'
    const operation = Promise.resolve().then(() => this.performOperation(manual)).finally(() => {
      this.operation = null
      // Navigation is asynchronous. Keep restoration locked out until it happens.
      if (this.reloadRequested) return
      this.ownership = 'idle'
      this.reconcileLifecycle()
    })
    this.operation = operation
    this.publish({ status: 'checking', updateError: null })
    return operation
  }

  private async performOperation(manual: boolean): Promise<void> {
    try {
      const registration = this.registration ?? await this.getRegistration()
      this.reconcileLifecycle()
      const waiting = this.waitingReplacement()
      if (waiting) {
        await this.applyUpdate(registration, waiting)
        return
      }
      if (this.snapshot.restartRequired) {
        // Active can precede control or never claim an uncontrolled client.
        const replacement = registration.active !== this.runningWorker
          ? registration.active ?? this.container?.controller
          : this.container?.controller
        if (manual && replacement && replacement !== this.runningWorker) {
          if (replacement.state === 'activated') this.requestReload()
          else if (replacement.state === 'activating') await this.applyUpdate(registration, replacement)
        }
        return
      }

      await this.observeInstall(registration)
      this.reconcileLifecycle()
      const installed = this.waitingReplacement()
      if (installed) {
        await this.applyUpdate(registration, installed)
        return
      }
      const active = registration.active
      if (active?.state === 'activating' && active !== this.runningWorker) {
        // Another client advanced the replacement. Observe the result without
        // granting reload authorization to that client or its worker.
        await this.waitForWorker(active, () => {
          if (active.state === 'redundant') throw new UpdateFailure('The new service worker failed to activate.')
          return active.state === 'activated'
        }, 'The service worker activation timed out.')
        this.reconcileLifecycle()
      }
      this.publish({ lastChecked: Date.now() })
    } catch (error) {
      this.reportError(error)
    }
  }

  private async observeInstall(registration: ServiceWorkerRegistration): Promise<void> {
    // Keep the candidate local to this check. update() can resolve before install
    // completes or after the candidate has already moved out of installing.
    let worker = registration.installing ?? registration.waiting
    const observeInstalling = () => {
      worker = registration.installing ?? registration.waiting ?? worker
      if (worker?.state === 'installing') this.publish({ status: 'installing' })
    }
    registration.addEventListener('updatefound', observeInstalling)
    try {
      observeInstalling()
      if (!worker) await this.withTimeout(registration.update(), 'The update check timed out.')
      observeInstalling()
      const candidate = worker
      if (!candidate) return
      await this.waitForWorker(candidate, () => {
        switch (candidate.state) {
          case 'installed':
          case 'activating':
          case 'activated':
            return true
          case 'redundant':
            throw new UpdateFailure('The new service worker failed to install.')
          default:
            return false
        }
      }, 'The service worker installation timed out.')
    } finally {
      registration.removeEventListener('updatefound', observeInstalling)
    }
  }

  private async applyUpdate(registration: ServiceWorkerRegistration, worker: ServiceWorker): Promise<void> {
    const container = this.container!
    const requiresControl = this.hasBeenControlled || Boolean(container.controller)
    this.publish({ status: 'applying' })
    await this.waitForWorker(worker, () => {
      this.reconcileLifecycle()
      if (worker.state === 'redundant') {
        throw new UpdateFailure('The new service worker became redundant before activation.')
      }
      return worker.state === 'activated' && registration.active === worker
        && (container.controller === worker || (!requiresControl && !container.controller))
    }, 'The service worker activation timed out.', () => {
      // It may already be activating by the time the listeners are attached.
      if (registration.waiting !== worker || worker.state !== 'installed') return
      try {
        worker.postMessage({ type: 'SKIP_WAITING' })
      } catch {
        throw new UpdateFailure('Could not request service worker activation.')
      }
    }, container)
    this.requestReload()
  }

  private requestReload(): void {
    if (this.reloadRequested) return
    this.reloadRequested = true
    this.publish({ status: 'applying', lastChecked: Date.now() })
    try {
      this.reloadPage()
    } catch {
      this.reloadRequested = false
      throw new UpdateFailure('Could not restart the application.')
    }
  }

  private async waitForWorker(
    worker: ServiceWorker,
    isReady: () => boolean,
    timeoutMessage: string,
    start?: () => void,
    container?: ServiceWorkerContainer,
  ): Promise<void> {
    let reconcile!: () => void
    try {
      const wait = new Promise<void>((resolve, reject) => {
        reconcile = () => {
          try {
            if (!isReady()) return
            resolve()
          } catch (error) {
            reject(error)
          }
        }
        worker.addEventListener('statechange', reconcile)
        container?.addEventListener('controllerchange', reconcile)
        if (isReady()) resolve()
        else {
          start?.()
          reconcile()
        }
      })
      await this.withTimeout(wait, timeoutMessage)
    } finally {
      worker.removeEventListener('statechange', reconcile)
      container?.removeEventListener('controllerchange', reconcile)
    }
  }

  private async withTimeout<T>(promise: Promise<T>, message: string): Promise<T> {
    let timeout: number | undefined
    try {
      return await Promise.race([promise, new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new UpdateFailure(message)), OPERATION_TIMEOUT_MS)
      })])
    } finally {
      window.clearTimeout(timeout)
    }
  }

  private reportError(error: unknown): void {
    const updateError = error instanceof UpdateFailure ? error.message : 'Could not contact the update service.'
    if (this.ownership === 'updating') this.publish({ updateError })
    else this.publishIdleStatus({ updateError })
  }

  dispose(): void {
    this.container?.removeEventListener('controllerchange', this.reconcileLifecycle)
    this.registration?.removeEventListener('updatefound', this.reconcileLifecycle)
    for (const worker of this.observedWorkers) worker.removeEventListener('statechange', this.reconcileLifecycle)
  }
}

class UpdateFailure extends Error {}
let coordinator = new PwaUpdateCoordinator()

/** Establishes passive service-worker lifecycle observation before app startup. */
export function bootstrapPwaUpdateLifecycle(): void {
  coordinator.bootstrap()
}

/** @internal Lifecycle-test reset; production code should use the hook. */
export function __resetPwaUpdateForTests(): void {
  coordinator.dispose()
  coordinator = new PwaUpdateCoordinator()
}

/** @internal Allows lifecycle tests to observe reload requests in jsdom. */
export function __setPwaReloadForTests(reload: () => void): void {
  coordinator.dispose()
  coordinator = new PwaUpdateCoordinator(reload)
}

export function usePwaUpdate(policy: PwaUpdatePolicy): PwaUpdate {
  const snapshot = useSyncExternalStore(coordinator.subscribe, coordinator.getSnapshot, coordinator.getSnapshot)

  // Publish committed policy before a pending registration can complete.
  useLayoutEffect(() => {
    coordinator.initialize(policy)
  }, [policy])

  const busy = snapshot.status === 'checking' || snapshot.status === 'installing' || snapshot.status === 'applying'
  return {
    ...snapshot,
    busy,
    checkForUpdate: coordinator.check,
    tryBeginRestore: coordinator.tryBeginRestore,
    endRestore: coordinator.endRestore,
    buildTime: __BUILD_TIME__,
    buildCommit: __BUILD_COMMIT__,
    version: __APP_VERSION__,
  }
}
