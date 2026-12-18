import { expect, test } from '@playwright/test'
import type { AppStatusSnapshot } from '../src/update/types'
import type { CloseAction, CloseActionResult } from '../src/window-close-types'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const closeListeners = new Set<() => void>()
    const appStatus: AppStatusSnapshot = {
      update: {
        phase: 'not-installed',
        currentVersion: '1.8.11',
        latestVersion: null,
        progress: null,
        checkedAt: null,
        error: null,
      },
      repository: {
        phase: 'error',
        latestRelease: null,
        checkedAt: null,
        error: null,
      },
    }
    const scope = window as Window & {
      __requestClose?: () => void
      __closeReady?: boolean
      __closeResponses?: CloseAction[]
      __closeResult?: CloseActionResult
      mictuner?: NonNullable<Window['mictuner']>
    }
    scope.__closeResponses = []
    scope.__closeResult = 'resolved'
    scope.__requestClose = () => closeListeners.forEach((listener) => listener())
    scope.mictuner = {
      platform: 'win32',
      version: '1.8.11',
      windowAction: (action) => { if (action === 'close') scope.__requestClose?.() },
      resolveCloseAction: async (action) => {
        scope.__closeResponses?.push(action)
        return scope.__closeResult ?? 'resolved'
      },
      onCloseRequest: (callback) => {
        closeListeners.add(callback)
        scope.__closeReady = true
        return () => closeListeners.delete(callback)
      },
      openMiniMode: async () => false,
      restoreMainWindow: async () => false,
      closeMiniMode: async () => false,
      getMiniState: async () => ({
        connected: false,
        muted: false,
        mode: 'natural',
        inputDb: Number.NEGATIVE_INFINITY,
        peakDb: Number.NEGATIVE_INFINITY,
        outputDb: Number.NEGATIVE_INFINITY,
        activeDeviceName: '',
      }),
      publishMiniState: () => {},
      sendMiniCommand: () => {},
      onMiniState: () => () => {},
      onMiniCommand: () => () => {},
      getAppStatus: async () => appStatus,
      refreshAppStatus: async () => appStatus,
      openReleases: async () => {},
      installUpdate: async () => {},
      openWindowsSoundSettings: async () => {},
      openBlackHoleWebsite: async () => {},
      setupDiscordAudio: async () => ({ sinkName: 'MicTune-Discord', created: true }),
      onAppStatus: () => () => {},
    }
  })
})

test('close prompt offers tray, full exit, and stay-open choices without a native dialog', async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => (window as Window & { __closeReady?: boolean }).__closeReady === true)
  await page.evaluate(() => (window as Window & { __requestClose?: () => void }).__requestClose?.())

  const dialog = page.getByRole('dialog', { name: 'Что сделать с MicTune?' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Свернуть в трей/ })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Закрыть полностью/ })).toBeVisible()

  await dialog.getByRole('button', { name: /Свернуть в трей/ }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => page.evaluate(() => (window as Window & { __closeResponses?: CloseAction[] }).__closeResponses)).toEqual(['tray'])

  await page.evaluate(() => (window as Window & { __requestClose?: () => void }).__requestClose?.())
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: /Остаться открытым/ }).click()
  await expect(dialog).toBeHidden()

  await page.evaluate(() => (window as Window & { __requestClose?: () => void }).__requestClose?.())
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: /Закрыть полностью/ }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => page.evaluate(() => (window as Window & { __closeResponses?: CloseAction[] }).__closeResponses)).toEqual(['tray', 'cancel', 'quit'])
})

test('tray creation failure keeps an accessible prompt with an explicit full-exit option', async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => (window as Window & { __closeReady?: boolean }).__closeReady === true)
  await page.evaluate(() => {
    const scope = window as Window & { __requestClose?: () => void; __closeResult?: CloseActionResult }
    scope.__closeResult = 'tray-failed'
    scope.__requestClose?.()
  })

  const closeDialog = page.getByRole('dialog', { name: 'Что сделать с MicTune?' })
  await expect(closeDialog).toBeVisible()
  await closeDialog.getByRole('button', { name: /Свернуть в трей/ }).click()

  const trayErrorDialog = page.getByRole('dialog', { name: 'Не удалось свернуть MicTune' })
  await expect(trayErrorDialog).toBeVisible()
  await expect(trayErrorDialog.getByRole('alert')).toContainText('Значок приложения не создался')
  await expect(trayErrorDialog.getByRole('button', { name: /Закрыть полностью/ })).toBeVisible()
})
