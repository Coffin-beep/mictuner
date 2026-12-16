import { expect, test } from '@playwright/test'
import type { MiniOverlayCommand, MiniOverlayState } from '../src/mini-overlay-state'

test('the mini overlay shows live level and sends mute and effect commands', async ({ page }) => {
  await page.addInitScript(() => {
    const state: MiniOverlayState = {
      connected: true,
      muted: false,
      mode: 'robot',
      inputDb: -21,
      peakDb: -12,
      outputDb: -18,
      activeDeviceName: 'USB Microphone',
    }
    const listeners = new Set<(nextState: MiniOverlayState) => void>()
    const commands: MiniOverlayCommand[] = []
    const scope = window as unknown as {
      mictuner?: {
        platform: string
        version: string
        getMiniState: () => Promise<MiniOverlayState>
        restoreMainWindow: () => Promise<boolean>
        closeMiniMode: () => Promise<boolean>
        sendMiniCommand: (command: MiniOverlayCommand) => void
        onMiniState: (callback: (nextState: MiniOverlayState) => void) => () => void
      }
      __miniCommands?: MiniOverlayCommand[]
      __restoreMainCount?: number
    }
    scope.__miniCommands = commands
    scope.mictuner = {
      platform: 'win32',
      version: '1.8.10',
      getMiniState: async () => state,
      restoreMainWindow: async () => {
        scope.__restoreMainCount = (scope.__restoreMainCount ?? 0) + 1
        return true
      },
      closeMiniMode: async () => true,
      sendMiniCommand: (command) => commands.push(command),
      onMiniState: (callback) => {
        listeners.add(callback)
        return () => listeners.delete(callback)
      },
    }
  })

  await page.goto('/?mini=1')

  await expect(page.getByRole('main', { name: 'Мини-режим MicTune' })).toBeVisible()
  await expect(page.getByText('Робот', { exact: true })).toBeVisible()
  await expect(page.getByText('USB Microphone')).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Пиковый уровень микрофона' })).toHaveAttribute('aria-valuenow', '-12')

  await page.getByRole('button', { name: 'Выключить микрофон' }).click()
  await page.getByRole('button', { name: 'Следующий эффект' }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { __miniCommands?: MiniOverlayCommand[] }).__miniCommands)).toEqual([
    { type: 'toggle-mute' },
    { type: 'cycle-effect', direction: 1 },
  ])

  await page.getByRole('button', { name: 'Вернуть главное окно' }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { __restoreMainCount?: number }).__restoreMainCount)).toBe(1)
})
