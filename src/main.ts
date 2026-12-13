// Wildmere: wires the island, the traveller, the creatures, the map and the HUD together.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import rogueUrl from '../assets/models/Rogue_Hooded.glb?url'
import foxUrl from '../assets/models/Fox.glb?url'
import skelUrl from '../assets/models/Skeleton_Minion.glb?url'
import mageUrl from '../assets/models/cast/Mage.glb?url'
import knightUrl from '../assets/models/cast/Knight.glb?url'
import barbarianUrl from '../assets/models/cast/Barbarian.glb?url'
import { buildTerrain, buildSea, buildPlants, windUniforms } from './world'
import { createSky } from './sky'
import { createPlayer } from './player'
import { createCreatures } from './creatures'
import { createPlaces } from './places'
import { createMap } from './map'
import { setupInput, setupJoystick, pollInput, input, setVirtualStick } from './input'
import { places, heightAt, SPAWN, CAVE, FALLS, MOUTH } from './terrain'
import { createAudio } from './audio'
import { createFalls } from './falls'
import { createCaveRoom } from './cave'
import { createMemories, placeFrame, mouthFrame, turnedFrame, type Frame } from './memories'
import { createFinale } from './finale'
import { createCast, ROLES } from './cast'
import { createSpeech } from './speech'
import { createMusic, type Mood } from './music'
import { createRain } from './rain'
import { TOWER_SEA } from './acts'
import { PAGES } from './story'

const DAY_SECONDS = 480 // one full day and night
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const isTouch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch')
if (isTouch) document.body.classList.add('touch')

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2))
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
$('app').appendChild(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.2, 3000)
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

const sky = createSky(scene)
scene.add(buildTerrain())
const sea = buildSea()
scene.add(sea.mesh)
const plants = buildPlants()
scene.add(plants.group)
const placesSys = createPlaces(scene)
const falls = createFalls(scene)
const caveRoom = createCaveRoom(scene)
const map = createMap()

const loader = new GLTFLoader()
const [rogue, fox, skel, mage, knight, barbarian] = await Promise.all([rogueUrl, foxUrl, skelUrl, mageUrl, knightUrl, barbarianUrl].map((u) => loader.loadAsync(u)))
// the cast measures the models before the player and the creatures rescale them
const cast = createCast({ rogue, mage, knight, barbarian, skeleton: skel })
const audio = createAudio()
const speech = createSpeech($('speech'))
const music = createMusic(audio.bus)
const rain = createRain(scene)
let flash = 0 // lightning
const memories = createMemories(scene, cast, {
  onLine(who, role, text, seconds) {
    speech.say(who, role ? ROLES[role].name : '', text, seconds)
    if (role) audio.murmur(ROLES[role].voice, Math.max(2, Math.round((text.match(/[aeiouy]+/gi)?.length ?? 4) * 0.8)))
  },
  onCue(kind) {
    if (kind === 'dip') { fadeEl.classList.add('on'); setTimeout(() => fadeEl.classList.remove('on'), 1300) }
    if (kind === 'thunder') { flash = 1; setTimeout(() => audio.thunder(), 350) }
    if (kind === 'crash') { audio.crash(); flash = 0.6 }
    if (kind.startsWith('music:')) music.set(kind.slice(6) as Mood)
  },
})
const player = createPlayer(rogue, camera)
scene.add(player.root)
const creatures = createCreatures(scene, fox, skel)
const soundBtn = document.getElementById('soundBtn')!
function showSound() {
  soundBtn.textContent = audio.muted ? 'Sound off' : 'Sound on'
  soundBtn.setAttribute('aria-pressed', String(!audio.muted))
}
showSound()
soundBtn.addEventListener('click', () => { audio.start(); audio.setMuted(!audio.muted); showSound() })
// browsers only allow sound after a click or key press
addEventListener('pointerdown', () => { if (started) audio.start() })
addEventListener('keydown', () => { if (started) audio.start() })

// ---- HUD --------------------------------------------------------------------

let time = 0.3
let timeBoost = 0
const counter = $('counter'), clockEl = $('clock')
const mini = $<HTMLCanvasElement>('mini'), big = $<HTMLCanvasElement>('bigCanvas')
const bigmap = $('bigmap')
const toast = $('toast')
let toastTimer = 0

function showToast(title: string, text: string, seconds = 4.5) {
  toast.querySelector('h2')!.textContent = title
  toast.querySelector('p')!.textContent = text
  toast.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), seconds * 1000)
}

function updateCounter() {
  // the count goes to 7 only once the seventh place has opened
  const total = places.length + (placesSys.unlocked() ? 1 : 0)
  const n = placesSys.sixFound() + (placesSys.found.has(CAVE.id) ? 1 : 0)
  counter.innerHTML = `Places found <b>${n}</b> / ${total}`
}
updateCounter()

// ---- the cave: walk in through the mouth, see through the traveller's eyes, walk out again

let finalePending = false
let moving = false // a fade is running
const fadeEl = $('fade')
function fadeThen(fn: () => void) {
  moving = true
  fadeEl.classList.add('on')
  setTimeout(() => {
    fn()
    fadeEl.classList.remove('on')
    setTimeout(() => { moving = false }, 450)
  }, 420)
}
function enterCave() {
  fadeThen(() => {
    const e = caveRoom.entry()
    player.enterRoom(caveRoom, e.x, e.z, e.yaw)
    if (!placesSys.found.has(CAVE.id)) placesSys.markFound(CAVE.id)
    playMemory('cave')
  })
}
function leaveCave() {
  fadeThen(() => {
    // out in front of the mouth, facing away from the cliff, far enough that the camera behind stays clear of the rock
    player.teleport(MOUTH.x + MOUTH.outX * 9.5, MOUTH.z + MOUTH.outZ * 9.5, Math.atan2(MOUTH.outX, MOUTH.outZ) + Math.PI)
    player.cam.dist = 5.5
    memories.stop()
    if (finalePending) { finalePending = false; setTimeout(startFinale, 900) }
  })
}
function caveDoors() {
  if (moving || !started) return
  if (player.inRoom) { if (caveRoom.atExit(player.pos.x, player.pos.z)) leaveCave() }
  else if (placesSys.unlocked() && Math.hypot(player.pos.x - MOUTH.x, player.pos.z - MOUTH.z) < 2.6) enterCave()
}

// ---- memories: ghosts act out each page where it happened ---------------------

let farewellFrame: Frame = mouthFrame // set when the finale starts: around the traveller
function frameFor(id: string): Frame {
  if (id === 'cave') return { toWorld: caveRoom.toWorld, yaw: caveRoom.yaw, floor: () => caveRoom.floor }
  if (id === 'caveOutside' || id === 'act:caveOutside') return mouthFrame
  if (id === 'act:farewell') return farewellFrame
  const tower = places.find((q) => q.id === 'watchtower')!
  if (id === 'act:watchtower') return turnedFrame(tower, TOWER_SEA)
  const p = places.find((q) => q.id === id.replace('act:', ''))!
  return placeFrame(p, p.id === 'temple' ? p.y + 0.2 : -Infinity) // the temple ghosts kneel on its platform
}
let memoryAt: string | null = null
function playMemory(id: string) { memoryAt = id; memories.play(id, frameFor(id)) }
// a memory plays again when you come back to a place after leaving it
const armed = new Map(places.map((p) => [p.id, true]))
function memoryTriggers() {
  if (finale.active || player.inRoom) return
  for (const p of places) {
    if (!placesSys.found.has(p.id)) continue
    const d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z)
    if (d > p.range * 2.2) armed.set(p.id, true)
    else if (d < p.range && armed.get(p.id) && !memories.active) { armed.set(p.id, false); playMemory(p.id) }
  }
  // walk far away and the memory fades with you
  const p = places.find((q) => q.id === memoryAt)
  if (memories.active && p && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) > 150) memories.stop()
}

// ---- the finale: the whole story, place by place -------------------------------

const COMPLETE = 'wildmere.complete.v1'
const captionEl = $('caption')
let captionTitle = ''
const home = () => {
  // the usual camera behind the traveller
  const c = player.cam, head = player.pos.y + 1.5
  return {
    pos: new THREE.Vector3(player.pos.x + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, head + Math.sin(c.pitch) * c.dist, player.pos.z + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist),
    target: new THREE.Vector3(player.pos.x, head, player.pos.z),
  }
}
let captionKey = ''
let timeTarget: number | null = null // the finale moves the time of day towards each act's
const finale = createFinale(camera, home, { scene: memories.scene, frameOf: frameFor }, {
  onBegin(id) {
    if (id === 'over') music.set('warm')
    if (id === 'end') music.set('farewell')
    const t = memories.scene(id)?.time
    timeTarget = t ?? (id === 'home' ? null : 0.68)
  },
  onArrive(id) {
    if (!id.startsWith('act:')) { memories.stop(); return }
    playMemory(id)
  },
  onCaption(c) {
    const key = c ? c.title + '|' + c.text : ''
    if (key === captionKey) return
    captionKey = key
    captionTitle = c ? c.title : ''
    if (!c) { captionEl.classList.remove('show'); return }
    captionEl.querySelector('h2')!.textContent = c.title
    captionEl.querySelector('p')!.textContent = c.text
    captionEl.classList.toggle('brief', !c.text)
    captionEl.classList.add('show')
  },
  onEnd() {
    memories.stop()
    speech.clear()
    music.set(null)
    timeTarget = null
    document.body.classList.remove('cinematic')
    localStorage.setItem(COMPLETE, '1')
    $('theEnd').hidden = false
  },
})
let finaleTime = 0 // the time of day to go back to afterwards
function startFinale() {
  setJournal(false); setMap(false); setHelp(false)
  $('ending').hidden = true
  finaleTime = time
  // the people of the story will gather a few metres in front of the traveller
  // (if the story is replayed from inside the cave, they gather outside its mouth)
  if (player.inRoom) farewellFrame = turnedFrame({ x: MOUTH.x + MOUTH.outX * 9.5, z: MOUTH.z + MOUTH.outZ * 9.5 }, Math.atan2(MOUTH.outX, MOUTH.outZ))
  else {
    farewellFrame = turnedFrame(player.pos, player.cam.yaw + Math.PI)
    player.teleport(player.pos.x, player.pos.z, player.cam.yaw) // and the traveller turns to face them
  }
  document.body.classList.add('cinematic')
  finale.start()
}
$('skip').addEventListener('click', () => finale.skip())
$('theEndClose').addEventListener('click', () => { $('theEnd').hidden = true; time = finaleTime })
$('replay').addEventListener('click', startFinale)

// ---- journal: one story page per found place, in story order ------------------

const journal = $('journal'), journalBtn = $('journalBtn')
const unread = new Set<string>()
function renderJournal() {
  const open = placesSys.unlocked()
  const pages = PAGES.filter((p) => p.id !== CAVE.id || open)
  const have = pages.filter((p) => placesSys.found.has(p.id)).length
  $('replay').hidden = localStorage.getItem(COMPLETE) !== '1'
  $('journalNote').textContent = have ? `${have} of ${pages.length} pages written` : 'The pages are blank. Find a hidden place to fill one.'
  $('pages').innerHTML = ''
  pages.forEach((p, i) => {
    const a = document.createElement('article')
    const h = document.createElement('h4'), t = document.createElement('p')
    const n = document.createElement('small')
    n.textContent = `Page ${i + 1}`
    h.append(n)
    if (placesSys.found.has(p.id)) {
      h.append(p.title)
      t.textContent = p.text
      if (unread.has(p.id)) a.classList.add('new')
    } else {
      h.append('Not yet written')
      t.textContent = 'Find another hidden place to fill this page.'
      a.classList.add('blank')
    }
    a.append(h, t)
    $('pages').append(a)
  })
}
function setJournal(openIt: boolean) {
  journal.hidden = !openIt
  journalBtn.setAttribute('aria-expanded', String(openIt))
  if (openIt) {
    renderJournal()
    unread.clear()
    journalBtn.classList.remove('fresh')
    toast.classList.remove('show')
  }
}
journalBtn.addEventListener('click', () => setJournal(journal.hidden === true))
$('journalClose').addEventListener('click', () => setJournal(false))
journal.addEventListener('click', (e) => { if (e.target === journal) setJournal(false) })

placesSys.onFound = (p) => {
  updateCounter()
  if (p.id !== CAVE.id) player.cheer() // the cheer pauses you, and in the cave you cannot see it
  audio.chime()
  unread.add(p.id)
  journalBtn.classList.add('fresh')
  if (p.id === CAVE.id) {
    // first look around inside; the whole story plays when you walk back out
    finalePending = true
    showToast(p.name, 'Maren\'s lantern is still lit. Look around, and read what she wrote on the back wall.', 6)
    return
  }
  const n = placesSys.sixFound()
  showToast(p.name, `${p.blurb} A new page is in your journal. (${n} of ${places.length})`)
  armed.set(p.id, false)
  playMemory(p.id)
  if (n === places.length) setTimeout(() => { audio.rumble(); $('ending').hidden = false }, 3500)
}

function clockLabel(t: number) {
  if (t < 0.22 || t > 0.82) return 'Night'
  if (t < 0.3) return 'Dawn'
  if (t < 0.45) return 'Morning'
  if (t < 0.58) return 'Midday'
  if (t < 0.72) return 'Afternoon'
  return 'Dusk'
}

function setMap(open: boolean) {
  bigmap.classList.toggle('open', open)
  if (open) {
    map.drawFull(big, player.pos.x, player.pos.z, player.facing, placesSys.found)
    $('mapNote').textContent = `${Math.round(map.exploredShare() * 100)}% explored`
  }
}
$('mapBtn').addEventListener('click', () => setMap(true))
mini.addEventListener('click', () => setMap(true))
bigmap.addEventListener('click', (e) => { if (e.target === bigmap || (e.target as HTMLElement).classList.contains('close')) setMap(false) })
$('credits').addEventListener('click', () => $('creditsPanel').classList.add('open'))
$('creditsClose').addEventListener('click', () => $('creditsPanel').classList.remove('open'))
const help = $('help'), helpBtn = $('helpBtn')
function setHelp(open: boolean) {
  help.hidden = !open
  if (open) toast.classList.remove('show')
  helpBtn.setAttribute('aria-expanded', String(open))
}
helpBtn.addEventListener('click', () => setHelp(help.hidden === true))
$('helpClose').addEventListener('click', () => setHelp(false))

// New game: asks for a second tap first, so a stray click cannot wipe progress
const newGameBtn = $('newGame')
let confirmTimer = 0
function newGame() {
  placesSys.reset()
  map.resetFog()
  updateCounter()
  player.teleport(SPAWN.x, SPAWN.z)
  time = 0.3
  if (finale.active) finale.skip()
  memories.stop()
  $('ending').hidden = true
  $('theEnd').hidden = true
  localStorage.removeItem(COMPLETE)
  for (const p of places) armed.set(p.id, true)
  unread.clear()
  finalePending = false
  journalBtn.classList.remove('fresh')
  setHelp(false)
  showToast('A new journey', 'The map is blank again. Six places are waiting.', 4)
}
newGameBtn.addEventListener('click', () => {
  if (newGameBtn.classList.contains('confirm')) {
    clearTimeout(confirmTimer)
    newGameBtn.classList.remove('confirm')
    newGameBtn.textContent = 'New game'
    newGame()
    return
  }
  newGameBtn.classList.add('confirm')
  newGameBtn.textContent = 'Tap again to wipe your progress'
  confirmTimer = window.setTimeout(() => {
    newGameBtn.classList.remove('confirm')
    newGameBtn.textContent = 'New game'
  }, 4000)
})
$('endingClose').addEventListener('click', () => { $('ending').hidden = true })

setupInput(renderer.domElement, (code) => {
  if (code === 'KeyM') setMap(!bigmap.classList.contains('open'))
  if (code === 'Escape') { setMap(false); setJournal(false); if (finale.active) finale.skip() }
  if (code === 'KeyJ') setJournal(journal.hidden === true)
  if (code === 'KeyT') timeBoost = 0.25 // jump ahead a quarter day, quickly
  if (code === 'KeyH') setHelp(help.hidden === true)
  if (code === 'KeyN') { audio.setMuted(!audio.muted); showSound() }
})
setupJoystick($('joy'), $('knob'))
$('jumpBtn').addEventListener('pointerdown', (e) => { input.jump = true; e.stopPropagation() })

let started = false
$('loading').hidden = true
$('start').hidden = false
$('start').addEventListener('click', () => {
  $('intro').hidden = true
  started = true
  audio.start()
  showToast('Wildmere', 'Follow the dashed circles on the map. Something waits inside each one.', 5)
})

// ---- loop -------------------------------------------------------------------

const clock = new THREE.Clock()
let elapsed = 0, frames = 0, fpsT = 0
let miniT = 0
const w = window as unknown as Record<string, unknown>

function frame() {
  const dt = Math.min(clock.getDelta(), 1 / 20)
  elapsed += dt
  if (timeBoost > 0) { const s = Math.min(timeBoost, dt * 0.25); time += s; timeBoost -= s }
  if (!finale.active) time += dt / DAY_SECONDS
  else if (timeTarget !== null) time += (timeTarget - time) * Math.min(1, dt * 1.3)

  pollInput()
  if (!started || finale.active) { input.moveX = 0; input.moveZ = 0; input.jump = false; input.lookDX = 0; input.lookDY = 0 }
  player.update(dt)
  finale.update(dt) // while it runs, it moves the camera after the player has
  const storm = finale.active ? memories.storm() : 0
  flash = Math.max(0, flash - dt * 2.2)
  sky.setStorm(storm, flash > 0.5 ? flash : flash * 0.3) // a sharp flash, then a softer glow
  audio.setStorm(storm)
  rain.update(dt, storm, camera)
  const light = sky.update(time, finale.active ? finale.focus : player.pos, elapsed)
  // high over the island the haze has to thin out, or the overview is all fog
  const fog = scene.fog as THREE.Fog
  const lift = finale.active ? Math.max(0, camera.position.y - 60) : 0
  fog.near = (90 + lift * 0.6) * (1 - storm * 0.6)
  fog.far = (620 + lift * 1.5) * (1 - storm * 0.55) // enough to see the island, while the far edge of the sea fades out
  const night = light.night
  if (player.inRoom) {
    // under rock: no sun or sky light, only the lantern, the crystals and the opening
    sky.sun.intensity = 0
    sky.hemi.intensity = 0.35
    sky.hemi.color.setHex(0x9a8870)
    sky.hemi.groundColor.setHex(0x2a2018)
    caveRoom.update(dt, elapsed, light.horizon, night)
  }
  caveDoors()

  sea.uniforms.uTime.value = elapsed
  sea.uniforms.uSunDir.value.copy(light.sunDir)
  sea.uniforms.uSunColor.value.copy(light.sunColor)
  sea.uniforms.uSky.value.copy(light.horizon)
  sea.uniforms.uLight.value = light.light
  windUniforms.uTime.value = elapsed

  creatures.update(dt, elapsed, player.pos, night, (from) => {
    if (!finale.active && player.hit(from)) audio.thud(), showToast('Ouch!', 'The dead do not like visitors. Come back by day.', 2.5)
  })
  let skNear = 0
  for (const s of creatures.skels) if (s.obj.visible) skNear = Math.max(skNear, 1 - Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z) / 25)
  const fallsNear = Math.max(0, 1 - Math.hypot(FALLS.footX - player.pos.x, FALLS.footZ - player.pos.z) / 90)
  audio.update(dt, { x: player.pos.x, z: player.pos.z, y: player.pos.y, speed: player.speed, grounded: player.grounded, night, skeletonNear: skNear, falls: fallsNear, indoors: player.inRoom })
  falls.update(dt, elapsed, placesSys.unlocked(), night)
  placesSys.update(player.pos.x, player.pos.z, night, elapsed)
  memoryTriggers()
  memories.update(dt, elapsed)
  speech.update(dt, camera)
  music.update()
  map.reveal(player.pos.x, player.pos.z)
  map.save(elapsed)

  miniT -= dt
  if (miniT < 0) {
    miniT = 0.1
    map.drawMini(mini, player.pos.x, player.pos.z, player.facing, placesSys.found)
    clockEl.textContent = clockLabel(((time % 1) + 1) % 1)
    if (bigmap.classList.contains('open')) map.drawFull(big, player.pos.x, player.pos.z, player.facing, placesSys.found)
  }

  renderer.render(scene, camera)

  frames++; fpsT += dt
  if (fpsT > 1) { w.__fps = Math.round(frames / fpsT); frames = 0; fpsT = 0 }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// ---- hooks for the test script ----------------------------------------------

w.__wm = {
  start: () => $('start').click(),
  state: () => ({
    player: { x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2), ground: +heightAt(player.pos.x, player.pos.z).toFixed(2) },
    camera: { x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2), z: +camera.position.z.toFixed(2), ground: +heightAt(camera.position.x, camera.position.z).toFixed(2) },
    time: +(((time % 1) + 1) % 1).toFixed(3),
    night: +sky.state.night.toFixed(2),
    found: [...placesSys.found],
    explored: +map.exploredShare().toFixed(4),
    creatures: creatures.census(),
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  }),
  teleport: (x: number, z: number) => player.teleport(x, z),
  // turn the camera so it looks past the player towards (x, z)
  face: (x: number, z: number, pitch = 0.22) => { player.cam.yaw = Math.atan2(-(x - player.pos.x), -(z - player.pos.z)); player.cam.pitch = pitch },
  setTime: (t: number) => { time = t },
  stick: (x: number, y: number) => setVirtualStick(x, y),
  look: (dx: number, dy: number) => { input.lookDX += dx; input.lookDY += dy },
  jump: () => { input.jump = true },
  map: (open: boolean) => setMap(open),
  help: (open: boolean) => setHelp(open),
  audio: () => audio.report(),
  reset: () => { placesSys.reset(); map.resetFog(); updateCounter() },
  journal: (openIt: boolean) => setJournal(openIt),
  find: (id: string) => placesSys.markFound(id),
  journalPages: () => [...document.querySelectorAll('#pages article')].map((a) => ({ title: a.querySelector('h4')!.textContent, written: !a.classList.contains('blank') })),
  memory: () => memories.report(),
  speech: () => speech.report(),
  speechDebug: () => speech.debug(camera),
  music: () => music.report(),
  finaleJump: (n: number) => finale.jump(n),
  finale: () => ({ ...finale.report(), caption: captionTitle, theEnd: !$('theEnd').hidden, complete: localStorage.getItem(COMPLETE) === '1', cinematic: document.body.classList.contains('cinematic') }),
  playFinale: () => startFinale(),
  skipFinale: () => finale.skip(),
  cave: () => ({ inside: player.inRoom, id: CAVE.id, x: +CAVE.x.toFixed(1), z: +CAVE.z.toFixed(1), unlocked: placesSys.unlocked(), found: placesSys.found.has(CAVE.id), onMap: map.rumoursShown(placesSys.found).includes(CAVE.id), ...falls.report() }),
  caveSpots: () => caveRoom.spots(),
  caveLocal: () => { const l = caveRoom.toLocal(player.pos.x, player.pos.z); return { x: +l.x.toFixed(2), z: +l.z.toFixed(2), eye: +(camera.position.y - player.pos.y).toFixed(2), floor: caveRoom.floor } },
  mouth: MOUTH,
  fallsAt: { x: +FALLS.footX.toFixed(1), z: +FALLS.footZ.toFixed(1), ux: FALLS.ux, uz: FALLS.uz },
  places: places.map((p) => ({ id: p.id, x: p.x, z: p.z })),
  herds: creatures.herds.map((h) => ({ x: h.x, z: h.y })),
  animals: () => creatures.animals.slice(0, 60).map((a) => ({ k: a.kind, x: +a.pos.x.toFixed(1), z: +a.pos.z.toFixed(1), s: a.state })),
}
