import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const CONCERN = 'The bus from our street stopped running on weekends in March and I cannot get to my Saturday shifts without paying for a taxi.'

async function checkAccessibility(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
}

async function findAddress(page: Page, typed: string, full: string) {
  await page.goto('/')
  await checkAccessibility(page)
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByLabel('Street address').fill(typed)
  await page.getByRole('button', { name: full }).click()
}

async function writeConcern(page: Page, concern: string) {
  await page.getByLabel("What's on your mind?").fill(concern)
  await page.getByLabel('Your name').fill('Morgan Taylor')
  await checkAccessibility(page)
  await page.getByRole('button', { name: 'Draft my message' }).click()
}

test('a real Hobart address leads to a filled-in email to its MP', async ({ page, context }) => {
  await findAddress(page, '50 macquarie', '50 Macquarie St, Hobart TAS 7000')
  await expect(page.getByRole('checkbox', { name: /Andrew Wilkie MP/ })).toBeChecked()
  await expect(page.getByRole('group', { name: /Senators for Tasmania/ }).getByRole('checkbox')).toHaveCount(12)
  await checkAccessibility(page)
  await page.getByRole('checkbox', { name: /Senator Jacqui Lambie/ }).check()
  await page.getByRole('button', { name: 'Continue with 2' }).click()

  await writeConcern(page, CONCERN)
  await expect(page.getByLabel('Message to Andrew Wilkie MP')).toHaveValue(/^Dear Andrew Wilkie,\n\nOur weekend bus/)
  await checkAccessibility(page)
  await page.getByRole('button', { name: 'Looks good, next' }).click()

  const email = new URL((await page.getByRole('link', { name: 'Open in my email app' }).getAttribute('href'))!)
  expect(email.protocol + email.pathname).toBe('mailto:Andrew.Wilkie.MP@aph.gov.au')
  expect(email.searchParams.get('subject')).toBe('Weekend buses & shift workers')
  expect(email.searchParams.get('body')).toContain('Yours sincerely,\r\nMorgan Taylor\r\n50 Macquarie St, Hobart TAS 7000')

  const lambie = page.getByRole('article', { name: /Jacqui Lambie/ })
  await lambie.getByRole('button', { name: 'Copy message' }).click()
  await expect(lambie.getByRole('link', { name: 'Open their Parliament page' })).toHaveAttribute('href', /aph\.gov\.au.*MPID=250026$/)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Dear Senator Lambie,/)
  await checkAccessibility(page)

  expect(await context.cookies()).toEqual([])
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('a Sydney address finds the member for Sydney and 12 NSW senators', async ({ page }) => {
  await findAddress(page, '483 george', '483 George St, Sydney NSW 2000')
  await expect(page.getByText('Member for Sydney')).toBeVisible()
  await expect(page.getByRole('group', { name: /Senators for New South Wales/ }).getByRole('checkbox')).toHaveCount(12)
})

test('an address placed only at street level goes to the electorate list', async ({ page }) => {
  await findAddress(page, '1 stuart', '1 Stuart Hwy, Alice Springs NT 0870')
  await page.getByLabel('State or territory').selectOption('NT')
  await page.getByLabel('Electorate', { exact: true }).selectOption('Lingiari')
  await checkAccessibility(page)
  await page.getByRole('button', { name: 'Find my representatives' }).click()
  await expect(page.getByRole('checkbox', { name: /Marion Scrymgour MP/ })).toBeChecked()
})

test('a threat is refused and the words are kept for editing', async ({ page }) => {
  await findAddress(page, '483 george', '483 George St, Sydney NSW 2000')
  await page.getByRole('button', { name: 'Continue with 1' }).click()
  const threat = `${CONCERN} Fix it or you will regret it.`
  await writeConcern(page, threat)
  await expect(page.getByRole('heading', { name: "We can't draft this one" })).toBeVisible()
  await page.getByRole('button', { name: 'Edit my message' }).click()
  await expect(page.getByLabel("What's on your mind?")).toHaveValue(threat)
})
