// @vitest-environment jsdom

import { act, createElement, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetPwaUpdateForTests, __setPwaReloadForTests, usePwaUpdate } from './usePwaUpdate'

class MockWorker extends EventTarget {
  state: ServiceWorkerState = 'installing'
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

function Probe({ offlineMode = true, suspended = false }: { offlineMode?: boolean; suspended?: boolean }) {
  latest = usePwaUpdate(offlineMode, suspended)
  return createElement('div', { 'data-status': latest.status }, latest.status)
}

function render(options: { offlineMode?: boolean; suspended?: boolean; strict?: boolean } = {}): void {
  mount = document.createElement('div')
  document.body.append(mount)
  root = createRoot(mount)
  const probe = createElement(Probe, options)
  act(() => root?.render(options.strict ? createElement(StrictMode, null, probe) : probe))
}

async function settle(): Promise<void> {
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
}

function setController(worker: MockWorker): void {
  container.controller = worker as unknown as ServiceWorker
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
  vi.restoreAllMocks()
})

describe('PWA update lifecycle', () => {
  it('registers for first-time offline availability without checking in offline mode', async () => {
    container.getRegistration.mockResolvedValueOnce(null as unknown as ServiceWorkerRegistration)
    container.register.mockResolvedValueOnce(registration as unknown as ServiceWorkerRegistration)
    render({ offlineMode: true })
    await settle()
    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
    expect(registration.update).not.toHaveBeenCalled()
  })

  it('reports a successful manual check as up to date when no replacement exists', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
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
    registration.active = new MockWorker() as unknown as ServiceWorker
    render({ offlineMode: false })
    await settle()
    expect(registration.update).toHaveBeenCalledOnce()
    expect(status()).toBe('up-to-date')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload when a later background discovery follows a successful no-update check', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    render({ offlineMode: false })
    await settle()
    const replacement = new MockWorker()
    registration.installing = replacement as unknown as ServiceWorker
    act(() => {
      registration.dispatchEvent(new Event('updatefound'))
      replacement.setState('installed')
      registration.installing = null
      registration.waiting = replacement as unknown as ServiceWorker
    })
    await settle()
    expect(status()).toBe('update-ready')
    expect(replacement.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('manually applies a previously waiting update and reloads only after it controls the page', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement as unknown as ServiceWorker
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    expect(replacement.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(status()).toBe('applying')
    expect(reload).not.toHaveBeenCalled()
    await act(async () => {
      setController(replacement)
      await operation
    })
    expect(reload).toHaveBeenCalledOnce()
  })

  it('discovers an installing update and waits for installation before requesting activation', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    let finishUpdate!: () => void
    registration.update.mockImplementationOnce(() => new Promise<void>(resolve => { finishUpdate = resolve }))
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    const replacement = new MockWorker()
    registration.installing = replacement as unknown as ServiceWorker
    registration.dispatchEvent(new Event('updatefound'))
    finishUpdate()
    await settle()
    expect(status()).toBe('installing')
    expect(replacement.postMessage).not.toHaveBeenCalled()
    await act(async () => {
      replacement.setState('installed')
      registration.installing = null
      registration.waiting = replacement as unknown as ServiceWorker
      await Promise.resolve()
    })
    await settle()
    expect(replacement.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(status()).toBe('applying')
    await act(async () => { setController(replacement); await operation })
    expect(reload).toHaveBeenCalledOnce()
  })

  it('does not reload for the initial service worker installation', async () => {
    let finishUpdate!: () => void
    registration.update.mockImplementationOnce(() => new Promise<void>(resolve => { finishUpdate = resolve }))
    render({ offlineMode: false })
    await settle()
    const initial = new MockWorker()
    registration.installing = initial as unknown as ServiceWorker
    registration.dispatchEvent(new Event('updatefound'))
    finishUpdate()
    await settle()
    expect(status()).toBe('installing')
    await act(async () => {
      initial.setState('installed')
      registration.installing = null
      registration.waiting = null
      registration.active = initial as unknown as ServiceWorker
      await Promise.resolve()
    })
    await settle()
    expect(status()).toBe('up-to-date')
    expect(initial.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps the cached app usable after a network failure', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    registration.update.mockRejectedValueOnce(new Error('offline'))
    render({ offlineMode: false })
    await settle()
    expect(status()).toBe('failed')
    expect(latest.updateError).toBe('Could not contact the update service.')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reports an installation failure without reloading', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    let finishUpdate!: () => void
    registration.update.mockImplementationOnce(() => new Promise<void>(resolve => { finishUpdate = resolve }))
    render({ offlineMode: false })
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    const replacement = new MockWorker()
    registration.installing = replacement as unknown as ServiceWorker
    registration.dispatchEvent(new Event('updatefound'))
    finishUpdate()
    await settle()
    await act(async () => { replacement.setState('redundant'); await operation })
    expect(status()).toBe('failed')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reports activation failure without reloading', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement as unknown as ServiceWorker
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
    registration.active = new MockWorker() as unknown as ServiceWorker
    registration.update.mockRejectedValueOnce(new Error('offline'))
    render({ offlineMode: false })
    await settle()
    const replacement = new MockWorker()
    registration.installing = replacement as unknown as ServiceWorker
    act(() => {
      registration.dispatchEvent(new Event('updatefound'))
      replacement.setState('installed')
      registration.installing = null
      registration.waiting = replacement as unknown as ServiceWorker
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
    act(() => { first = latest.checkForUpdate(); second = latest.checkForUpdate() })
    await settle()
    expect(registration.update).toHaveBeenCalledOnce()
    await act(async () => { finishUpdate(); await Promise.all([first, second]) })
    expect(status()).toBe('up-to-date')
  })

  it('shares registration and the launch check across StrictMode effect remounts', async () => {
    container.getRegistration.mockResolvedValueOnce(null as unknown as ServiceWorkerRegistration)
    container.register.mockResolvedValueOnce(registration as unknown as ServiceWorkerRegistration)
    registration.active = new MockWorker() as unknown as ServiceWorker
    render({ offlineMode: false, strict: true })
    await settle()
    expect(container.getRegistration).toHaveBeenCalledOnce()
    expect(container.register).toHaveBeenCalledOnce()
    expect(registration.update).toHaveBeenCalledOnce()
  })

  it('leaves a waiting update available during restore suspension for a later manual operation', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement as unknown as ServiceWorker
    render({ offlineMode: false, suspended: true })
    await settle()
    expect(status()).toBe('update-ready')
    expect(replacement.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    act(() => root?.render(createElement(Probe, { offlineMode: false, suspended: false })))
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    expect(replacement.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    await act(async () => { setController(replacement); await operation })
    expect(reload).toHaveBeenCalledOnce()
  })

  it('ignores controller changes that were not authorized by this operation', async () => {
    render()
    await settle()
    setController(new MockWorker())
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads exactly once after an authorized worker controls the page', async () => {
    registration.active = new MockWorker() as unknown as ServiceWorker
    const replacement = new MockWorker()
    replacement.state = 'installed'
    registration.waiting = replacement as unknown as ServiceWorker
    render()
    await settle()
    let operation!: Promise<void>
    act(() => { operation = latest.checkForUpdate() })
    await settle()
    await act(async () => {
      setController(replacement)
      container.dispatchEvent(new Event('controllerchange'))
      await operation
    })
    expect(reload).toHaveBeenCalledOnce()
  })
})
