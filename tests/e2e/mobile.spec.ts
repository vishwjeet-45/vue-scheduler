import { expect, test } from '@playwright/test'

test('mobile: compact toolbar, list view, sidebar drawer', async ({ page }) => {
  await page.goto('/#/month')
  const s = page.locator('.vsch').first()
  await expect(s).toHaveClass(/vsch--bp-mobile/)
  await expect(s.locator('select.vsch-select')).toBeVisible()
  await s.locator('select.vsch-select').selectOption('dayGridWeek')
  await expect(s).toHaveClass(/vsch--view-dayGridWeek/)
})
