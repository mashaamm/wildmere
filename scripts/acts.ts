// Checks the finale act by act: jumps to each shot, takes screenshots while the act plays,
// and reads who is on stage, how ghostly they are, what is being said, the ships, the storm
// and the music. Usage: bun scripts/acts.ts [phone] [first shot] [last shot]   (bun run build first)
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
const phone = process.argv[2] === 'phone'
const first = Number(process.argv[3] ?? 0), last = Number(process.argv[4] ?? 10)
const vp = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] })
const p = await (await b.newContext({ viewport: vp, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone })).newPage()
const errors: string[] = []
p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await p.goto('file://' + resolve('dist/index.html') + (phone ? '?touch' : ''))
await p.waitForFunction(() => (window as any).__fps !== undefined, null, { timeout: 90000 })
const ev = (js: string) => p.evaluate(js) as Promise<any>
// a real click, so the browser lets sound start
await p.click('#start')
await ev(`__wm.reset(); __wm.setTime(0.45); ['moonwell','watchtower','heartwood','temple','altar','cove','cave'].forEach(i=>__wm.find(i))`)
await p.waitForTimeout(4200) // the six-found card comes 3.5 s after the sixth find
await ev(`document.getElementById('ending').hidden = true`)
await ev('__wm.playFinale()')
const shots: string[] = (await ev('__wm.finale()')).shots
const out: any[] = []
for (let n = first; n <= Math.min(last, shots.length - 1); n++) {
  await ev(`__wm.finaleJump(${n})`)
  const id = shots[n]
  const marks = id.startsWith('act:') ? [4.2, 9, 15, 21, 27].map((s) => s + 2.6) : [4.5]
  let waited = 0
  for (const at of marks) {
    const f = await ev('__wm.finale()')
    if (!f.active || f.id !== id) break
    await p.waitForTimeout((at - waited) * 1000)
    waited = at
    const f2 = await ev('__wm.finale()')
    if (!f2.active || f2.id !== id) break
    const mem = await ev('__wm.memory()')
    const said = await ev('__wm.speech()')
    if (process.env.DEBUG) console.log(JSON.stringify(await ev('__wm.speechDebug()')))
    out.push({ id, t: f2.t, mem: mem && { id: mem.id, t: mem.t, roles: mem.roles.join(','), ghost: mem.ghost, ships: mem.ships, storm: mem.storm }, said, music: (await ev('__wm.music()')).mood, cam: (await ev('__wm.state()')).camera, fps: await ev('window.__fps') })
    await p.screenshot({ path: `shots/act-${vp.width}-${n}-${id.replace('act:', '')}-${Math.round(at)}.png` })
  }
}
console.log(out.map((o) => JSON.stringify(o)).join('\n'))
console.log(JSON.stringify({ errors, audio: await ev('__wm.audio()') }))
await b.close()
