// @vitest-environment jsdom

import { act, createElement, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bootstrapPwaUpdateLifecycle, __resetPwaUpdateForTests, __setPwaReloadForTests, usePwaUpdate } from './usePwaUpdate'

class MockWorker extends EventTarget {
  readonly scriptURL = 'https://countries.test/sw.js'
  state: ServiceWorkerState = 'installing'

  get native(): ServiceWorker { return this as unknown as ServiceWorker }
  postMessage = vi.fn<(message: unknown) => void>()

  setState(state: ServiceWorkerState): void {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

class MockRegistration extends EventTarget {
  active: ServiceWorker | null = null
  waiting: ServiceWorker | null = null
  installing: ServiceWorker | null = null
  update = vi.fn(async (): Promise<void> => undefined)
}

class MockContainer extends EventTarget {
  controller: ServiceWorker | null = null
  getRegistration = vi.fn(async () => registration as unknown as ServiceWorkerRegistration)
  register = vi.fn(async () => registration as unknown as ServiceWorkerRegistration)
}

let registration: MockRegistration
let container: MockContainer
let root: Root | null
let mount: HTMLDivElement
let latest: ReturnType<typeof usePwaUpdate>
let reload: ReturnType<typeof vi.fn>

function Probe({ offlineMode = true }: { offlineMode?: boolean }) {
  latest = usePwaUpdate(offlineMode ? 'manual-only' : 'automatic')
  return createElement('div', { 'data-status': latest.status }, latest.status)
}

function render(options: { offlineMode?: boolean; strict?: boolean } = {}): void {
  mount = document.createElement('div')
  document.body.append(mount)
  root = createRoot(mount)
  const probe = createElement(Probe, options)
  act(() => root?.render(options.strict ? createElement(StrictMode, null, probe) : probe))
}

async function settle(): Promise<void> {
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
}

function activeWorker(): MockWorker {
  const worker = new MockWorker()
  worker.state = 'activated'
  return worker
}

function install(worker: MockWorker): void {
  registration.installing = worker.native
  registration.dispatchEvent(new Event('updatefound'))
}

function finishInstall(worker: MockWorker): void {
  registration.installing = null
  registration.waiting = worker.native
  worker.setState('installed')
}

function activate(worker: MockWorker, claim = false): void {
  registration.installing = null
  registration.waiting = null
  registration.active = worker.native
  if (claim) setController(worker)
  worker.setState('activated')
}

function setController(worker: MockWorker): void {
  container.controller = worker.native
  container.dispatchEvent(new Event('controllerchange'))
}

function status(): string {
  return mount.querySelector('[data-status]')?.getAttribute('data-status') ?? ''
}

beforeEach(() => {
  __resetPwaUpdateForTests()
  registration = new MockRegistration()
  container = new MockContainer()
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container })
  reload = vi.fn()
  __setPwaReloadForTests(reload)
  vi.stubGlobal('__BUILD_TIME__', '2026-01-01T00:00:00.000Z')
  vi.stubGlobal('__BUILD_COMMIT__', 'test')
  vi.stubGlobal('__APP_VERSION__', 'test')
})

afterEach(() => {
  act(() => root?.unmount())
  root = null
  __resetPwaUpdateForTests()
  document.body.replaceChildren()
  Reflect.deleteProperty(navigator, 'serviceWorker')
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('PWA update lifecycle', () => {
  it('reports unsupported service workers and still allows restoration', async () => {
    Reflect.deleteProperty(navigator, 'serviceWorker')
    render({ offlineMode: false })
    await settle()
    expect(status()).toBe('failed')
    expect(latest.updateError).toContain('not supported')
    expect(latest.tryBeginRestore()).toBe(true)
  })

  it('reuses an existing registration on offline launch without an explicit check', async () => {
    registration.active = activeWorker().native
    render()
    await settle()
    expect(container.getRegistration).toHaveBeenCalledOnce()
    expect(container.register).not.toHaveBeenCalled()
    expect(registration.update).not.toHaveBeenCalled()
    expect(status()).toBe('not-checked')
  })

  it('registers for first-time offline availability without checking in offline mode', async () => {
    container.getRegistration.mockResolvedValueOnce(null as unknown as ServiceWorkerRegistration)
    container.register.mockResolvedValueOnce(registration as unknown as ServiceWorkerRegistration)
    render({ offlineMode: true })
    await settle()
    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
    expect(registration.update).not.toHaveBeenCalled()
  })

  it.each([true, false])('uses the latest offline policy %s when registration completes', async offlineMode => {
    registration.active = activeWorker().native
    let finishRegistration!: () => void
    container.getRegistration.mockImplementationOnce(() => new Promise(resolve => {
      finishRegistration = () => resolve(registration as unknown as ServiceWorkerRegistration)
    }))
    render({ offlineMode: !offlineMode })
    act(() => root?.render(createElement(Probe, { offlineMode })))
    expect(registration.update).not.toHaveBeenCalled()

    await act(async () => { finishRegistration() })

    expect(container.getRegistration).toHaveBeenCalledOnce()
    expect(registration.update).toHaveBeenCalledTimes(offlineMode ? 0 : 1)
    expect(status()).toBe(offlineMode ? 'not-checked' : 'up-to-date')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not launch a check when offline mode is disabled after registration', async () => {
    registration.active = activeWorker().native
    render()
    await settle()

    act(() => root?.render(createElement(Probe, { offlineMode: false })))
    await settle()

    expect(registration.update).not.toHaveBeenCalled()
    expect(status()).toBe('not-checked')
  })

  it('continues an authorized launch update when offline mode changes', async () => {
    registration.active = activeWorker().native
    container.controller = registration.active
    const replacement = new MockWorker()
    finishInstall(replacement)

    render({ offlineMode: false })
    await settle()
    expect(status()).toBe('applying')
    expect(replacement.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })

    act(() => root?.render(createElement(Probe, { offlineMode: true })))
    expect(reload).not.toHaveBeenCalled()

    await act(async () => { activate(replacement, true); await Promise.resolve() })
    expect(replacement.postMessage).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('uses the manual check in place of an overlapping launch check', async () => {
    registration.active = activeWorker().native
    let finishRegistration!: () => void
    container.getRegistration.mockImplementationOnce(() => new Promise(resolve => {
      finishRegistration = () => resolve(registration as unknown as ServiceWorkerRegistration)
    }))
    render({ offlineMode: false })
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })

    await act(async () => { finishRegistration(); await operation })

    expect(container.getRegistration).toHaveBeenCalledOnce()
    expect(registration.update).toHaveBeenCalledOnce()
    expect(status()).toBe('up-to-date')
  })

  it('reports a successful manual check as up to date when no replacement exists', async () => {
    registration.active = activeWorker().native
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await act(async () => { await operation })
    expect(status()).toBe('up-to-date')
    expect(latest.lastChecked).not.toBeNull()
    expect(reload).not.toHaveBeenCalled()
  })

  it('checks once on online launch and does not reload when current', async () => {
    registration.active = activeWorker().native
    render({ offlineMode: false })
    await settle()
    expect(registration.update).toHaveBeenCalledOnce()
    expect(status()).toBe('up-to-date')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload when a later background discovery follows a successful no-update check', async () => {
    registration.active = activeWorker().native
    render({ offlineMode: false })
    await settle()
    const replacement = new MockWorker()
    registration.installing = replacement.native
    act(() => {
      install(replacement)
      finishInstall(replacement)
    })
    await settle()
    expect(status()).toBe('update-ready')
    expect(replacement.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('manually applies a previously waiting update and reloads only after it controls the page', async () => {
    registration.active = activeWorker().native
    container.controller = registration.active
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement.native
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    expect(replacement.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(status()).toBe('applying')
    expect(reload).not.toHaveBeenCalled()
    await act(async () => {
      activate(replacement)
      await Promise.resolve()
      expect(reload).not.toHaveBeenCalled()
      setController(replacement)
      await operation
    })
    expect(reload).toHaveBeenCalledOnce()
  })

  it('discovers an installing update and waits for installation before requesting activation', async () => {
    registration.active = activeWorker().native
    let finishUpdate!: () => void
    registration.update.mockImplementationOnce(() => new Promise<void>(resolve => { finishUpdate = resolve }))
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    const replacement = new MockWorker()
    act(() => { install(replacement); finishUpdate() })
    await settle()
    expect(status()).toBe('installing')
    expect(replacement.postMessage).not.toHaveBeenCalled()
    await act(async () => {
      finishInstall(replacement)
      await Promise.resolve()
    })
    await settle()
    expect(replacement.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(status()).toBe('applying')
    await act(async () => { activate(replacement, true); await operation })
    expect(reload).toHaveBeenCalledOnce()
  })

  it('does not reload for the initial service worker installation', async () => {
    let finishUpdate!: () => void
    registration.update.mockImplementationOnce(() => new Promise<void>(resolve => { finishUpdate = resolve }))
    render({ offlineMode: false })
    await settle()
    const initial = new MockWorker()
    act(() => { install(initial); finishUpdate() })
    await settle()
    expect(status()).toBe('installing')
    await act(async () => {
      finishInstall(initial)
      activate(initial)
      await Promise.resolve()
    })
    await settle()
    expect(status()).toBe('up-to-date')
    expect(initial.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps the cached app usable after a network failure', async () => {
    registration.active = activeWorker().native
    registration.update.mockRejectedValueOnce(new Error('offline'))
    render({ offlineMode: false })
    await settle()
    expect(status()).toBe('failed')
    expect(latest.updateError).toBe('Could not contact the update service.')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reports an installation failure without reloading', async () => {
    registration.active = activeWorker().native
    let finishUpdate!: () => void
    registration.update.mockImplementationOnce(() => new Promise<void>(resolve => { finishUpdate = resolve }))
    render({ offlineMode: false })
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    const replacement = new MockWorker()
    act(() => { install(replacement); finishUpdate() })
    await settle()
    await act(async () => { replacement.setState('redundant'); await operation })
    expect(status()).toBe('failed')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reports activation failure without reloading', async () => {
    registration.active = activeWorker().native
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement.native
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    await act(async () => { replacement.setState('redundant'); await operation })
    expect(status()).toBe('failed')
    expect(latest.updateError).toContain('redundant')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not let a failed check authorize a later background update', async () => {
    registration.active = activeWorker().native
    registration.update.mockRejectedValueOnce(new Error('offline'))
    render({ offlineMode: false })
    await settle()
    const replacement = new MockWorker()
    registration.installing = replacement.native
    act(() => {
      install(replacement)
      finishInstall(replacement)
    })
    expect(reload).not.toHaveBeenCalled()
    expect(replacement.postMessage).not.toHaveBeenCalled()
  })

  it('prevents overlapping manual checks', async () => {
    let finishUpdate!: () => void
    registration.update.mockImplementationOnce(() => new Promise<void>(resolve => { finishUpdate = resolve }))
    render()
    await settle()
    let first!: Promise<void>
    let second!: Promise<void>
    act(() => {
      first = latest.checkForUpdate()
      expect(latest.busy).toBe(false)
      expect(latest.tryBeginRestore()).toBe(false)
      second = latest.checkForUpdate()
    })
    await settle()
    expect(registration.update).toHaveBeenCalledOnce()
    await act(async () => { finishUpdate(); await Promise.all([first, second]) })
    expect(status()).toBe('up-to-date')
  })

  it('shares registration and the launch check across StrictMode effect remounts', async () => {
    container.getRegistration.mockResolvedValueOnce(null as unknown as ServiceWorkerRegistration)
    container.register.mockResolvedValueOnce(registration as unknown as ServiceWorkerRegistration)
    registration.active = activeWorker().native
    vi.spyOn(container, 'addEventListener')
    vi.spyOn(registration, 'addEventListener')
    render({ offlineMode: false, strict: true })
    await settle()
    expect(container.getRegistration).toHaveBeenCalledOnce()
    expect(container.addEventListener).toHaveBeenCalledTimes(1)
    expect(registration.addEventListener).toHaveBeenCalledTimes(2)
    expect(container.register).toHaveBeenCalledOnce()
    expect(registration.update).toHaveBeenCalledOnce()
  })

  it('leaves a waiting update available during restoration for a later manual operation', async () => {
    registration.active = activeWorker().native
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement.native
    render({ offlineMode: false })
    expect(latest.tryBeginRestore()).toBe(true)
    await settle()
    expect(status()).toBe('update-ready')
    expect(replacement.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    await latest.checkForUpdate()
    expect(registration.update).not.toHaveBeenCalled()
    expect(replacement.postMessage).not.toHaveBeenCalled()
    latest.endRestore()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    expect(replacement.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    await act(async () => { activate(replacement, true); await operation })
    expect(reload).toHaveBeenCalledOnce()
  })

  it('does not reload on initial controller acquisition', async () => {
    render()
    await settle()
    act(() => setController(activeWorker()))
    expect(status()).toBe('not-checked')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads exactly once after an authorized worker controls the page', async () => {
    registration.active = activeWorker().native
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement.native
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    await act(async () => {
      activate(replacement, true)
      container.dispatchEvent(new Event('controllerchange'))
      await operation
    })
    expect(reload).toHaveBeenCalledOnce()
    expect(latest.tryBeginRestore()).toBe(false)
  })

  it('captures and observes the startup controller before any registration work', async () => {
    const original = activeWorker()
    container.controller = original.native
    const addListener = vi.spyOn(container, 'addEventListener')

    bootstrapPwaUpdateLifecycle()
    bootstrapPwaUpdateLifecycle()

    expect(addListener.mock.calls.filter(([type]) => type === 'controllerchange')).toHaveLength(1)
    expect(container.getRegistration).not.toHaveBeenCalled()
    expect(container.register).not.toHaveBeenCalled()
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    const replacement = activeWorker()
    act(() => setController(replacement))
    expect(reload).not.toHaveBeenCalled()

    render()
    await settle()
    expect(status()).toBe('restart-required')
  })

  it('does not report a mismatch when bootstrap observes the first controller acquisition', async () => {
    bootstrapPwaUpdateLifecycle()
    expect(container.getRegistration).not.toHaveBeenCalled()

    act(() => setController(activeWorker()))
    expect(reload).not.toHaveBeenCalled()

    render()
    await settle()
    expect(status()).toBe('not-checked')
  })

  it('manually restarts an already activated startup replacement without another update check', async () => {
    const original = activeWorker()
    const replacement = activeWorker()
    registration.active = original.native
    container.controller = original.native
    bootstrapPwaUpdateLifecycle()

    act(() => {
      registration.active = replacement.native
      setController(replacement)
    })
    expect(container.getRegistration).not.toHaveBeenCalled()
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    render()
    await settle()
    expect(status()).toBe('restart-required')

    await act(async () => { await latest.checkForUpdate() })
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('captures the running controller before registration resolves and treats same-URL replacements as distinct', async () => {
    const original = activeWorker()
    const replacement = activeWorker()
    registration.active = original.native
    container.controller = original.native
    let resolveRegistration!: (value: ServiceWorkerRegistration) => void
    container.getRegistration.mockImplementationOnce(() => new Promise(resolve => { resolveRegistration = resolve }))
    render()
    act(() => activate(replacement, true))
    await act(async () => resolveRegistration(registration as unknown as ServiceWorkerRegistration))
    expect(original.scriptURL).toBe(replacement.scriptURL)
    expect(status()).toBe('restart-required')
    expect(reload).not.toHaveBeenCalled()

    await act(async () => { await latest.checkForUpdate() })
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
    expect(latest.tryBeginRestore()).toBe(false)
  })

  it('preserves a known mismatch through discovery and failure applying a further waiting worker', async () => {
    registration.active = activeWorker().native
    container.controller = registration.active
    render()
    await settle()
    const waiting = new MockWorker()
    act(() => {
      activate(activeWorker(), true)
      install(waiting)
      finishInstall(waiting)
    })
    expect(status()).toBe('restart-required')
    waiting.postMessage.mockImplementationOnce(() => { throw new Error('cannot send') })
    await act(async () => { await latest.checkForUpdate() })
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(status()).toBe('restart-required')
    expect(latest.updateError).toContain('activation')
    expect(reload).not.toHaveBeenCalled()

    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    await act(async () => { activate(waiting, true); await operation })
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('observes a replacement of the active baseline on an uncontrolled page', async () => {
    const original = activeWorker()
    registration.active = original.native
    render()
    await settle()
    act(() => setController(original))
    expect(status()).toBe('not-checked')
    expect(reload).not.toHaveBeenCalled()
    act(() => activate(activeWorker(), true))
    expect(status()).toBe('restart-required')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads the uncontrolled page when the intended worker activates without claiming it', async () => {
    registration.active = activeWorker().native
    const waiting = new MockWorker()
    finishInstall(waiting)
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    expect(waiting.postMessage).toHaveBeenCalledOnce()
    expect(reload).not.toHaveBeenCalled()
    await act(async () => { activate(waiting); await operation })
    expect(container.controller).toBeNull()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('reconciles an already activated worker immediately after attaching activation listeners', async () => {
    registration.active = activeWorker().native
    container.controller = registration.active
    const waiting = new MockWorker()
    finishInstall(waiting)
    render()
    await settle()
    const addListener = waiting.addEventListener.bind(waiting)
    vi.spyOn(waiting, 'addEventListener').mockImplementationOnce((...args) => {
      // The browser slots have advanced, but their events have not been delivered yet.
      registration.waiting = null
      registration.active = waiting.native
      container.controller = waiting.native
      waiting.state = 'activated'
      addListener(...args)
    })
    await act(async () => { await latest.checkForUpdate() })
    expect(waiting.postMessage).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
  })

  it.each(['activating', 'activated'] as const)('recognizes an externally replaced worker already %s after installation', async state => {
    registration.active = activeWorker().native
    container.controller = registration.active
    const replacement = new MockWorker()
    registration.update.mockImplementationOnce(async () => {
      install(replacement)
      registration.installing = null
      registration.active = replacement.native
      replacement.state = state
    })
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    if (state === 'activating') {
      expect(latest.busy).toBe(true)
      expect(status()).not.toBe('up-to-date')
      await act(async () => { activate(replacement, true); await operation })
    } else {
      expect(status()).toBe('restart-required')
    }
    expect(status()).toBe('restart-required')
    expect(replacement.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it.each(['redundant', 'missing'] as const)('clears update-ready when the waiting worker becomes %s', async reason => {
    registration.active = activeWorker().native
    const waiting = new MockWorker()
    finishInstall(waiting)
    render()
    await settle()
    expect(status()).toBe('update-ready')
    act(() => {
      if (reason === 'redundant') {
        registration.waiting = null
        waiting.setState('redundant')
      } else {
        registration.waiting = null
        install(new MockWorker())
      }
    })
    expect(status()).toBe('not-checked')
  })

  it('expires activation authorization, observes a late activation during restore, and restarts on a later check', async () => {
    vi.useFakeTimers()
    const original = activeWorker()
    registration.active = original.native
    container.controller = original.native
    const waiting = new MockWorker()
    finishInstall(waiting)
    render()
    await settle()
    const workerRemoved = vi.spyOn(waiting, 'removeEventListener')
    const controllerRemoved = vi.spyOn(container, 'removeEventListener')
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    expect(latest.tryBeginRestore()).toBe(false)
    const unrelated = activeWorker()
    act(() => setController(unrelated))
    expect(reload).not.toHaveBeenCalled()
    expect(latest.busy).toBe(true)
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); await operation })
    expect(latest.updateError).toContain('activation timed out')
    expect(latest.busy).toBe(false)
    expect(workerRemoved).toHaveBeenCalledOnce()
    expect(controllerRemoved).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)

    expect(latest.tryBeginRestore()).toBe(true)
    act(() => activate(waiting, true))
    expect(status()).toBe('restart-required')
    expect(reload).not.toHaveBeenCalled()
    await latest.checkForUpdate()
    expect(reload).not.toHaveBeenCalled()
    latest.endRestore()
    await act(async () => { await latest.checkForUpdate() })
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
    expect(latest.tryBeginRestore()).toBe(false)
  })

  it('retries registration after timeout and ignores the late first attempt', async () => {
    vi.useFakeTimers()
    let finishFirstAttempt!: (value: ServiceWorkerRegistration) => void
    const staleRegistration = new MockRegistration()
    const staleObserver = vi.spyOn(staleRegistration, 'addEventListener')
    const active = activeWorker()
    registration.active = active.native
    const currentObserver = vi.spyOn(registration, 'addEventListener')
    container.getRegistration
      .mockImplementationOnce(() => new Promise<ServiceWorkerRegistration>(resolve => { finishFirstAttempt = resolve }))
      .mockResolvedValueOnce(registration as unknown as ServiceWorkerRegistration)

    render({ offlineMode: true })
    await settle()
    expect(container.getRegistration).toHaveBeenCalledOnce()
    let concurrentCheck!: Promise<void>
    act(() => { concurrentCheck = latest.checkForUpdate() })
    await settle()
    expect(container.getRegistration).toHaveBeenCalledOnce()

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); await concurrentCheck })
    expect(status()).toBe('failed')
    expect(latest.updateError).toContain('registration timed out')
    expect(latest.busy).toBe(false)

    await act(async () => { await latest.checkForUpdate() })
    expect(container.getRegistration).toHaveBeenCalledTimes(2)
    expect(registration.update).toHaveBeenCalledOnce()
    expect(status()).toBe('up-to-date')

    const observedUpdateFoundListeners = currentObserver.mock.calls.filter(([type]) => type === 'updatefound').length
    await act(async () => { finishFirstAttempt(staleRegistration as unknown as ServiceWorkerRegistration); await Promise.resolve() })
    expect(staleObserver).not.toHaveBeenCalled()
    expect(currentObserver.mock.calls.filter(([type]) => type === 'updatefound')).toHaveLength(observedUpdateFoundListeners)

    await act(async () => { await latest.checkForUpdate() })
    expect(container.getRegistration).toHaveBeenCalledTimes(2)
    expect(registration.update).toHaveBeenCalledTimes(2)
    expect(staleRegistration.update).not.toHaveBeenCalled()
  })

  it('does not register after a timed-out lookup is superseded and resolves without a registration', async () => {
    vi.useFakeTimers()
    let finishFirstAttempt!: () => void
    container.getRegistration.mockImplementationOnce(() => new Promise(resolve => {
      finishFirstAttempt = () => resolve(undefined as unknown as ServiceWorkerRegistration)
    }))
    registration.active = activeWorker().native
    render()
    await settle()

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(latest.updateError).toContain('registration timed out')
    expect(container.register).not.toHaveBeenCalled()

    await act(async () => { finishFirstAttempt(); await Promise.resolve() })
    expect(container.register).not.toHaveBeenCalled()
  })

  it('records late activation without a controller change or an earlier mismatch', async () => {
    vi.useFakeTimers()
    registration.active = activeWorker().native
    const waiting = new MockWorker()
    finishInstall(waiting)
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); await operation })
    expect(status()).toBe('failed')
    act(() => activate(waiting))
    expect(status()).toBe('restart-required')
    expect(latest.updateError).toContain('activation timed out')
    expect(reload).not.toHaveBeenCalled()
  })
})
