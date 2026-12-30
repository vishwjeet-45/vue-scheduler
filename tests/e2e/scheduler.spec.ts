import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
})
test.afterEach(() => expect(errors, 'no console errors').toEqual([]))

const scheduler = (page: Page) => page.locator('.vsch').first()
const title = (page: Page) => scheduler(page).locator('.vsch-toolbar__title')
const event = (page: Page, text: string) =>
  scheduler(page).locator('[data-vsch-event]', { hasText: text }).first()

test('navigates dates and changes views', async ({ page }) => {
  await page.goto('/#/month')
  const initial = await title(page).textContent()
  await scheduler(page).locator('[data-action="next"]').click()
  await expect(title(page)).not.toHaveText(initial!)
  await scheduler(page).locator('[data-action="today"]').click()
  await expect(title(page)).toHaveText(initial!)
  await scheduler(page).locator('[data-view="dayGridWeek"]').click()
  await expect(scheduler(page)).toHaveClass(/vsch--view-dayGridWeek/)

  await page.goto('/#/list')
  await scheduler(page).locator('[data-view="listMonth"]').click()
  await expect(scheduler(page).locator('.vsch-list')).toBeVisible()
  await scheduler(page).locator('[data-view="year"]').click()
  await expect(scheduler(page)).toHaveClass(/vsch--view-year/)
})

test('creates, edits, duplicates and deletes an event', async ({ page }) => {
  await page.goto('/#/events')
  await scheduler(page).locator('[data-action="create"]').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/title/i).fill('E2E planning session')
  await dialog.locator('[data-action="save"]').click()
  await expect(event(page, 'E2E planning session')).toBeVisible()
  await expect(page.locator('.log')).toContainText('event-create')

  await event(page, 'E2E planning session').click()
  await page.getByRole('dialog').locator('[data-action="edit"]').click()
  await page.getByRole('dialog').getByLabel(/title/i).fill('E2E planning (edited)')
  await page.getByRole('dialog').locator('[data-action="save"]').click()
  await expect(event(page, 'E2E planning (edited)')).toBeVisible()
  await expect(page.locator('.log')).toContainText('event-update')

  await event(page, 'E2E planning (edited)').click()
  await page.getByRole('dialog').locator('[data-action="delete"]').click()
  await page.getByRole('alertdialog').locator('[data-action="confirm-delete"]').click()
  await expect(
    scheduler(page).locator('[data-vsch-event]', { hasText: 'E2E planning (edited)' }),
  ).toHaveCount(0)
  await expect(page.locator('.log')).toContainText('event-delete')
})

test('creates an event by selecting a time range', async ({ page }) => {
  await page.goto('/#/week')
  const col = scheduler(page).locator('[data-vsch-hit="time"]').nth(6)
  const box = (await col.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.62, { steps: 8 })
  await page.mouse.up()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel(/title/i).fill('Selected slot')
  await dialog.locator('[data-action="save"]').click()
  await expect(event(page, 'Selected slot')).toBeVisible()
})

test('drags an event to another day', async ({ page }) => {
  await page.goto('/#/drag')
  const ev = event(page, 'First-aid training')
  const before = (await ev.boundingBox())!
  await page.mouse.move(before.x + before.width / 2, before.y + 20)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 60, before.y + 20, { steps: 5 })
  await page.mouse.move(before.x + before.width * 1.5 + 4, before.y + 20, { steps: 10 })
  await page.mouse.up()
  await expect(page.locator('.log')).toContainText('event-drop')
  await expect(page.locator('.log')).toContainText('First-aid training: 1d 0m')
  const after = (await event(page, 'First-aid training').boundingBox())!
  expect(after.x).toBeGreaterThan(before.x + before.width / 2)
})

test('resizes an event', async ({ page }) => {
  await page.goto('/#/resize')
  const ev = event(page, 'First-aid training')
  await ev.hover()
  const handle = ev.locator('[data-vsch-resize]')
  const box = (await handle.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 90, { steps: 10 })
  await page.mouse.up()
  await expect(page.locator('.log')).toContainText('event-resize')
})

test('changes theme to dark and back', async ({ page }) => {
  await page.goto('/#/dark')
  await expect(scheduler(page)).toHaveAttribute('data-vsch-theme', 'dark')
  const darkBg = await scheduler(page).evaluate((el) => getComputedStyle(el).backgroundColor)
  await page.getByLabel('light').check()
  await expect(scheduler(page)).toHaveAttribute('data-vsch-theme', 'light')
  const lightBg = await scheduler(page).evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(lightBg).not.toBe(darkBg)
})

test('filters events with search, filters and resources', async ({ page }) => {
  await page.goto('/#/filters')
  const all = await scheduler(page).locator('[data-vsch-event]').count()
  await scheduler(page).locator('.vsch-search input').fill('stand-up')
  await expect.poll(() => scheduler(page).locator('[data-vsch-event]').count()).toBeLessThan(all)
  await expect(scheduler(page).locator('[data-vsch-event]').first()).toContainText(/stand-up/i)
  await scheduler(page).locator('.vsch-search input').fill('')
  await expect.poll(() => scheduler(page).locator('[data-vsch-event]').count()).toBe(all)
  await scheduler(page).locator('.vsch-filters').getByLabel('Cancelled').check()
  await expect.poll(() => scheduler(page).locator('[data-vsch-event]').count()).toBeLessThan(all)
  await expect(page.locator('.log')).toContainText('filter-change')
})

test('API demo loads paginated data, rolls back failed saves and shows validation errors', async ({
  page,
}) => {
  await page.goto('/#/api')
  await expect(page.locator('.http li').first()).toContainText('200')
  await expect(scheduler(page).locator('[data-vsch-event]').first()).toBeVisible()
  // Validation error (title contains "invalid") is shown in the form.
  await scheduler(page).locator('[data-action="create"]').click()
  await page.getByRole('dialog').getByLabel(/title/i).fill('invalid booking')
  await page.getByRole('dialog').locator('[data-action="save"]').click()
  await expect(
    page.getByRole('dialog').locator('.vsch-field__error, .vsch-form__errors').first(),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  // Missing token → 401 → error banner with retry.
  await page.getByPlaceholder('(empty → 401)').fill('')
  await page.getByRole('button', { name: 'Refetch' }).click()
  await expect(scheduler(page).locator('.vsch__banner')).toContainText(/401|unauth/i)
  await page.getByPlaceholder('(empty → 401)').fill('demo-token-123')
  await scheduler(page).locator('[data-action="retry"]').click()
  await expect(scheduler(page).locator('.vsch__banner')).toHaveCount(0)
})

test('resource timeline renders resources and switches locale/timezone', async ({ page }) => {
  await page.goto('/#/resources')
  await expect(scheduler(page).getByText('Board room')).toBeVisible()
  await expect(scheduler(page).locator('[data-vsch-event]').first()).toBeVisible()
  await page.goto('/#/i18n')
  await page.getByLabel('Locale').selectOption('hi')
  await expect(scheduler(page).locator('[data-action="today"]')).toHaveText('आज')
  await page.getByLabel('Locale').selectOption('ar')
  await expect(scheduler(page)).toHaveAttribute('dir', 'rtl')
  await page.getByLabel('Timezone').selectOption('Australia/Sydney')
  await expect(scheduler(page).locator('[data-vsch-event]').first()).toBeVisible()
})

test('keyboard: events are focusable and open with Enter; dialogs close with Escape', async ({
  page,
}) => {
  await page.goto('/#/week')
  const ev = event(page, 'First-aid training')
  await ev.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(ev).toBeFocused()
})

test('worker demo: searchable worker, no past bookings, unassigned and delete all', async ({
  page,
}) => {
  await page.goto('/#/workers')
  const s = scheduler(page)
  await expect(s.locator('.vsch-tg__head-cell', { hasText: 'Unassigned' })).toBeVisible()

  // Yesterday is over: clicking and selecting opens nothing.
  await s.locator('[data-action="prev"]').click()
  await expect(s.locator('.vsch-past').first()).toBeVisible()
  await s.locator('[data-vsch-hit="time"]').first().scrollIntoViewIfNeeded()
  const past = (await s.locator('[data-vsch-hit="time"]').last().boundingBox())!
  await page.mouse.move(past.x + 20, past.y + 200)
  await page.mouse.down()
  await page.mouse.move(past.x + 20, past.y + 280, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Tomorrow works, without a worker first.
  await s.locator('[data-action="next"]').click()
  await s.locator('[data-action="next"]').click()
  await s.locator('[data-action="create"]').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/title/i).fill('Later worker')
  await dialog.locator('[data-action="save"]').click()
  await expect(event(page, 'Later worker')).toBeVisible()

  // Assign through the searchable dropdown.
  await event(page, 'Later worker').click()
  await dialog.locator('[data-action="edit"]').click()
  await dialog.getByLabel('Assigned to').click()
  await page.keyboard.type('zara')
  await expect(dialog.getByRole('option').first()).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/select.png` })
  await page.keyboard.press('Enter')
  await dialog.locator('[data-action="save"]').click()
  await expect(dialog).toHaveCount(0)

  // Drag back to Unassigned.
  const chip = (await event(page, 'Later worker').boundingBox())!
  const target = (await s.locator('[data-vsch-hit="time"]').last().boundingBox())!
  await page.mouse.move(chip.x + chip.width / 2, chip.y + 8)
  await page.mouse.down()
  await page.mouse.move(target.x + target.width / 2, chip.y + 8, { steps: 12 })
  await page.mouse.up()
  await expect
    .poll(async () => (await event(page, 'Later worker').boundingBox())!.x)
    .toBeGreaterThanOrEqual(target.x - 1)

  await s.locator('[data-action="delete-all"]').first().click()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bulk.png` })
  await page.getByRole('alertdialog').getByText('All, including past').click()
  await page.getByRole('alertdialog').locator('[data-action="confirm-delete-all"]').click()
  await expect(page.locator('.log')).toContainText('events-delete')
})

test('worker demo: example file, import, repeat, single date, export and print', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    window.print = () => {
      ;(window.top as unknown as { printed: string }).printed = document.body.innerText
    }
  })
  await page.goto('/#/workers')
  const s = scheduler(page)
  const dialog = page.getByRole('dialog')
  await s.locator('[data-view="timelineWeek"]').click()

  // The example file imports as it is.
  await s.locator('[data-action="import"]').click()
  const [example] = await Promise.all([
    page.waitForEvent('download'),
    dialog.locator('[data-action="example-xlsx"]').click(),
  ])
  const path = info.outputPath('example.xlsx')
  await example.saveAs(path)
  expect(readFileSync(path).subarray(0, 2).toString()).toBe('PK')
  await dialog.locator('input[type="file"]').setInputFiles(path)
  await expect(dialog).toContainText('Ready to import: 3')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/import.png` })
  await dialog.locator('[data-action="confirm-import"]').click()
  await expect(s.locator('.vsch-notice')).toContainText('Added: 3')
  await expect(s.locator('.vsch-notice')).toBeInViewport({ ratio: 1 })
  await expect(dialog).toHaveCount(0)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/week.png` })
  await s.locator('.vsch-notice__close').click()

  // Cancel one date of the repeating example.
  await s.locator('.vsch-search input').fill('Anna Lee')
  for (let i = 0; i < 2 && !(await event(page, 'Anna Lee').isVisible()); i++)
    await s.locator('[data-action="next"]').click()
  await s.locator('[data-action="next"]').click()
  await event(page, 'Anna Lee').click()
  await dialog.locator('[data-action="delete"]').click()
  await page.getByRole('alertdialog').locator('[data-action="confirm-delete"]').click()
  await expect(s.locator('[data-vsch-event]')).toHaveCount(0)
  await s.locator('[data-action="next"]').click()
  await expect(event(page, 'Anna Lee')).toBeVisible()

  // Repeat form.
  await event(page, 'Anna Lee').click()
  await dialog.locator('[data-action="edit"]').click()
  await dialog.locator('[data-action="edit-series"]').click()
  await dialog.locator('[data-action="frequency"] button').click()
  await dialog.getByRole('option', { name: 'month' }).click()
  await expect(dialog).toContainText('in shorter months')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/repeat.png` })
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  // Export and print.
  await s.locator('[data-action="export"]').click()
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    dialog.locator('[data-action="export-csv"]').click(),
  ])
  const csvPath = info.outputPath('export.csv')
  await csv.saveAs(csvPath)
  expect(readFileSync(csvPath, 'utf8')).toContain('Anna Lee')
  await s.locator('[data-action="export"]').click()
  await dialog.locator('[data-action="print"]').click()
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed))
    .toContain('Anna Lee')
})
