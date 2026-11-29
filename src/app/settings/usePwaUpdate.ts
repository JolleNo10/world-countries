import { useCallback, useEffect, useSyncExternalStore } from 'react'

export type PwaUpdateStatus =
  | 'not-checked'
  | 'checking'
  | 'installing'
  | 'applying'
  | 'up-to-date'
  | 'update-ready'
  | 'failed'

interface PwaSnapshot {
  status: PwaUpdateStatus
  lastChecked: number | null
  updateError: string | null
}

export interface PwaUpdate extends PwaSnapshot {
  /** True while a bounded check, installation, or activation is in progress. */
  busy: boolean
  checkForUpdate: () => Promise<void>
  buildTime: string
  buildCommit: string
  version: string
}

const OPERATION_TIMEOUT_MS = 30_000
const INITIAL_SNAPSHOT: PwaSnapshot = { status: 'not-checked', lastChecked: null, updateError: null }

class PwaUpdateCoordinator {
  private snapshot = INITIAL_SNAPSHOT
  private listeners = new Set<() => void>()
  private registrationPromise: Promise<ServiceWorkerRegistration> | null = null
  private registration: ServiceWorkerRegistration | null = null
  private operation: Promise<void> | null = null
  private initialized = false
  private launchStarted = false
  private suspended = false
  private authorizedWorker: ServiceWorker | null = null
  private reloaded = false
  private reloadPage = () => window.location.reload()
  private serviceWorkerContainer: ServiceWorkerContainer | null = null
  private registrationUpdateListener: (() => void) | null = null
  private backgroundWorkerListener: (() => void) | null = null
  private backgroundWorker: ServiceWorker | null = null
  private installationStarted = false
  private cancelInstallationWait: (() => void) | null = null

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snapshot

  setSuspended(suspended: boolean): void {
    this.suspended = suspended
  }

  initialize(offlineMode: boolean): void {
    if (this.initialized || import.meta.env.MODE === 'development') return
    this.initialized = true
    void this.registerAndLaunch(offlineMode)
  }

  async check(): Promise<void> {
    return this.run()
  }

  private publish(snapshot: PwaSnapshot): void {
    this.snapshot = snapshot
    for (const listener of this.listeners) listener()
  }

  private setStatus(status: PwaUpdateStatus, updateError: string | null = null): void {
    this.publish({ ...this.snapshot, status, updateError })
  }

  private async registerAndLaunch(offlineMode: boolean): Promise<void> {
    if (!('serviceWorker' in navigator)) {
      this.setStatus('failed', 'Service workers are not supported in this browser.')
      return
    }
    this.serviceWorkerContainer = navigator.serviceWorker
    try {
      const registration = await this.getRegistration()
      this.observeRegistration(registration)
      this.reconcileWaiting(registration)
      if (!offlineMode && !this.launchStarted) {
        this.launchStarted = true
        await this.run()
      }
    } catch {
      this.setStatus('failed', 'The update service could not start.')
    }
  }

  private getRegistration(): Promise<ServiceWorkerRegistration> {
    if (import.meta.env.MODE === 'development') {
      return Promise.reject(new Error('Service worker updates are unavailable in development.'))
    }
    if (this.registrationPromise) return this.registrationPromise
    this.registrationPromise = this.withTimeout((async () => {
      const existing = await navigator.serviceWorker.getRegistration('/')
      const registration = existing ?? await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      this.registration = registration
      return registration
    })(), 'Service worker registration timed out.').catch(error => {
      this.registrationPromise = null
      throw error
    })
    return this.registrationPromise
  }

  private observeRegistration(registration: ServiceWorkerRegistration): void {
    if (this.registrationUpdateListener) return
    this.registrationUpdateListener = () => {
      const worker = registration.installing
      if (worker) this.observeBackgroundWorker(registration, worker)
      this.reconcileWaiting(registration)
    }
    registration.addEventListener('updatefound', this.registrationUpdateListener)
    if (registration.installing) this.observeBackgroundWorker(registration, registration.installing)
  }

  private observeBackgroundWorker(registration: ServiceWorkerRegistration, worker: ServiceWorker): void {
    this.installationStarted = true
    if (this.backgroundWorker === worker) return
    if (this.backgroundWorker && this.backgroundWorkerListener) {
      this.backgroundWorker.removeEventListener('statechange', this.backgroundWorkerListener)
    }
    this.backgroundWorker = worker
    this.backgroundWorkerListener = () => {
      if (worker.state === 'installed' && registration.active && !this.operation) {
        this.setStatus('update-ready')
      }
      if (worker.state === 'redundant') this.reconcileWaiting(registration)
    }
    worker.addEventListener('statechange', this.backgroundWorkerListener)
  }

  private reconcileWaiting(registration: ServiceWorkerRegistration): void {
    if (registration.waiting && registration.active && !this.operation) this.setStatus('update-ready')
  }

  private run(): Promise<void> {
    if (this.operation) return this.operation
    const operation = this.performOperation()
    this.operation = operation
    const cleanup = () => {
      if (this.operation === operation) this.operation = null
      this.cancelInstallationWait?.()
      this.cancelInstallationWait = null
    }
    void operation.then(cleanup, cleanup)
    return operation
  }

  private async performOperation(): Promise<void> {
    this.setStatus('checking')
    let registration: ServiceWorkerRegistration
    try {
      registration = this.registration ?? await this.getRegistration()
      this.registration = registration
      this.observeRegistration(registration)
      const hadActiveWorker = registration.active !== null

      if (registration.waiting && hadActiveWorker) {
        await this.applyUpdate(registration.waiting)
        return
      }

      this.installationStarted = registration.installing !== null
      this.setStatus(registration.installing ? 'installing' : 'checking')
      const install = this.observeInstall(registration)
      await this.withTimeout(registration.update(), 'The update check timed out.')

      // update() only says the browser finished its request. Reconcile the native
      // registration and, when needed, wait for the worker lifecycle itself.
      if (registration.waiting && hadActiveWorker) {
        await this.applyUpdate(registration.waiting)
        this.markChecked()
        return
      }
      if (registration.installing || this.installationStarted) {
        this.setStatus('installing')
        const result = await install
        if (result === 'failed') throw new Error('The new service worker failed to install.')
      }
      if (registration.waiting && hadActiveWorker) {
        await this.applyUpdate(registration.waiting)
        this.markChecked()
        return
      }
      this.publish({ status: 'up-to-date', lastChecked: Date.now(), updateError: null })
    } catch (error) {
      this.authorizedWorker = null
      this.setStatus('failed', this.errorMessage(error))
    }
  }

  private observeInstall(registration: ServiceWorkerRegistration): Promise<'installed' | 'failed'> {
    return new Promise(resolve => {
      let worker: ServiceWorker | null = null
      let timeout: number | null = null
      let settled = false
      const cleanup = () => {
        registration.removeEventListener('updatefound', onUpdateFound)
        worker?.removeEventListener('statechange', onStateChange)
        if (timeout !== null) window.clearTimeout(timeout)
        if (this.cancelInstallationWait === cancel) this.cancelInstallationWait = null
      }
      const finish = (result: 'installed' | 'failed') => {
        if (settled) return
        settled = true
        cleanup()
        resolve(result)
      }
      const cancel = () => finish('failed')
      const onStateChange = () => {
        if (worker?.state === 'installed') finish('installed')
        else if (worker?.state === 'redundant') finish('failed')
      }
      const attach = (candidate: ServiceWorker | null) => {
        if (!candidate || candidate === worker || settled) return
        worker?.removeEventListener('statechange', onStateChange)
        worker = candidate
        this.installationStarted = true
        this.observeBackgroundWorker(registration, candidate)
        worker.addEventListener('statechange', onStateChange)
        timeout = window.setTimeout(() => finish('failed'), OPERATION_TIMEOUT_MS)
        onStateChange()
      }
      const onUpdateFound = () => attach(registration.installing)
      this.cancelInstallationWait = cancel
      registration.addEventListener('updatefound', onUpdateFound)
      attach(registration.installing)
    })
  }

  private async applyUpdate(worker: ServiceWorker): Promise<void> {
    if (worker.state === 'redundant') throw new Error('The new service worker is already redundant.')
    if (this.suspended) {
      this.setStatus('update-ready')
      return
    }
    this.setStatus('applying')
    this.authorizedWorker = worker
    const container = this.serviceWorkerContainer ?? navigator.serviceWorker
    try {
      await new Promise<void>((resolve, reject) => {
        let timeout: number | null = null
        const cleanup = () => {
          container.removeEventListener('controllerchange', onControllerChange)
          worker.removeEventListener('statechange', onWorkerStateChange)
          if (timeout !== null) window.clearTimeout(timeout)
        }
        const onControllerChange = () => {
          if (this.suspended) {
            cleanup()
            this.authorizedWorker = null
            this.setStatus('update-ready')
            reject(new Error('Update application was suspended.'))
            return
          }
          if (container.controller !== worker || this.authorizedWorker !== worker) return
          cleanup()
          this.authorizedWorker = null
          if (!this.reloaded) {
            this.reloaded = true
            this.reloadPage()
          }
          resolve()
        }
        const onWorkerStateChange = () => {
          if (worker.state === 'redundant') {
            cleanup()
            reject(new Error('The new service worker became redundant before activation.'))
          }
        }
        container.addEventListener('controllerchange', onControllerChange)
        worker.addEventListener('statechange', onWorkerStateChange)
        timeout = window.setTimeout(() => {
          cleanup()
          reject(new Error('The service worker activation timed out.'))
        }, OPERATION_TIMEOUT_MS)
        if (this.suspended) {
          cleanup()
          this.authorizedWorker = null
          this.setStatus('update-ready')
          reject(new Error('Update application was suspended.'))
          return
        }
        try {
          worker.postMessage({ type: 'SKIP_WAITING' })
        } catch (error) {
          cleanup()
          reject(error)
        }
      })
      this.markChecked()
    } finally {
      this.authorizedWorker = null
    }
  }

  private markChecked(): void {
    this.publish({ status: this.snapshot.status, lastChecked: Date.now(), updateError: null })
  }

  private withTimeout<T>(promise: Promise<T>, message: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error(message)), OPERATION_TIMEOUT_MS)
      promise.then(
        value => { window.clearTimeout(timeout); resolve(value) },
        error => { window.clearTimeout(timeout); reject(error) },
      )
    })
  }

  private errorMessage(error: unknown): string {
    if (error instanceof Error && error.message.includes('development')) return error.message
    if (error instanceof Error && error.message.includes('timed out')) return error.message
    if (error instanceof Error && error.message.includes('install')) return error.message
    if (error instanceof Error && error.message.includes('activation')) return error.message
    return 'Could not contact the update service.'
  }

  setReloadForTests(reload: () => void): void {
    this.reloadPage = reload
  }

  resetForTests(): void {
    if (this.registrationUpdateListener) this.registration?.removeEventListener('updatefound', this.registrationUpdateListener)
    if (this.backgroundWorker && this.backgroundWorkerListener) this.backgroundWorker.removeEventListener('statechange', this.backgroundWorkerListener)
    this.snapshot = INITIAL_SNAPSHOT
    this.listeners.clear()
    this.registrationPromise = null
    this.registration = null
    this.operation = null
    this.initialized = false
    this.launchStarted = false
    this.suspended = false
    this.authorizedWorker = null
    this.reloaded = false
    this.reloadPage = () => window.location.reload()
    this.serviceWorkerContainer = null
    this.registrationUpdateListener = null
    this.backgroundWorkerListener = null
    this.backgroundWorker = null
    this.installationStarted = false
    this.cancelInstallationWait?.()
    this.cancelInstallationWait = null
  }
}

const coordinator = new PwaUpdateCoordinator()

/** @internal Lifecycle-test reset; production code should use the hook. */
export function __resetPwaUpdateForTests(): void {
  coordinator.resetForTests()
}

/** @internal Allows lifecycle tests to observe reload requests in jsdom. */
export function __setPwaReloadForTests(reload: () => void): void {
  coordinator.setReloadForTests(reload)
}

export function usePwaUpdate(offlineMode: boolean, suspendAutoApply = false): PwaUpdate {
  const snapshot = useSyncExternalStore(coordinator.subscribe, coordinator.getSnapshot, coordinator.getSnapshot)
  coordinator.setSuspended(suspendAutoApply)

  useEffect(() => {
    coordinator.initialize(offlineMode)
  }, [offlineMode])

  const checkForUpdate = useCallback(() => coordinator.check(), [])
  const busy = snapshot.status === 'checking' || snapshot.status === 'installing' || snapshot.status === 'applying'
  return {
    ...snapshot,
    busy,
    checkForUpdate,
    buildTime: __BUILD_TIME__,
    buildCommit: __BUILD_COMMIT__,
    version: __APP_VERSION__,
  }
}
