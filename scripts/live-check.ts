// Opens a published URL in Chrome, starts the game, walks a little and reports errors and fps.
// Usage: bun scripts/live-check.ts <url>
import { chromium } from 'playwright-core'
const url = process.argv[2]
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const out: Record<string, unknown> = {}
for (const [name, vp, touch] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 844 }, true]] as const) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 })
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(url)
  await page.waitForFunction(() => (window as any).__fps !== undefined, null, { timeout: 90000 })
  await page.click('#start')
  const a = await page.evaluate('window.__wm.state().player') as { x: number; z: number }
  await page.evaluate('window.__wm.stick(0, 1)'); await page.waitForTimeout(2000); await page.evaluate('window.__wm.stick(0, 0)')
  const b = await page.evaluate('window.__wm.state().player') as { x: number; z: number }
  await page.screenshot({ path: `shots/live-${name}.png` })
  out[name] = { moved: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), fps: await page.evaluate('window.__fps'), errors }
  await ctx.close()
}
await browser.close()
console.log(JSON.stringify(out))
