// Checks the memories you glimpse in normal play: finds each place, stands near it, and
// screenshots the ghosts acting out its page. Usage: bun scripts/glimpses.ts   (bun run build first)
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] })
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
const errors: string[] = []
p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await p.goto('file://' + resolve('dist/index.html'))
await p.waitForFunction(() => (window as any).__fps !== undefined, null, { timeout: 90000 })
const ev = (js: string) => p.evaluate(js) as Promise<any>
await ev('__wm.reset(); __wm.start(); __wm.setTime(0.45)')
const places: { id: string; x: number; z: number }[] = await ev('__wm.places')
const out: any[] = []
for (const pl of places) {
  await ev(`__wm.teleport(${pl.x + 9}, ${pl.z + 9}); __wm.face(${pl.x}, ${pl.z}, 0.3)`)
  await p.waitForTimeout(400)
  await ev(`__wm.find('${pl.id}')`)
  await p.waitForTimeout(6000)
  out.push({ id: pl.id, memory: await ev('__wm.memory()') })
  await p.screenshot({ path: `shots/glimpse-${pl.id}.png` })
}
console.log(JSON.stringify({ out, errors, fps: await ev('window.__fps') }))
await b.close()
