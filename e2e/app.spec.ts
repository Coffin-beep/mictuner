import { expect, test } from '@playwright/test'

test('a live microphone can switch from the clean path to a lazy voice effect', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Настройка микрофона' })).toBeVisible()

  await page.getByRole('button', { name: 'Подключить микрофон' }).click()
  await expect(page.getByRole('button', { name: 'Отключить' })).toBeVisible({ timeout: 15_000 })

  await page.getByRole('button', { name: 'Голоса' }).click()
  await expect(page.getByRole('heading', { name: 'Библиотека голосов' })).toBeVisible()
  const robotEffect = page.getByRole('button', { name: /Робот/ })
  await robotEffect.click()
  await expect(robotEffect).toHaveAttribute('aria-pressed', 'true')

  const cleanEffect = page.getByRole('button', { name: /Чистый/ })
  await cleanEffect.click()
  await expect(cleanEffect).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Студия' }).click()
  await page.getByRole('button', { name: 'Отключить' }).click()
  await expect(page.getByRole('button', { name: 'Подключить микрофон' })).toBeVisible()
})
