import { expect, test } from '@playwright/test'

test('output routing and headphone monitoring have independent switches', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Подключить микрофон' }).click()
  await expect(page.getByRole('button', { name: 'Отключить' })).toBeVisible({ timeout: 15_000 })

  const outputSwitch = page.getByRole('switch', { name: 'Включить вывод звука' })
  const monitoringSwitch = page.getByRole('switch', { name: 'Включить прослушивание в наушниках' })
  await expect(outputSwitch).toHaveAttribute('aria-checked', 'false')
  await expect(monitoringSwitch).toHaveAttribute('aria-checked', 'false')

  await outputSwitch.click()
  await expect(outputSwitch).toHaveAttribute('aria-checked', 'true')
  await expect(monitoringSwitch).toHaveAttribute('aria-checked', 'false')

  await monitoringSwitch.click()
  await expect(monitoringSwitch).toHaveAttribute('aria-checked', 'true')
  await expect(outputSwitch).toHaveAttribute('aria-checked', 'true')

  await outputSwitch.click()
  await expect(outputSwitch).toHaveAttribute('aria-checked', 'false')
  await expect(monitoringSwitch).toHaveAttribute('aria-checked', 'true')
})

test('a live microphone can switch from the clean path to a lazy voice effect', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Настройка микрофона' })).toBeVisible()

  await page.getByRole('button', { name: 'Подключить микрофон' }).click()
  await expect(page.getByRole('button', { name: 'Отключить' })).toBeVisible({ timeout: 15_000 })

  await page.getByRole('button', { name: 'Голоса' }).click()
  await expect(page.getByRole('heading', { name: 'Библиотека голосов' })).toBeVisible()
  const voiceModes = page.getByRole('group', { name: 'Режим голосового эффекта' })
  const robotEffect = voiceModes.locator('button.voice-card-select').filter({ hasText: 'Робот' })
  await robotEffect.click()
  await expect(robotEffect).toHaveAttribute('aria-pressed', 'true')

  const cleanEffect = voiceModes.locator('button.voice-card-select').filter({ hasText: 'Чистый' })
  await cleanEffect.click()
  await expect(cleanEffect).toHaveAttribute('aria-pressed', 'true')

  for (const name of ['Мультяшка', 'Утка', 'Гоблин', 'Комната']) {
    const effect = voiceModes.locator('button.voice-card-select').filter({ hasText: name })
    await effect.click()
    await expect(effect).toHaveAttribute('aria-pressed', 'true')
  }
  const roomSize = page.locator('.voice-room-setting input[type="range"]')
  await expect(roomSize).toHaveValue('56')
  await roomSize.focus()
  await roomSize.press('ArrowRight')
  await expect(roomSize).toHaveValue('57')

  await page.getByRole('button', { name: 'Студия' }).click()
  await page.getByRole('button', { name: 'Отключить' }).click()
  await expect(page.getByRole('button', { name: 'Подключить микрофон' })).toBeVisible()
})
