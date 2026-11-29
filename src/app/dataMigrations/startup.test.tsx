// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { act, createElement, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataMigrationGate } from './DataMigrationGate'
import { DATA_MODEL_VERSION_STORAGE_KEY } from './dataModelVersion'
import { bootstrapPwaUpdateLifecycle, __resetPwaUpdateForTests, __setPwaReloadForTests } from '@/app/settings/usePwaUpdate'
import { getAllAttemptsOrThrow } from '@/core/learning'
import { getMnemonicsOrThrow } from '@/core/mnemonics'

let root: Root | null = null
let mount: HTMLDivElement
let serviceWorker: EventTarget & {
  controller: ServiceWorker | null
  getRegistration: ReturnType<typeof vi.fn>
  register: ReturnType<typeof vi.fn>
}
let registration: EventTarget & {
  active: ServiceWorker | null
  installing: ServiceWorker | null
  waiting: ServiceWorker | null
  update: ReturnType<typeof vi.fn>
}

beforeEach(() => {
  __resetPwaUpdateForTests()
  vi.stubGlobal('__BUILD_TIME__', '2026-01-01T00:00:00.000Z')
  vi.stubGlobal('__BUILD_COMMIT__', 'test')
  vi.stubGlobal('__APP_VERSION__', 'test')
  registration = Object.assign(new EventTarget(), {
    active: Object.assign(new EventTarget(), { state: 'activated' }) as unknown as ServiceWorker,
    installing: null,
    waiting: null,
    update: vi.fn(async () => undefined),
  })
  serviceWorker = Object.assign(new EventTarget(), {
    controller: null,
    getRegistration: vi.fn(async () => registration as unknown as ServiceWorkerRegistration),
    register: vi.fn(async () => registration as unknown as ServiceWorkerRegistration),
  })
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
})

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
  __resetPwaUpdateForTests()
})

describe('startup application recovery', () => {
  it('waits for full-data restore before exposing manual PWA recovery for newer data', async () => {
    let finishRestore!: () => void
    const resumeRestore = vi.fn(() => new Promise<void>(resolve => { finishRestore = resolve }))
    localStorage.setItem(DATA_MODEL_VERSION_STORAGE_KEY, '4')
    const storageBefore = Object.fromEntries(
      Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)!)
        .map(key => [key, localStorage.getItem(key)]),
    )
    const attemptsBefore = await getAllAttemptsOrThrow()
    const mnemonicsBefore = await getMnemonicsOrThrow()
    const reload = vi.fn()
    __setPwaReloadForTests(reload)
    mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(StrictMode, null,
        createElement(DataMigrationGate, {
          resumeRestore,
          children: createElement('div', { 'data-testid': 'application' }, 'Application'),
        }),
      ))
      await Promise.resolve()
    })

    expect(resumeRestore).toHaveBeenCalledOnce()
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('unfinished restore')
    expect(mount.querySelector('[data-testid="application"]')).toBeNull()
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
    expect(mount.querySelector('button')).toBeNull()

    await act(async () => { finishRestore(); await Promise.resolve(); await Promise.resolve() })
    expect(mount.querySelector('h1')?.textContent).toBe('Update World Countries to continue')
    expect(serviceWorker.getRegistration).toHaveBeenCalledOnce()
    expect(mount.querySelector('[data-testid="application"]')).toBeNull()

    const check = [...mount.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Check for updates')!
    await act(async () => { check.click(); await new Promise(resolve => setTimeout(resolve, 0)) })

    expect(registration.update).toHaveBeenCalledOnce()
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('Up to date')
    expect(mount.querySelector('[data-testid="application"]')).toBeNull()
    const storageAfter = Object.fromEntries(
      Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)!)
        .map(key => [key, localStorage.getItem(key)]),
    )
    expect(storageAfter).toEqual(storageBefore)
    expect(await getAllAttemptsOrThrow()).toEqual(attemptsBefore)
    expect(await getMnemonicsOrThrow()).toEqual(mnemonicsBefore)
    expect(reload).not.toHaveBeenCalled()
  })

  it('retains a replacement observed during restore for manual newer-data recovery', async () => {
    let finishRestore!: () => void
    const resumeRestore = vi.fn(() => new Promise<void>(resolve => { finishRestore = resolve }))
    localStorage.setItem(DATA_MODEL_VERSION_STORAGE_KEY, '4')

    const original = Object.assign(new EventTarget(), { state: 'activated' }) as unknown as ServiceWorker
    const replacement = Object.assign(new EventTarget(), { state: 'activated', postMessage: vi.fn() }) as unknown as ServiceWorker
    registration.active = original
    serviceWorker.controller = original

    const reload = vi.fn()
    __setPwaReloadForTests(reload)
    bootstrapPwaUpdateLifecycle()
    mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(StrictMode, null,
        createElement(DataMigrationGate, {
          resumeRestore,
          children: createElement('div', { 'data-testid': 'application' }, 'Application'),
        }),
      ))
      await Promise.resolve()
    })

    expect(resumeRestore).toHaveBeenCalledOnce()
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    act(() => {
      registration.active = replacement
      serviceWorker.controller = replacement
      serviceWorker.dispatchEvent(new Event('controllerchange'))
    })
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    await act(async () => { finishRestore(); await Promise.resolve(); await Promise.resolve() })
    expect(mount.querySelector('h1')?.textContent).toBe('Update World Countries to continue')
    expect(serviceWorker.getRegistration).toHaveBeenCalledOnce()
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('Restart required')

    const check = [...mount.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Check for updates')!
    await act(async () => { check.click(); await Promise.resolve() })
    expect(registration.update).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
    expect(mount.querySelector('[data-testid="application"]')).toBeNull()
  })
})
