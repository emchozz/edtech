import { test, expect } from '@playwright/test'

/**
 * The core flow, end to end: intake, choose a programme, generate the checklist,
 * mark an item complete, and confirm the score, the missing list, and the
 * timeline all move together.
 *
 * This is also the only test that exercises HTTP. The API tests execute against
 * the schema directly, so the transport is proven here rather than assumed.
 */

const PROGRAMME_ID = 'prg-ucl-msc-cs'
const IELTS = 'req-ucl-cs-ielts'

/**
 * Waits until the page is interactive.
 *
 * Pages are server rendered, so the inputs exist in the DOM before Vue attaches
 * to them. Typing into that window updates the DOM but not the component state,
 * and the value is silently dropped. The submit controls stay disabled until
 * hydration finishes, which gives this a real signal to wait on rather than a
 * fixed sleep.
 */
async function waitForInteractive(
  page: import('@playwright/test').Page,
  testId: string,
) {
  await expect(page.getByTestId(testId)).toBeEnabled()
}

async function completeIntake(page: import('@playwright/test').Page) {
  await page.goto('/')
  await waitForInteractive(page, 'submit-profile')

  await page.getByTestId('name').fill('Amara Okafor')
  await page.getByTestId('email').fill(`amara.${Date.now()}@example.com`)
  await page.getByTestId('educationLevel').selectOption('BACHELORS')
  await page.getByTestId('gpa').fill('3.6')
  await page.getByTestId('targetTerm').fill('Autumn 2027')
  await page.getByTestId('submit-profile').click()

  await expect(page).toHaveURL(/\/programmes$/)
}

test('a student can go from intake to a live readiness score', async ({
  page,
}) => {
  await completeIntake(page)

  // Catalogue filtering narrows to the target programme.
  await expect(page.getByRole('button', { name: 'Filter' })).toBeEnabled()
  await page.getByTestId('search').fill('Computer Science')
  await page.getByRole('button', { name: 'Filter' }).click()
  await expect(page.getByTestId('result-count')).toHaveText('1 programme found')

  await page.getByTestId(`programme-${PROGRAMME_ID}`).click()
  await expect(
    page.getByRole('heading', { name: 'MSc Computer Science' }),
  ).toBeVisible()

  await page.getByTestId('start-checklist').click()
  await expect(page).toHaveURL(new RegExp(`/dashboard/.+/${PROGRAMME_ID}$`))

  // Nothing done yet.
  await expect(page.getByTestId('readiness-percent')).toHaveText('0%')
  await expect(page.getByTestId('readiness-fraction')).toHaveText('0 of 6')
  await expect(page.getByTestId(`missing-${IELTS}`)).toBeVisible()

  // Due dates come from the deadline minus the offset: 2027-01-15 minus 60 days.
  await expect(page.getByTestId(`item-${IELTS}`)).toContainText('16 Nov 2026')

  // Marking one of six required items complete.
  await page.getByTestId(`toggle-${IELTS}`).check()

  await expect(page.getByTestId('readiness-percent')).toHaveText('17%')
  await expect(page.getByTestId('readiness-fraction')).toHaveText('1 of 6')
  await expect(page.getByTestId(`missing-${IELTS}`)).toHaveCount(0)

  // The timeline entry for that requirement follows the checklist.
  await expect(page.getByTestId('timeline').first()).not.toContainText(
    'Overdue',
  )

  // Unticking puts it straight back.
  await page.getByTestId(`toggle-${IELTS}`).uncheck()
  await expect(page.getByTestId('readiness-percent')).toHaveText('0%')
  await expect(page.getByTestId(`missing-${IELTS}`)).toBeVisible()
})

test('progress and notes survive a reload of the dashboard', async ({
  page,
}) => {
  await completeIntake(page)

  await page.goto(`/programmes/${PROGRAMME_ID}`)
  await page.getByTestId('start-checklist').click()
  await expect(page).toHaveURL(new RegExp(`/dashboard/.+/${PROGRAMME_ID}$`))

  await page.getByTestId(`toggle-${IELTS}`).check()
  await expect(page.getByTestId('readiness-percent')).toHaveText('17%')

  await page.getByTestId(`notes-toggle-${IELTS}`).click()
  await page
    .getByTestId(`notes-input-${IELTS}`)
    .fill('Sat on 3 June, 7.5 overall.')
  await page.getByTestId(`notes-save-${IELTS}`).click()
  await expect(page.getByTestId(`note-${IELTS}`)).toHaveText(
    'Sat on 3 June, 7.5 overall.',
  )

  await page.reload()

  await expect(page.getByTestId('readiness-percent')).toHaveText('17%')
  await expect(page.getByTestId(`note-${IELTS}`)).toHaveText(
    'Sat on 3 June, 7.5 overall.',
  )
})

test('the intake form reports validation errors without submitting', async ({
  page,
}) => {
  await page.goto('/')
  await waitForInteractive(page, 'submit-profile')

  await page.getByTestId('name').fill('A')
  await page.getByTestId('email').fill('not-an-email')
  await page.getByTestId('submit-profile').click()

  await expect(page.getByText('Enter your full name')).toBeVisible()
  await expect(page.getByText('Enter a valid email address')).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
})

test('a profile id left from a previous server run recovers without an error', async ({
  page,
}) => {
  // The store is in memory, so a restart leaves the browser holding an id the
  // server no longer knows. That is normal use, not an edge case.
  await page.addInitScript(() => {
    window.localStorage.setItem('admissions.profileId', 'profile-long-gone')
  })

  await page.goto('/')
  await waitForInteractive(page, 'submit-profile')

  // The stale id is discarded, so the page offers intake rather than an edit
  // form for a profile that cannot be saved.
  await expect(
    page.getByRole('heading', { name: 'Tell us about you' }),
  ).toBeVisible()
  await expect(page.locator('[role="alert"]')).toHaveCount(0)

  await page.getByTestId('name').fill('Miras Dedejic')
  await page.getByTestId('email').fill(`miras.${Date.now()}@example.com`)
  await page.getByTestId('targetTerm').fill('Autumn 2027')
  await page.getByTestId('submit-profile').click()

  await expect(page).toHaveURL(/\/programmes$/)
})

test('the intake form refuses two test scores with the same label', async ({
  page,
}) => {
  await page.goto('/')
  await waitForInteractive(page, 'submit-profile')

  await page.getByTestId('name').fill('Amara Okafor')
  await page.getByTestId('email').fill(`amara.${Date.now()}@example.com`)
  await page.getByTestId('targetTerm').fill('Autumn 2027')

  const addScore = page.getByRole('button', { name: 'Add a test score' })
  await addScore.click()
  await page.getByLabel('Test name 1').fill('IELTS')
  await page.getByLabel('Score 1').fill('8')

  await addScore.click()
  await page.getByLabel('Test name 2').fill('IELTS')
  await page.getByLabel('Score 2').fill('6')

  await page.getByTestId('submit-profile').click()

  await expect(page.getByText(/listed IELTS twice/i)).toBeVisible()
  await expect(page).toHaveURL(/\/$/)

  // Correcting the label clears the block and lets the profile through.
  await page.getByLabel('Test name 2').fill('GRE')
  await page.getByLabel('Score 2').fill('320')
  await page.getByTestId('submit-profile').click()

  await expect(page).toHaveURL(/\/programmes$/)
})
