// @vitest-environment jsdom

import { act, createElement, useEffect, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '@/app/App'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { IncompleteFullDataRestoreError, restoreFullData, resumeFullDataRestore } from '@/app/dataMigrations/fullDataRestore'
import memoTransfer from '@/features/world-countries/memoFullDataV1.fixture.json'
import { SettingsProvider } from './SettingsContext'
import { SettingsOverlay } from './SettingsOverlay'
import { exportWorldCountriesData, exportWorldCountriesOrder } from '@/features/world-countries'
import { CURRENT_DATA_MODEL_VERSION } from '@/app/dataMigrations/migrationRegistry'
import { __resetPwaUpdateForTests, usePwaUpdate, type PwaUpdate } from './usePwaUpdate'

const workflowUnmounted = vi.hoisted(() => vi.fn())

vi.mock('@/app/dataMigrations/fullDataRestore', async importOriginal => ({
  ...await importOriginal<typeof import('@/app/dataMigrations/fullDataRestore')>(),
  restoreFullData: vi.fn(),
  resumeFullDataRestore: vi.fn(),
}))
vi.mock('@/features/world-countries', async importOriginal => ({
  ...await importOriginal<typeof import('@/features/world-countries')>(),
  exportWorldCountriesData: vi.fn(),
  WorldCountries: function ActiveWorkflow() {
    useEffect(() => workflowUnmounted, [])
    return createElement('div', { 'data-active-workflow': true }, 'Active workflow')
  },
}))

let root: Root | null = null
let mount: HTMLDivElement

const pwa: PwaUpdate = {
  buildTime: '2026-08-16T00:00:00.000Z',
  version: 'test',
  buildCommit: 'test',
  status: 'not-checked',
  restartRequired: false,
  busy: false,
  lastChecked: null,
  updateError: null,
  checkForUpdate: vi.fn(async () => undefined),
  tryBeginRestore: vi.fn(() => true),
  endRestore: vi.fn(),
}

describe('Settings app version', () => {
  it('shows restart required alongside an update error and offers one check action', () => {
    renderSettings({ status: 'restart-required', restartRequired: true, updateError: 'Activation timed out.' })
    expect(mount.textContent).toContain('Restart required')
    expect(mount.querySelector('[role="alert"]')?.textContent).toBe('Activation timed out.')
    expect(mount.textContent).not.toContain('Up to date')
    expect(getButtons('Check for updates')).toHaveLength(1)
  })

  it('starts unchecked and consolidates update actions into one button', () => {
    renderSettings()
    expect(mount.textContent).toContain('Not checked')
    expect(mount.textContent).not.toContain('Up to date')
    expect(getButtons('Check for updates')).toHaveLength(1)
    expect(getButtons('Update now')).toHaveLength(0)
  })

  it.each([
    ['checking', 'Checking'],
    ['installing', 'Installing update'],
    ['applying', 'Applying update'],
    ['up-to-date', 'Up to date'],
    ['update-ready', 'Update ready'],
  ] as const)('shows the %s lifecycle state', (status, label) => {
    renderSettings({ status, busy: status === 'checking' || status === 'installing' || status === 'applying' })
    expect(mount.textContent).toContain(label)
  })

  it('reports an update check failure instead of claiming the app is current', () => {
    renderSettings({ status: 'failed', updateError: 'Could not contact the update service.' })

    expect(mount.textContent).toContain('Check/update failed')
    expect(mount.querySelector('[role="alert"]')?.textContent).toBe('Could not contact the update service.')
    expect(mount.textContent).not.toContain('Up to date')
  })
})

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.mocked(restoreFullData).mockReset()
  vi.mocked(resumeFullDataRestore).mockReset()
  __resetPwaUpdateForTests()
  Reflect.deleteProperty(navigator, 'serviceWorker')
  workflowUnmounted.mockClear()
})

describe('Settings World Countries full-data transfer', () => {
  it('shows progress and downloads a dated file with the applicable app settings', async () => {
    vi.setSystemTime(new Date(2026, 7, 16, 12))
    localStorage.setItem('world-countries-settings', JSON.stringify({
      worldCountriesIncludedEntityGroups: ['territories'],
      worldCountriesFuzzyAnswerMatching: false,
      worldCountriesNewItemsPerSet: 'all',
      worldCountriesFlagColours: 'primary',
      offlineMode: false,
      masteryLatencyFactor: 2,
    }))
    const createObjectURL = vi.fn(() => 'blob:transfer')
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const blob = new Blob(['{}'])
    let finishExport!: (blob: Blob) => void
    const pending = new Promise<Blob>(resolve => { finishExport = resolve })
    vi.mocked(exportWorldCountriesData).mockReturnValueOnce(pending)
    renderSettings()

    act(() => getButton('Export complete data').click())

    expect(getButton('Exporting complete data...').disabled).toBe(true)
    expect(click).not.toHaveBeenCalled()
    expect(exportWorldCountriesData).toHaveBeenCalledWith(CURRENT_DATA_MODEL_VERSION, {
      worldCountriesIncludedEntityGroups: ['territories'],
      worldCountriesFuzzyAnswerMatching: false,
      worldCountriesNewItemsPerSet: 'all',
      worldCountriesFlagColours: 'primary',
      offlineMode: false,
      answerMode: 'typing',
    }, new Date(2026, 7, 16, 12))

    await act(async () => finishExport(blob))

    expect(createObjectURL).toHaveBeenCalledWith(blob)
    expect(click).toHaveBeenCalledOnce()
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('world-countries-full-2026-08-16.json')
    expect(getButton('Export complete data').disabled).toBe(false)
  })

  it('preserves unknown stored group IDs while editing a known group', () => {
    localStorage.setItem('world-countries-settings', JSON.stringify({
      worldCountriesIncludedEntityGroups: ['unknown-group'],
    }))
    renderSettings()
    const territories = mount.querySelector<HTMLButtonElement>('[role="switch"][aria-label="Include Territories & dependencies"]')!

    act(() => territories.click())

    expect(JSON.parse(localStorage.getItem('world-countries-settings')!).worldCountriesIncludedEntityGroups)
      .toEqual(['unknown-group', 'territories'])

    const fuzzyMatching = mount.querySelector<HTMLButtonElement>('[role="switch"][aria-label="World Countries fuzzy answer matching"]')!
    act(() => fuzzyMatching.click())
    expect(JSON.parse(localStorage.getItem('world-countries-settings')!).worldCountriesIncludedEntityGroups)
      .toEqual(['unknown-group', 'territories'])
  })

  it('shows an export failure without starting a download', async () => {
    const createObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() })
    vi.mocked(exportWorldCountriesData).mockRejectedValueOnce(new Error('Read failed'))
    renderSettings()

    await act(async () => getButton('Export complete data').click())

    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('World Countries data could not be exported')
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(getButton('Export complete data').disabled).toBe(false)
  })

  it('previews dates, counts, and replacement without writing and lets the user cancel', async () => {
    renderSettings()
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    await chooseCompleteFile(JSON.stringify(memoTransfer), () => mount.querySelector('#full-restore-heading') !== null)

    const summary = mount.querySelector('[aria-labelledby="full-restore-heading"]')!
    expect(summary.querySelector('time')?.dateTime).toBe(memoTransfer.exportedAt)
    expect([...summary.querySelectorAll('dd')].slice(1).map(item => item.textContent)).toEqual(['5', '2', '1'])
    expect(summary.textContent).toContain('will be replaced')
    expect(summary.textContent).toContain('Export your current data first')
    expect(summary.textContent).toContain('Close all other World Countries tabs')
    expect(summary.textContent).toContain('Any learning session in progress will be abandoned')

    act(() => getConfirmationButton('full-restore-heading', 'Cancel').click())
    expect(mount.querySelector('#full-restore-heading')).toBeNull()
    expect(restoreFullData).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
  })

  it('shows an unsupported backup error without offering restore', async () => {
    renderSettings()
    await chooseCompleteFile(JSON.stringify({ ...memoTransfer, sourceDataModelVersion: 2 }),
      () => mount.querySelector('[role="alert"]') !== null)

    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('Unsupported source data-model version')
    expect(getButtons('Restore complete data')).toHaveLength(0)
    expect(restoreFullData).not.toHaveBeenCalled()
  })

  it('unmounts the active workflow before replacement and keeps it suspended after commit and retry', async () => {
    let failRestore!: (reason: Error) => void
    vi.mocked(restoreFullData).mockImplementationOnce(() => {
      expect(mount.querySelector('[data-active-workflow]')).toBeNull()
      expect(workflowUnmounted).toHaveBeenCalledOnce()
      expect(appPwa.tryBeginRestore()).toBe(false)
      return new Promise((_, reject) => { failRestore = reject })
    })
    renderAppSettings()
    await chooseCompleteFile(JSON.stringify(memoTransfer), () => mount.querySelector('#full-restore-heading') !== null)
    expect(mount.querySelector('[data-active-workflow]')).not.toBeNull()

    const confirm = getButton('Restore complete data')
    act(() => {
      confirm.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      confirm.click()
    })
    expect(restoreFullData).toHaveBeenCalledOnce()
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('Restoring your data')
    expect(mount.querySelector('[aria-label="Close"]')).toBeNull()
    expect(getButtons('Export order')).toHaveLength(0)
    expect(getButtons('Check for updates')).toHaveLength(0)
    expect(getButtons('Export complete data')).toHaveLength(0)

    await act(async () => failRestore(new IncompleteFullDataRestoreError('Storage quota exceeded')))
    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('Your learning history and mnemonics were replaced')
    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('Storage quota exceeded')
    expect(getButton('Restart application')).toBeDefined()
    await expectRestoreOwnership()
    act(() => mount.querySelector('[role="dialog"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ))
    expect(mount.querySelector('[data-active-workflow]')).toBeNull()
    expect(mount.querySelector('[role="dialog"]')).not.toBeNull()

    vi.mocked(resumeFullDataRestore).mockImplementationOnce(expectRestoreOwnership)
    await act(async () => getButton('Retry recovery').click())
    expect(resumeFullDataRestore).toHaveBeenCalledOnce()
    expect(restoreFullData).toHaveBeenCalledOnce()
    expect(mount.querySelector('[data-active-workflow]')).toBeNull()
    expect(mount.querySelector('[aria-label="Close"]')).toBeNull()
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('Restore complete')
    await expectRestoreOwnership()
  })

  it('allows the application to be reopened after a failure before commit', async () => {
    vi.mocked(restoreFullData).mockRejectedValueOnce(new Error('IndexedDB write failed'))
    renderAppSettings()
    await chooseCompleteFile(JSON.stringify(memoTransfer), () => mount.querySelector('#full-restore-heading') !== null)

    await act(async () => getButton('Restore complete data').click())

    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('IndexedDB write failed')
    expect(mount.querySelector('[data-active-workflow]')).not.toBeNull()
    expect(getButtons('Retry recovery')).toHaveLength(0)
    await act(async () => { await appPwa.checkForUpdate() })
    expect(appRegistration.update).toHaveBeenCalledOnce()
    act(() => mount.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click())
    expect(mount.querySelector('[role="dialog"]')).toBeNull()
  })

  it('rejects restore confirmation when an update acquired ownership before React renders busy', async () => {
    renderAppSettings()
    await chooseCompleteFile(JSON.stringify(memoTransfer), () => mount.querySelector('#full-restore-heading') !== null)
    const confirm = getButton('Restore complete data')
    let finishCheck!: () => void
    const pending = new Promise<void>(resolve => { finishCheck = resolve })
    appRegistration.update.mockReturnValueOnce(pending)
    let check!: Promise<void>
    act(() => {
      check = appPwa.checkForUpdate()
      expect(confirm.disabled).toBe(false)
      confirm.click()
    })
    expect(restoreFullData).not.toHaveBeenCalled()
    expect(confirm.disabled).toBe(true)
    await act(async () => { finishCheck(); await check })
    expect(confirm.disabled).toBe(false)
  })

  it('offers a non-dismissible restart after successful replacement', async () => {
    const onRestart = vi.fn()
    vi.mocked(restoreFullData).mockResolvedValueOnce(undefined)
    renderSettings({}, { onRestart })
    await chooseCompleteFile(JSON.stringify(memoTransfer), () => mount.querySelector('#full-restore-heading') !== null)

    await act(async () => getButton('Restore complete data').click())

    expect(mount.querySelector('[aria-label="Close"]')).toBeNull()
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('open Home')
    act(() => getButton('Restart application').click())
    expect(onRestart).toHaveBeenCalledOnce()
  })
})

describe('Settings World Countries geography order', () => {
  it('exports a dated JSON download', () => {
    vi.setSystemTime(new Date('2026-08-16T12:00:00.000Z'))
    const createObjectURL = vi.fn(() => 'blob:test')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    let downloadName = ''
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download
    })
    renderSettings()

    act(() => getButton('Export order').click())

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(downloadName).toBe('world-countries-order-2026-08-16.json')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })

  it('reports invalid JSON without changing saved order', async () => {
    renderSettings()
    await chooseFile('{not json', 'error')

    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('JSON')
    expect((await readExportedOrder()).world).toBeNull()
  })

  it('requires confirmation and replaces order only after confirmation', async () => {
    await chooseFile(JSON.stringify({
      version: 3,
      feature: 'world-countries',
      mnemonics: [],
      subregions: [],
      continents: [],
      world: { continentOrder: ['asia'], updatedAt: 4 },
    }), 'confirmation')

    expect(mount.textContent).toContain('This replaces your current Continent, Subregion and Country ordering.')
    expect((await readExportedOrder()).world).toBeNull()

    act(() => getButton('Cancel').click())
    expect((await readExportedOrder()).world).toBeNull()

    await chooseFile(JSON.stringify({
      version: 3,
      feature: 'world-countries',
      mnemonics: [],
      subregions: [],
      continents: [],
      world: { continentOrder: ['asia'], updatedAt: 4 },
    }), 'confirmation')
    act(() => getConfirmationButton('geography-order-confirm-heading', 'Import order').click())

    expect(await readExportedOrder()).toMatchObject({ world: { continentOrder: ['asia'], updatedAt: 4 } })
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('Geography order imported')
  })

  it('resets all custom geography order after confirmation', async () => {
    renderSettings()
    await chooseFile(JSON.stringify({
      version: 3,
      feature: 'world-countries',
      mnemonics: [],
      subregions: [{ subregionId: 'northern-europe', countryOrder: ['NO'], updatedAt: 1 }],
      continents: [{ continentId: 'europe', subregionOrder: ['northern-europe'], updatedAt: 2 }],
      world: { continentOrder: ['europe'], updatedAt: 3 },
    }), 'confirmation')
    act(() => getConfirmationButton('geography-order-confirm-heading', 'Import order').click())

    expect((await readExportedOrder()).world).toMatchObject({ continentOrder: ['europe'] })

    act(() => getButton('Reset Geography order').click())
    expect(mount.textContent).toContain('This removes all custom World, Continent, Subregion and Country ordering')
    expect((await readExportedOrder()).world).toMatchObject({ continentOrder: ['europe'] })

    act(() => getConfirmationButton('geography-order-reset-heading', 'Reset Geography order').click())

    await expect(readExportedOrder()).resolves.toMatchObject({ world: null, continents: [], subregions: [] })
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('Geography order reset')
  })

  it('keeps Settings open with recoverable storage failure feedback', async () => {
    renderSettings()
    await chooseFile(JSON.stringify({
      version: 3,
      feature: 'world-countries',
      mnemonics: [],
      subregions: [],
      continents: [],
      world: { continentOrder: ['asia'], updatedAt: 4 },
    }), 'confirmation')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('quota') })

    act(() => getConfirmationButton('geography-order-confirm-heading', 'Import order').click())

    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('could not be saved')
    expect(mount.querySelector('[aria-label="Settings"]')).not.toBeNull()
  })
})

function renderSettings(
  pwaOverrides: Partial<PwaUpdate> = {},
  restoreProps: Partial<Pick<ComponentProps<typeof SettingsOverlay>, 'onRestart' | 'onRestoreSuspensionChange'>> = {},
): void {
  mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(createElement(SettingsProvider, null,
      createElement(SettingsOverlay, {
        onClose: vi.fn(), pwa: { ...pwa, ...pwaOverrides }, answerMode: 'typing',
        onRestart: vi.fn(), onRestoreSuspensionChange: vi.fn(), ...restoreProps,
      }),
    ))
  })
}

async function chooseFile(contents: string, expectedState: 'confirmation' | 'error'): Promise<void> {
  if (!root) renderSettings()
  const input = mount.querySelector<HTMLInputElement>('input[aria-label="Import World Countries order backup"]')!
  selectFile(input, contents)
  await waitForUi(expectedState === 'confirmation' ? 'order import confirmation' : 'order import error', () =>
    expectedState === 'confirmation'
      ? mount.querySelector('[role="group"][aria-labelledby="geography-order-confirm-heading"]') !== null
      : mount.querySelector('[role="alert"]') !== null)
  expect(input.value).toBe('')
}


let appPwa: PwaUpdate
const appRegistration = Object.assign(new EventTarget(), {
  installing: null,
  waiting: null,
  active: null,
  update: vi.fn(async (): Promise<void> => undefined),
})

function PwaProbe() {
  appPwa = usePwaUpdate('manual-only')
  return null
}

async function expectRestoreOwnership(): Promise<void> {
  expect(appPwa.tryBeginRestore()).toBe(false)
  await appPwa.checkForUpdate()
  expect(appRegistration.update).not.toHaveBeenCalled()
}

function renderAppSettings(): void {
  for (const name of ['__BUILD_TIME__', '__BUILD_COMMIT__', '__APP_VERSION__']) vi.stubGlobal(name, 'test')
  localStorage.setItem('world-countries-settings', JSON.stringify({ offlineMode: true }))
  appRegistration.update.mockReset()
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      controller: null,
      getRegistration: async () => appRegistration,
    }),
  })
  mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(createElement(SettingsProvider, null,
      createElement(PageLayoutProvider, null, createElement(App), createElement(PwaProbe)),
    ))
  })
  act(() => mount.querySelector<HTMLButtonElement>('header button[aria-label="Settings"]')!.click())
}

async function chooseCompleteFile(contents: string, isReady: () => boolean): Promise<void> {
  const input = mount.querySelector<HTMLInputElement>('input[aria-label="Import World Countries complete backup"]')!
  selectFile(input, contents)
  await waitForUi('complete data import preview', isReady)
  expect(input.value).toBe('')
}

function selectFile(input: HTMLInputElement, contents: string): void {
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [new File([contents], 'backup.json', { type: 'application/json' })],
  })
  act(() => input.dispatchEvent(new Event('change', { bubbles: true })))
}

async function waitForUi(description: string, isReady: () => boolean): Promise<void> {
  const deadline = performance.now() + 2_000

  while (!isReady()) {
    if (performance.now() >= deadline) {
      throw new Error(`Timed out waiting for ${description}. Current UI: ${mount.textContent ?? ''}`)
    }
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }
}

function getButton(label: string): HTMLButtonElement {
  const button = getButtons(label)[0]
  if (!button) throw new Error(`Missing button: ${label}`)
  return button
}

function getButtons(label: string): HTMLButtonElement[] {
  return [...mount.querySelectorAll('button')].filter(button => button.textContent?.trim() === label) as HTMLButtonElement[]
}

function getConfirmationButton(headingId: string, label: string): HTMLButtonElement {
  const group = mount.querySelector<HTMLElement>(`[role="group"][aria-labelledby="${headingId}"]`)
  if (!group) throw new Error(`Missing confirmation group: ${headingId}`)
  const button = [...group.querySelectorAll('button')].find(candidate => candidate.textContent?.trim() === label)
  if (!button) throw new Error(`Missing confirmation button: ${label}`)
  return button
}

async function readExportedOrder(): Promise<Record<string, unknown>> {
  const blob = exportWorldCountriesOrder()
  return JSON.parse(await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })) as Record<string, unknown>
}
