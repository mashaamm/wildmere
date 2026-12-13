// C19 and A6: travel from the map and your own pins, played in Chrome at 1280 and 390 px.
// Usage: bun scripts/travel.ts   (after bun run build)
import { chromium, type Page } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const url = process.env.URL ?? 'file://' + resolve('dist/index.html')
const out = resolve('shots')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] })

type P = { x: number; y: number; z: number }
type Pop = { open: boolean; title: string; go: boolean; pin: boolean; remove: boolean }
const wm = <T = unknown>(page: Page, js: string) => page.evaluate(`window.__wm.${js}`) as Promise<T>
const pos = async (page: Page) => (await wm<{ player: P }>(page, 'state()')).player
const wait = (page: Page, ms: number) => page.waitForTimeout(ms)
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => +Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)
const SIX = ['moonwell', 'watchtower', 'heartwood', 'temple', 'altar', 'cove']

async function open(viewport: { width: number; height: number }, touch: boolean, reset = true, reuse?: Awaited<ReturnType<typeof browser.newContext>>) {
  const ctx = reuse ?? await browser.newContext({ viewport, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch })
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url + (touch ? '?touch' : ''))
  await page.waitForFunction(() => (window as unknown as { __fps?: number }).__fps !== undefined, null, { timeout: 60000 })
  if (reset) await wm(page, 'reset()')
  await wm(page, 'start()')
  await wm(page, 'setTime(0.45)')
  await wait(page, 1500)
  return { page, ctx, errors }
}
async function tapMap(page: Page, x: number, z: number, touch: boolean) {
  const pt = await wm<{ x: number; y: number }>(page, `mapPoint(${x}, ${z})`)
  if (process.env.DBG) console.log('under', await page.evaluate(`(() => { const e = document.elementFromPoint(${pt.x}, ${pt.y}); return e ? (e.id || e.className || e.tagName) + ' ' + (e.parentElement?.id ?? '') : null })()`))
  if (touch) await page.touchscreen.tap(pt.x, pt.y)
  else await page.mouse.click(pt.x, pt.y)
  await wait(page, 150)
  return wm<Pop>(page, 'pop()')
}
async function openMap(page: Page, touch: boolean) {
  if (touch) await page.tap('#mapBtn')
  else await page.keyboard.press('KeyM')
  await wait(page, 250)
}

const report: Record<string, unknown> = {}

// ---- desktop ----------------------------------------------------------------------
{
  const { page, ctx, errors } = await open({ width: 1280, height: 800 }, false)
  const r: Record<string, unknown> = {}
  const places = await wm<{ id: string; x: number; z: number }[]>(page, 'places')
  const at = (id: string) => places.find((p) => p.id === id)!

  // an unfound place offers no travel
  await openMap(page, false)
  r.unfoundPop = await tapMap(page, at('moonwell').x, at('moonwell').z, false)
  r.seaPop = (await tapMap(page, -470, -470, false)).title

  // find the six, then travel to the Moonwell by clicking its star
  for (const id of SIX) await wm(page, `find('${id}')`)
  await page.keyboard.press('Escape'); await wait(page, 300)
  await openMap(page, false)
  r.moonwellPop = await tapMap(page, at('moonwell').x, at('moonwell').z, false)
  await page.screenshot({ path: `${out}/travel-1280-1-pop.png` })
  await page.click('#popGo')
  await wait(page, 380)
  await page.screenshot({ path: `${out}/travel-1280-2-flare.png` })
  await wait(page, 600)
  await page.screenshot({ path: `${out}/travel-1280-3-arrive.png` })
  r.beaconOnArrival = await wm(page, 'beacon()')
  await wait(page, 600)
  const p1 = await pos(page)
  r.moonwellDist = dist(p1, at('moonwell'))
  // the "one more secret" card comes up a few seconds after the sixth find
  await page.waitForSelector('#endingClose', { state: 'visible', timeout: 6000 }).then(() => page.click('#endingClose')).catch(() => {})
  r.mapClosedAfterTravel = !(await page.evaluate(() => document.getElementById('bigmap')!.classList.contains('open')))

  // every found place, by the travel hook: distance and ground under you
  const spots = await wm<Record<string, { x: number; z: number }>>(page, 'spots()')
  const arrivals: Record<string, unknown> = {}
  for (const id of SIX) {
    await wm(page, `travel('${id}')`)
    await wait(page, 1300)
    const p = await pos(page)
    arrivals[id] = { toSpot: dist(p, spots[id]), toPlace: dist(p, at(id)), y: p.y }
    await wait(page, 1600)
    await page.screenshot({ path: `${out}/travel-1280-at-${id}.png` })
  }
  r.arrivals = arrivals

  // a pin on walked land: typing its name neither walks nor closes the map
  await wm(page, "travel('moonwell')"); await wait(page, 1500)
  const here = await pos(page)
  await openMap(page, false)
  // further out along the line from the Moonwell to you, clear of its star
  const mw = at('moonwell'), k = 30 / Math.max(1, dist(here, mw))
  const pinAt = { x: here.x + (here.x - mw.x) * k, z: here.z + (here.z - mw.z) * k }
  r.landPop = await tapMap(page, pinAt.x, pinAt.z, false)
  if (!(r.landPop as Pop).pin) { await page.screenshot({ path: `${out}/debug-land.png` }); console.log(JSON.stringify(r), errors); throw new Error('no pin offered') }
  await page.fill('#pinName', '')
  await page.keyboard.type('Wm sad Home')
  await wait(page, 400)
  r.movedWhileTyping = dist(await pos(page), here)
  r.mapOpenWhileTyping = await page.evaluate(() => document.getElementById('bigmap')!.classList.contains('open'))
  await page.screenshot({ path: `${out}/travel-1280-4-pin-name.png` })
  await page.keyboard.press('Enter'); await wait(page, 300)
  r.pinsAfterAdd = await wm(page, 'pins()')
  r.mapStillOpenAfterPin = await page.evaluate(() => document.getElementById('bigmap')!.classList.contains('open'))
  await page.screenshot({ path: `${out}/travel-1280-5-map-pin.png` })
  // a far unexplored corner of land
  let unexplored: Pop | null = null
  for (const [x, z] of [[300, 330], [350, -300], [-380, -40], [100, -380], [380, 40]]) {
    const pp = await tapMap(page, x, z, false)
    if (pp.title === 'Not explored yet') { unexplored = pp; break }
  }
  r.unexploredPop = unexplored?.title ?? 'no unexplored land found'
  await page.keyboard.press('Escape'); await wait(page, 200)

  // travel to the pin
  await wm(page, "travel('watchtower')"); await wait(page, 1500)
  await openMap(page, false)
  const pin = (r.pinsAfterAdd as { id: string; x: number; z: number }[])[0]
  r.pinPop = await tapMap(page, pin.x, pin.z, false)
  await page.click('#popGo'); await wait(page, 1300)
  r.pinDist = dist(await pos(page), pin)

  // finale: travel refused while it plays
  await wm(page, 'playFinale()'); await wait(page, 800)
  const before = await pos(page)
  await wm(page, "travel('cove')"); await wait(page, 1300)
  r.movedDuringFinale = dist(await pos(page), before)
  await wm(page, 'skipFinale()'); await wait(page, 600)
  await page.click('#theEndClose').catch(() => {})

  // the cave: travel there, walk in, travel out, the story still starts
  await wm(page, "travel('cave')"); await wait(page, 1500)
  r.caveArrival = await wm(page, 'cave()').then((c) => (c as { inside: boolean }).inside)
  await page.screenshot({ path: `${out}/travel-1280-at-cave.png` })
  await page.keyboard.down('KeyW'); await wait(page, 3200); await page.keyboard.up('KeyW')
  await wait(page, 1200)
  r.insideCave = (await wm<{ inside: boolean }>(page, 'cave()')).inside
  await wm(page, "travel('moonwell')"); await wait(page, 3200)
  r.outOfCave = !(await wm<{ inside: boolean }>(page, 'cave()')).inside
  r.finaleAfterCaveTravel = await wm<{ active: boolean }>(page, 'finale()').then((f) => f.active)
  await wm(page, 'skipFinale()'); await wait(page, 600)
  await page.click('#theEndClose').catch(() => {})

  r.errors = errors
  r.fps = await page.evaluate('window.__fps')
  await page.close()

  // pins survive a reload (same browser profile, new page); remove works; New game clears them
  const again = await open({ width: 1280, height: 800 }, false, false, ctx)
  r.pinsAfterReload = await wm(again.page, 'pins()')
  const p2 = (r.pinsAfterReload as { id: string; x: number; z: number }[])[0]
  if (p2) {
    await openMap(again.page, false)
    r.pinPopAfterReload = await tapMap(again.page, p2.x, p2.z, false)
    await again.page.click('#popRemove'); await wait(again.page, 200)
    r.pinsAfterRemove = (await wm<unknown[]>(again.page, 'pins()')).length
    // add one more, then New game
    const h = await pos(again.page)
    await tapMap(again.page, h.x + 5, h.z + 5, false)
    await again.page.click('#popPin'); await wait(again.page, 200)
    r.pinsBeforeNewGame = (await wm<unknown[]>(again.page, 'pins()')).length
    await again.page.keyboard.press('Escape')
    await again.page.keyboard.press('KeyH'); await wait(again.page, 200)
    await again.page.click('#newGame'); await again.page.click('#newGame'); await wait(again.page, 300)
    r.pinsAfterNewGame = (await wm<unknown[]>(again.page, 'pins()')).length
  }
  r.errorsReload = again.errors
  await again.ctx.close()
  report.desktop = r
}

// ---- phone --------------------------------------------------------------------------
{
  const { page, ctx, errors } = await open({ width: 390, height: 844 }, true)
  const r: Record<string, unknown> = {}
  const places = await wm<{ id: string; x: number; z: number }[]>(page, 'places')
  const at = (id: string) => places.find((p) => p.id === id)!
  await wm(page, "find('heartwood')"); await wm(page, "find('cove')")
  await wait(page, 500)
  await openMap(page, true)
  r.covePop = await tapMap(page, at('cove').x, at('cove').z, true)
  await page.screenshot({ path: `${out}/travel-390-1-pop.png` })
  await page.tap('#popGo'); await wait(page, 1000)
  await page.screenshot({ path: `${out}/travel-390-2-arrive.png` })
  await wait(page, 400)
  const p = await pos(page)
  r.coveDist = dist(p, at('cove'))
  // pin by tapping walked land next to you
  await openMap(page, true)
  const cv = at('cove'), kk = 38 / Math.max(1, dist(p, cv))
  r.landPop = await tapMap(page, p.x + (p.x - cv.x) * kk, p.z + (p.z - cv.z) * kk, true)
  if (!(r.landPop as Pop).pin) { console.log(JSON.stringify(r)); throw new Error('phone: no pin offered') }
  await page.screenshot({ path: `${out}/travel-390-3-pin-pop.png` })
  await page.tap('#popPin'); await wait(page, 300)
  r.pins = await wm(page, 'pins()')
  await page.screenshot({ path: `${out}/travel-390-4-map-pin.png` })
  await page.tap('#bigmap .close'); await wait(page, 300)
  await page.screenshot({ path: `${out}/travel-390-5-mini-pin.png` })
  // joystick still works after travel
  await wm(page, "travel('heartwood')"); await wait(page, 1400)
  const b = await pos(page)
  await wm(page, 'stick(0, -1)'); await wait(page, 800); await wm(page, 'stick(0, 0)')
  r.movedAfterTravel = dist(await pos(page), b)
  r.errors = errors
  r.fps = await page.evaluate('window.__fps')
  await ctx.close()
  report.phone = r
}

await browser.close()
console.log(JSON.stringify(report, null, 1))
