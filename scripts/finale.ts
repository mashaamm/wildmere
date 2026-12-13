// Plays the whole story from the cave to The End, at desktop or phone width, and reads where the
// camera went, which memory played at each place, and whether the traveller moved.
// Usage: bun scripts/finale.ts [phone]   (run bun run build first)
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
const vp = process.argv[2] === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 800 }
const phone = process.argv[2] === 'phone'
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] })
const p = await (await b.newContext({ viewport: vp, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone })).newPage()
const errors: string[] = []
p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await p.goto('file://' + resolve('dist/index.html') + (phone ? '?touch' : ''))
await p.waitForFunction(() => (window as any).__fps !== undefined, null, { timeout: 60000 })
const ev = (js: string) => p.evaluate(js) as Promise<any>
await ev(`__wm.reset(); __wm.start(); __wm.setTime(0.45); ['moonwell','watchtower','heartwood','temple','altar','cove'].forEach(i=>__wm.find(i))`)
await p.waitForTimeout(4500); await ev(`document.getElementById('ending').hidden = true`)
const m = await ev('__wm.mouth')
await ev(`__wm.teleport(${m.x + m.outX * 7}, ${m.z + m.outZ * 7}); __wm.face(${m.x}, ${m.z}, 0.1)`)
await p.waitForTimeout(300)
await p.keyboard.down('KeyW')
const t0 = Date.now(); while (!(await ev('__wm.cave()')).inside && Date.now() - t0 < 5000) await p.waitForTimeout(100)
await p.keyboard.up('KeyW')
await p.waitForTimeout(6000)
const caveMem = await ev('__wm.memory()')
const spots = await ev('__wm.caveSpots()')
await ev(`__wm.face(${spots.lantern.x}, ${spots.lantern.z}, 0.05)`); await p.waitForTimeout(300)
await p.screenshot({ path: `shots/fin-${vp.width}-0-cave-memory.png` })
// walk out: the finale starts
await ev(`__wm.face(${spots.exit.x}, ${spots.exit.z}, 0)`)
await p.keyboard.down('KeyW')
const t1 = Date.now(); while ((await ev('__wm.cave()')).inside && Date.now() - t1 < 15000) await p.waitForTimeout(100)
await p.keyboard.up('KeyW')
while (!(await ev('__wm.finale()')).active) await p.waitForTimeout(100)
const before = (await ev('__wm.state()')).player
const seen: { id: string; caption: string; memory: string | null; at: number }[] = []
const tStart = Date.now()
let n = 0
while (Date.now() - tStart < 330000) {
  const f = await ev('__wm.finale()')
  if (!f.active && f.theEnd) break
  if (f.active && (!seen.length || seen[seen.length - 1].id !== f.id)) seen.push({ id: f.id, caption: '', memory: null, at: Math.round((Date.now() - tStart) / 1000) })
  const last = seen[seen.length - 1]
  if (last && f.caption && !last.caption) {
    last.caption = f.caption
    last.memory = (await ev('__wm.memory()'))?.id ?? null
    await p.waitForTimeout(2500)
    await p.screenshot({ path: `shots/fin-${vp.width}-${++n}-${f.id}.png` })
  }
  // try to walk: must not move during the finale
  await p.keyboard.down('KeyW'); await p.waitForTimeout(150); await p.keyboard.up('KeyW')
}
const after = (await ev('__wm.state()')).player
await p.waitForTimeout(500)
await p.screenshot({ path: `shots/fin-${vp.width}-9-the-end.png` })
const f = await ev('__wm.finale()')
console.log(JSON.stringify({ caveMem, seen, moved: +Math.hypot(after.x - before.x, after.z - before.z).toFixed(2), final: f, seconds: Math.round((Date.now() - tStart) / 1000), fps: await ev('window.__fps'), errors }, null, 0))
await b.close()
