// Opens the built page from disk in Google Chrome, plays through the claims in ISA.md,
// saves screenshots to shots/ and prints a JSON report.
// Usage: bun scripts/shot.ts [--headed]
import { chromium, type Page } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const url = 'file://' + resolve('dist/index.html')
const out = resolve('shots')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: !process.argv.includes('--headed'),
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'],
})
const report: Record<string, unknown> = {}
type S = { player: { x: number; y: number; z: number; ground: number }; camera: { y: number; ground: number }; time: number; night: number; found: string[]; explored: number; creatures: Record<string, number> }
const wm = (page: Page, js: string) => page.evaluate(`window.__wm.${js}`)
const state = (page: Page) => page.evaluate('window.__wm.state()') as Promise<S>
const wait = (page: Page, ms: number) => page.waitForTimeout(ms)
const fps = (page: Page) => page.evaluate('window.__fps') as Promise<number>

async function open(name: string, viewport: { width: number; height: number }, touch: boolean) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch })
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url + (touch ? '?touch' : ''))
  await page.waitForFunction(() => (window as unknown as { __fps?: number }).__fps !== undefined, null, { timeout: 60000 })
  await wm(page, 'reset()')
  await page.screenshot({ path: `${out}/${name}-0-intro.png` })
  await wm(page, 'start()')
  await wm(page, 'setTime(0.36)')
  await wait(page, 2500)
  return { page, errors }
}

// ---- desktop --------------------------------------------------------------------
{
  const { page, errors } = await open('desktop', { width: 1280, height: 800 }, false)
  const r: Record<string, unknown> = {}
  await page.screenshot({ path: `${out}/desktop-1-spawn.png` })
  await page.keyboard.press('KeyH'); await wait(page, 300)
  r.helpOpenAfterH = await page.isVisible('#help')
  await page.screenshot({ path: `${out}/desktop-1b-controls.png` })
  await page.keyboard.press('KeyH'); await wait(page, 200)
  r.helpClosedAfterH = !(await page.isVisible('#help'))
  const s0 = await state(page)
  // walk forward with keys, then run
  await page.keyboard.down('KeyW'); await wait(page, 2000); await page.keyboard.up('KeyW')
  const s1 = await state(page)
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await wait(page, 2000)
  await page.screenshot({ path: `${out}/desktop-2-running.png` })
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft')
  const s2 = await state(page)
  r.walk2s = +Math.hypot(s1.player.x - s0.player.x, s1.player.z - s0.player.z).toFixed(2)
  r.run2s = +Math.hypot(s2.player.x - s1.player.x, s2.player.z - s1.player.z).toFixed(2)
  r.feetOnGround = Math.abs(s2.player.y - s2.player.ground) < 0.05
  await page.keyboard.press('Space'); await wait(page, 250)
  const sj = await state(page)
  r.jumpHeight = +(sj.player.y - sj.player.ground).toFixed(2)
  await wait(page, 1200)
  // drag the camera round, and down towards the ground
  const box = { x: 640, y: 400 }
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 300, box.y - 260, { steps: 12 }); await page.mouse.up()
  await wait(page, 300)
  const sc = await state(page)
  r.cameraAboveGround = +(sc.camera.y - sc.camera.ground).toFixed(2)
  await page.screenshot({ path: `${out}/desktop-3-camera-turned.png` })
  // map
  await page.keyboard.press('KeyM'); await wait(page, 500)
  await page.screenshot({ path: `${out}/desktop-4-map.png` })
  await page.keyboard.press('KeyM')
  // noon and midnight, at the lake shore
  await wm(page, 'teleport(10, 125)')
  await wm(page, 'setTime(0.5)'); await wait(page, 1500)
  await page.screenshot({ path: `${out}/desktop-5-noon.png` })
  await wm(page, 'setTime(0.74)'); await wait(page, 1500)
  await page.screenshot({ path: `${out}/desktop-6-sunset.png` })
  await wm(page, 'setTime(0.0)'); await wait(page, 1500)
  await page.screenshot({ path: `${out}/desktop-7-midnight.png` })
  r.nightAtMidnight = (await state(page)).night
  // deer flee: stand next to a herd at day
  await wm(page, 'setTime(0.4)')
  const herds = (await page.evaluate('window.__wm.herds')) as { x: number; z: number }[]
  const animalsBefore = (await page.evaluate('window.__wm.animals()')) as { k: string; x: number; z: number }[]
  const deer = animalsBefore.find((a) => a.k === 'deer')!
  await wm(page, `teleport(${deer.x + 4}, ${deer.z + 4})`)
  await wait(page, 600)
  r.fleeingNearHerd = (await state(page)).creatures.fleeing
  await wait(page, 1500)
  const animalsAfter = (await page.evaluate('window.__wm.animals()')) as { k: string; x: number; z: number }[]
  const d0 = Math.hypot(deer.x - (deer.x + 4), deer.z - (deer.z + 4))
  const same = animalsAfter[animalsBefore.indexOf(deer)]
  r.deerDistanceBeforeAfter = [+d0.toFixed(1), +Math.hypot(same.x - (deer.x + 4), same.z - (deer.z + 4)).toFixed(1)]
  await page.screenshot({ path: `${out}/desktop-8-herd.png` })
  r.herdCount = herds.length
  // foxes and wandering: total movement over time
  const a1 = (await page.evaluate('window.__wm.animals()')) as { x: number; z: number }[]
  await wait(page, 3000)
  const a2 = (await page.evaluate('window.__wm.animals()')) as { x: number; z: number }[]
  r.animalsThatMoved = a1.filter((a, i) => Math.hypot(a.x - a2[i].x, a.z - a2[i].z) > 0.3).length
  r.census = (await state(page)).creatures
  // skeletons: none by day, awake at night at the tower
  const places = (await page.evaluate('window.__wm.places')) as { id: string; x: number; z: number }[]
  const tower = places.find((p) => p.id === 'watchtower')!
  await wm(page, `teleport(${tower.x - 24}, ${tower.z + 24})`)
  await wm(page, `face(${tower.x}, ${tower.z})`)
  await wm(page, 'setTime(0.5)'); await wait(page, 1500)
  r.skeletonsAtNoon = (await state(page)).creatures.skeletonsAwake
  await wm(page, 'setTime(0.95)'); await wait(page, 7000)
  await wm(page, `face(${tower.x}, ${tower.z})`); await wait(page, 300)
  r.skeletonsAtNight = (await state(page)).creatures.skeletonsAwake
  await page.screenshot({ path: `${out}/desktop-9-skeletons.png` })
  // the cave: sealed and off the map while the six are unfound
  type Cave = { inside: boolean; x: number; z: number; unlocked: boolean; found: boolean; onMap: boolean; sealed: boolean; insideVisible: boolean }
  const fallsAt = (await page.evaluate('window.__wm.fallsAt')) as { x: number; z: number; ux: number; uz: number }
  const inside = async () => ((await page.evaluate('window.__wm.cave()')) as Cave).inside
  /** Hold W until the traveller is inside (or outside) the cave, up to a limit; returns the ms it took. */
  const walkUntil = async (wantInside: boolean, limit: number) => {
    const t0 = Date.now()
    await page.keyboard.down('KeyW')
    while ((await inside()) !== wantInside && Date.now() - t0 < limit) await wait(page, 100)
    await page.keyboard.up('KeyW')
    return Date.now() - t0
  }
  const standAtFalls = async (back: number, side = 4.5) => {
    // stand back from the cave mouth (4.5 m to the side of the falls) and look at it
    const mx = fallsAt.x - fallsAt.ux - fallsAt.uz * 4.5, mz = fallsAt.z - fallsAt.uz + fallsAt.ux * 4.5
    await wm(page, `teleport(${mx - fallsAt.ux * back - fallsAt.uz * (side - 4.5)}, ${mz - fallsAt.uz * back + fallsAt.ux * (side - 4.5)})`)
    await wm(page, `face(${mx}, ${mz}, 0.05)`)
  }
  await wm(page, 'setTime(0.42)')
  await standAtFalls(7); await wait(page, 500)
  await walkUntil(true, 3000) // walking into the sealed mouth must not take you in
  r.caveWhileLocked = await page.evaluate('window.__wm.cave()') as Cave
  await standAtFalls(13, 13); await wait(page, 1200)
  await page.screenshot({ path: `${out}/desktop-12-falls-sealed.png` })
  r.journalEmpty = await (async () => { await wm(page, 'journal(true)'); await wait(page, 200); const j = await page.evaluate('window.__wm.journalPages()'); await wm(page, 'journal(false)'); return j })()
  // each place: teleport next to it, check it is found
  const order: string[] = []
  for (const [pi, p] of places.entries()) {
    // stand just inside the finding range, on the side facing the island centre, and look at it
    const a = Math.atan2(-p.z, -p.x)
    await wm(page, `teleport(${p.x + Math.cos(a) * 9}, ${p.z + Math.sin(a) * 9})`)
    await wm(page, `face(${p.x}, ${p.z})`)
    await wait(page, 1800)
    order.push(...(await state(page)).found.filter((f) => !order.includes(f)))
    await page.screenshot({ path: `${out}/desktop-place-${p.id}.png` })
    if (pi === 2) {
      r.journalBtnHighlighted = await page.evaluate(() => document.getElementById('journalBtn')!.classList.contains('fresh'))
      await page.keyboard.press('KeyJ'); await wait(page, 300)
      r.journalAfterThree = await page.evaluate('window.__wm.journalPages()')
      await page.screenshot({ path: `${out}/desktop-13-journal.png` })
      await page.keyboard.press('KeyJ'); await wait(page, 200)
      r.journalClosedAfterJ = !(await page.isVisible('#journal'))
    }
  }
  r.foundAfterVisits = order
  await wait(page, 4000)
  r.endingVisible = await page.isVisible('#ending')
  await page.screenshot({ path: `${out}/desktop-10-ending.png` })
  r.caveAfterSix = await page.evaluate('window.__wm.cave()') as Cave
  r.counterAfterSix = await page.textContent('#counter')
  await page.click('#endingClose')
  await page.keyboard.press('KeyM'); await wait(page, 500)
  await page.screenshot({ path: `${out}/desktop-14-map-cave-rumour.png` })
  await page.keyboard.press('KeyM')
  await standAtFalls(13, 13); await wait(page, 3500)
  r.caveOpenBeforeVisit = await page.evaluate('window.__wm.cave()') as Cave
  await page.screenshot({ path: `${out}/desktop-15-falls-open.png` })
  await wm(page, 'setTime(0.9)'); await wait(page, 1500)
  await page.screenshot({ path: `${out}/desktop-15b-falls-night.png` })
  await wm(page, 'setTime(0.42)')
  r.audioAtFalls = await page.evaluate('window.__wm.audio()')
  // walk in through the mouth: the view becomes the traveller's eyes
  await standAtFalls(7); await wait(page, 500)
  r.walkInMs = await walkUntil(true, 5000)
  await wait(page, 900)
  r.caveAfterVisit = await page.evaluate('window.__wm.cave()') as Cave
  r.inCave = await page.evaluate('window.__wm.caveLocal()')
  r.finaleWhileInside = ((await page.evaluate('window.__wm.finale()')) as { active: boolean }).active
  r.caveMemory = await page.evaluate('window.__wm.memory()')
  const cs = (await page.evaluate("window.__wm.caveSpots()")) as Record<string, { x: number; z: number }>
  await wm(page, `face(${cs.writing.x}, ${cs.writing.z}, 0)`); await wait(page, 600)
  await page.screenshot({ path: `${out}/desktop-16a-cave-inside.png` })
  // run at a wall: you stay in the room
  await wm(page, `face(${cs.crystals.x}, ${cs.crystals.z}, 0)`)
  await page.keyboard.down('ShiftLeft'); await walkUntil(false, 3000); await page.keyboard.up('ShiftLeft')
  r.stillInsideAfterWall = await inside()
  // turn to the opening, see it, walk out
  await wm(page, `face(${cs.centre.x}, ${cs.centre.z}, 0)`)
  await page.keyboard.down('KeyW'); await wait(page, 1500); await page.keyboard.up('KeyW')
  await wm(page, `face(${cs.exit.x}, ${cs.exit.z}, 0)`); await wait(page, 600)
  await page.screenshot({ path: `${out}/desktop-16b-cave-exit.png` })
  r.walkOutMs = await walkUntil(false, 8000)
  await wait(page, 1800)
  const so = await state(page)
  r.afterExit = { inside: await inside(), feetOnGround: Math.abs(so.player.y - so.player.ground) < 0.05, camAbovePlayer: +(so.camera.y - so.player.y).toFixed(2) }
  // walking out the first time starts the finale; the full run is checked in scripts/finale.ts
  type Fin = { active: boolean; id: string | null; caption: string; theEnd: boolean; complete: boolean; cinematic: boolean }
  const fin = () => page.evaluate('window.__wm.finale()') as Promise<Fin>
  r.finaleStarted = await fin()
  const pf = (await state(page)).player
  await wait(page, 9000)
  r.finaleAfter9s = { ...(await fin()), memory: await page.evaluate('window.__wm.memory()') }
  await page.keyboard.down('KeyW'); await wait(page, 1000); await page.keyboard.up('KeyW')
  const pf2 = (await state(page)).player
  r.movedDuringFinale = +Math.hypot(pf2.x - pf.x, pf2.z - pf.z).toFixed(2)
  await page.screenshot({ path: `${out}/desktop-16-finale.png` })
  await page.click('#skip'); await wait(page, 500)
  r.afterSkip = await fin()
  r.counterAfterCave = await page.textContent('#counter')
  await page.screenshot({ path: `${out}/desktop-16c-the-end.png` })
  await page.click('#theEndClose')
  await wm(page, 'journal(true)'); await wait(page, 200)
  r.journalAll = ((await page.evaluate('window.__wm.journalPages()')) as { written: boolean }[]).filter((p) => p.written).length
  await wm(page, 'journal(false)')
  await page.reload()
  await page.waitForFunction(() => (window as unknown as { __fps?: number }).__fps !== undefined, null, { timeout: 60000 })
  r.foundAfterReload = (await state(page)).found.length
  r.counterText = await page.textContent('#counter')
  await wm(page, 'start()')
  r.completeAfterReload = (await fin()).complete
  await page.keyboard.press('KeyJ'); await wait(page, 300)
  r.replayButton = await page.isVisible('#replay')
  await page.click('#replay'); await wait(page, 600)
  r.replayStarts = (await fin()).active
  await page.keyboard.press('Escape'); await wait(page, 400)
  r.escapeSkips = !(await fin()).active
  await page.click('#theEndClose')
  await page.keyboard.press('KeyH'); await wait(page, 200)
  await page.click('#newGame'); await wait(page, 200)
  r.newGameAsksFirst = (await state(page)).found.length === 7 && (await page.textContent('#newGame'))!.includes('again')
  await page.screenshot({ path: `${out}/desktop-10b-newgame-confirm.png` })
  await page.click('#newGame'); await wait(page, 600)
  const ng = await state(page)
  r.newGameReset = { found: ng.found.length, explored: ng.explored, counter: await page.textContent('#counter'), atSpawn: Math.hypot(ng.player.x + 20, ng.player.z - 200) < 1 }
  r.caveAfterNewGame = await page.evaluate('window.__wm.cave()')
  r.completeAfterNewGame = (await fin()).complete
  // credits
  await page.click('#credits')
  r.credits = await page.textContent('#creditsPanel .card ul')
  await page.click('#creditsClose')
  // fps in the forest by day
  await wm(page, 'teleport(-230, 90)'); await wm(page, 'setTime(0.45)')
  await wait(page, 4000)
  r.fpsForest = await fps(page)
  const audio: Record<string, unknown> = {}
  const at = (id: string) => places.find((p) => p.id === id)!
  const spots: [string, string, number][] = [
    ['forestDay', 'teleport(-230, 90)', 0.45],
    ['beachDay', `teleport(${at('cove').x}, ${at('cove').z})`, 0.45],
    ['peakDay', `teleport(${at('altar').x}, ${at('altar').z})`, 0.45],
    ['forestNight', 'teleport(-230, 90)', 0.0],
  ]
  for (const [name, tp, t] of spots) {
    await wm(page, tp); await wm(page, `setTime(${t})`); await wait(page, 2500)
    audio[name] = await page.evaluate('window.__wm.audio()')
  }
  r.audio = audio
  await page.keyboard.press('KeyN'); await wait(page, 200)
  r.soundButtonAfterN = await page.textContent('#soundBtn')
  await page.keyboard.press('KeyN')
  await page.screenshot({ path: `${out}/desktop-11-forest.png` })
  r.info = await state(page)
  r.errors = errors
  report.desktop = r
  await page.context().close()
}

// ---- phone ----------------------------------------------------------------------
{
  const { page, errors } = await open('phone', { width: 390, height: 844 }, true)
  const r: Record<string, unknown> = {}
  await page.screenshot({ path: `${out}/phone-1-spawn.png` })
  await page.click('#helpBtn'); await wait(page, 300)
  r.helpOpen = await page.isVisible('#help')
  await page.screenshot({ path: `${out}/phone-1b-controls.png` })
  await page.click('#helpClose'); await wait(page, 200)
  const s0 = await state(page)
  const joy = await page.locator('#joy').boundingBox()
  const cx = joy!.x + joy!.width / 2, cy = joy!.y + joy!.height / 2
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx, cy - 30, { steps: 4 })
  await wait(page, 2000)
  await page.screenshot({ path: `${out}/phone-2-walking.png` })
  await page.mouse.up()
  const s1 = await state(page)
  r.joystickMoved = +Math.hypot(s1.player.x - s0.player.x, s1.player.z - s0.player.z).toFixed(2)
  await page.click('#mapBtn'); await wait(page, 500)
  await page.screenshot({ path: `${out}/phone-3-map.png` })
  await page.click('#bigmap .close'); await wait(page, 200)
  await wm(page, "find('moonwell')"); await wm(page, "find('watchtower')"); await wait(page, 300)
  await page.click('#journalBtn'); await wait(page, 300)
  r.journalOpen = await page.isVisible('#journal')
  await page.screenshot({ path: `${out}/phone-4-journal.png` })
  await page.click('#journalClose')
  r.fps = await fps(page)
  r.errors = errors
  report.phone = r
}

await browser.close()
console.log(JSON.stringify(report, null, 1))
