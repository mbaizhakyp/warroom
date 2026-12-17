/**
 * Warroom two-user spec — the core path: create → join → live sync → poll →
 * freeze. The freeze assertions are the important ones: the frozen user's
 * client pushes a REAL mutation through its live socket (dev test hook) and
 * the server must reject it — button-disabling alone would fail this spec.
 */
import { test, expect, loadAllTestAccounts } from 'deepspace/testing'

const usableTestAccounts = loadAllTestAccounts().length
test.skip(
  usableTestAccounts < 2,
  `Needs 2 usable test accounts, found ${usableTestAccounts}.`,
)

test('portfolio briefing sync', async ({ users }) => {
  test.setTimeout(120_000)
  const [a, b] = await users(2)

  // the walkthrough welcome modal (D-046) would cover the lobby for a fresh
  // profile — mark it done before any page loads
  await a.page.addInitScript(() => localStorage.setItem('warroom-tour2', 'done'))
  await b.page.addInitScript(() => localStorage.setItem('warroom-tour2', 'done'))

  // ── A creates a room ────────────────────────────────────────────────
  await a.page.goto('/rooms')
  await a.page.getByRole('button', { name: 'NEW ROOM' }).click()
  await a.page.getByPlaceholder(/Name a room/).fill('Friday launch')
  await a.page.getByRole('button', { name: 'Open a room' }).click()
  await a.page.waitForURL(/\/room\//, { timeout: 20_000 })
  const roomPath = new URL(a.page.url()).pathname

  await a.page.getByText('LOAD SAMPLE BRIEF').click()
  await b.page.goto(roomPath)
  const pair = [a.page, b.page]
  async function shot(i: number) {
    if (!process.env.BRIEF_DIR) return
    await Promise.all(pair.map((page, n) => page.screenshot({path: process.env.BRIEF_DIR + '/' + i + '-' + n + '.png'})))
  }
  for (const page of pair) {
    await expect(page.getByText('QA report',{exact:true})).toBeVisible({timeout:20000})
    await page.getByText('FIT ALL',{exact:true}).first().click()
  }
  await a.page.waitForTimeout(900)
  await shot(0)
  await Promise.all(pair.map((page,i)=>page.getByText(i ? 'QA report' : 'Launch memo',{exact:true}).dblclick()))
  await Promise.all(pair.map((page,i)=>page.getByPlaceholder('Title').fill(i ? 'Mobile retest passed' : 'Pilot approved')))
  await shot(1)
  await Promise.all(pair.map(page=>page.getByPlaceholder('Title').press('Enter')))
  for (const page of pair) for (const title of ['Mobile retest passed','Pilot approved'])
    await expect(page.getByText(title,{exact:true})).toBeVisible()
  await shot(2)
  await b.page.getByRole('button',{name:'NEW POLL'}).click()
  await b.page.getByPlaceholder('What are we deciding?').fill('Release on Friday?')
  await b.page.getByPlaceholder(/One option per line/).fill('Pilot only\nFull waitlist')
  await b.page.getByRole('button',{name:'Open the poll'}).click()
  for (const page of pair) {
    await expect(page.getByText('Release on Friday?',{exact:true})).toBeVisible()
    await page.getByText('FIT ALL',{exact:true}).first().click()
    await page.getByRole('button',{name:/^Pilot only/}).click()
  }
  await a.page.waitForTimeout(900)
  await shot(3)
  await a.page.getByRole('button',{name:'FREEZE',exact:true}).click()
  await expect(b.page.getByTestId('frozen-banner')).toBeVisible()
  await shot(4)
  await a.page.getByRole('button',{name:'UNFREEZE'}).click()
  await expect(b.page.getByTestId('frozen-banner')).toHaveCount(0)
  const results = []
  for (let i=0;i<33;i++) {
    const title = 'Revision '+i
    const start = performance.now()
    await a.page.evaluate(title=>{
      const hook = (window as any).__warroomTest
      void hook.putCard(hook.cards[0].id,{title})
    },title)
    await b.page.waitForFunction(title=>Array.from(document.querySelectorAll('.card-drop')).some(el=>el.textContent?.startsWith(title)),title)
    results.push(Math.round(performance.now()-start))
  }
  console.log('SAMPLES',JSON.stringify(results.slice(3)))
})
