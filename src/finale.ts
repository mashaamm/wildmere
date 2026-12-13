// The finale: the camera rises over the whole island, then visits each place in the order the
// story happened while its act plays (people, talk, ships, a storm) with the journal page as a
// caption, pulls back out, meets the people of the story beside the traveller, and comes down
// behind the traveller again. The game loop hands the camera over while it runs.
import * as THREE from 'three'
import { heightAt } from './terrain'
import { PAGES } from './story'
import type { Scene, Frame, CamKey } from './memories'

type Pose = { pos: THREE.Vector3; target: THREE.Vector3; fov?: number }
type Shot = {
  id: string // an act id ('act:altar'), 'over', 'end' or 'home'
  hold: number // seconds after arriving
  fly: number // seconds to get there
  caption?: { title: string; text: string }
  pose(t: number, out: Pose): void // where the camera wants to be, t seconds after arriving
}

const FLY = 3.6
/** An act starts this long before the camera arrives, so its people are already fading in. */
export const LEAD = 1
/** The order the story happened in: [act, journal page]. */
export const STORY: [string, string | null][] = [
  ['act:altar', 'altar'], ['act:heartwood', 'heartwood'], ['act:temple', 'temple'], ['act:watchtower', 'watchtower'],
  ['act:cove', 'cove'], ['act:moonwell', 'moonwell'], ['act:caveOutside', 'cave'],
]

function overview(t: number, out: Pose) {
  const a = 0.35 + t * 0.025
  out.pos.set(Math.sin(a) * 560, 640, Math.cos(a) * 560)
  out.target.set(0, 0, -20)
  out.fov = 55
}

/** The camera for an act at its time `t`, from its keys: each step eases from one key to the next. */
function camAt(keys: CamKey[], t: number, frame: Frame, out: Pose) {
  let i = 0
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)]
  const k = b.t > a.t ? THREE.MathUtils.smootherstep(t, a.t, b.t) : 0
  const L = THREE.MathUtils.lerp
  const ax = L(a.aim[0], b.aim[0], k), az = L(a.aim[1], b.aim[1], k)
  const aim = frame.toWorld(ax, az)
  const floor = Math.max(frame.floor(ax, az), 0) // never aim under the sea
  const ty = floor + L(a.ay ?? 1.4, b.ay ?? 1.4, k)
  const ang = L(a.a, b.a, k) + frame.yaw, r = L(a.r, b.r, k)
  const cx = aim.x + Math.sin(ang) * r, cz = aim.z + Math.cos(ang) * r
  out.pos.set(cx, Math.max(ty + L(a.h, b.h, k), heightAt(cx, cz) + 1.6, 1.5), cz)
  out.target.set(aim.x, ty, aim.z)
  out.fov = L(a.fov ?? 55, b.fov ?? 55, k)
}

function buildShots(home: () => Pose, scene: (id: string) => Scene | undefined, frameOf: (id: string) => Frame): Shot[] {
  const page = (id: string) => PAGES.find((p) => p.id === id)!
  const act = (id: string, pageId: string | null): Shot => {
    const s = scene(id)!
    const frame = frameOf(id)
    return {
      id, fly: FLY, hold: s.duration - LEAD - 0.4,
      caption: pageId ? { title: page(pageId).title, text: page(pageId).text } : undefined,
      pose: (t, out) => camAt(s.cams!, t + LEAD, frame, out),
    }
  }
  const shots: Shot[] = [{ id: 'over', fly: 4, hold: 3.5, caption: { title: 'Wildmere remembers', text: 'Seven places, one story.' }, pose: overview }]
  for (const [id, pageId] of STORY) shots.push(act(id, pageId))
  shots.push({ id: 'end', fly: 4.5, hold: 4.5, caption: { title: 'Keep the flame. Keep the well.', text: 'Wildmere is yours now.' }, pose: overview })
  shots.push({ ...act('act:farewell', null), fly: 4.5 })
  shots.push({ id: 'home', fly: 3, hold: 0, pose: (_t, out) => { const h = home(); out.pos.copy(h.pos); out.target.copy(h.target); out.fov = 55 } })
  return shots
}

export function createFinale(camera: THREE.PerspectiveCamera, home: () => Pose, data: {
  scene(id: string): Scene | undefined
  frameOf(id: string): Frame // asked when the finale starts, so the farewell can stand by the traveller
}, hooks: {
  onBegin(id: string): void // a shot starts its flight
  onArrive(id: string): void // a shot is about to reach its place: start its act
  onCaption(c: { title: string; text: string } | null): void
  onEnd(skipped: boolean): void
}) {
  let shots: Shot[] = []
  let i = -1, t = 0
  let arrived = false
  const from: Pose = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 55 }
  const goal: Pose = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 55 }
  const look = new THREE.Vector3()

  function begin(n: number) {
    i = n; t = 0; arrived = false
    from.pos.copy(camera.position)
    from.target.copy(look)
    from.fov = camera.fov
    hooks.onCaption(null)
    hooks.onBegin(shots[n].id)
  }

  function start() {
    shots = buildShots(home, data.scene, data.frameOf)
    camera.getWorldDirection(look).multiplyScalar(10).add(camera.position)
    begin(0)
  }

  function end(skipped: boolean) {
    i = -1
    camera.fov = 55
    camera.updateProjectionMatrix()
    hooks.onCaption(null)
    hooks.onEnd(skipped)
  }

  function update(dt: number) {
    if (i < 0) return
    const s = shots[i]
    t += dt
    if (!arrived && t >= s.fly - LEAD) { arrived = true; hooks.onArrive(s.id) }
    // the page shows in full at first, then only its title, so the talk has room
    // an act's page shows from the start of the flight there, when there is nothing else to watch, and stays
    // long enough to read slowly (about 3.5 words a second), then shrinks to its title so the talk has room
    if (s.caption) {
      const isAct = s.id.startsWith('act:')
      const readFor = Math.max(s.fly + 8, 1.5 + s.caption.text.split(/\s+/).length / 3.5)
      if (isAct && t >= 0.4) hooks.onCaption(t < readFor ? s.caption : { title: s.caption.title, text: '' })
      else if (!isAct && t >= s.fly) hooks.onCaption(s.caption)
    }
    const k = THREE.MathUtils.smootherstep(t, 0, s.fly)
    s.pose(Math.max(0, t - s.fly), goal)
    // fly in an arc: high in the middle of the journey, unless it is a short hop
    const lift = Math.sin(Math.PI * k) * Math.min(120, from.pos.distanceTo(goal.pos) * 0.25)
    camera.position.lerpVectors(from.pos, goal.pos, k)
    camera.position.y += lift
    look.lerpVectors(from.target, goal.target, k)
    camera.lookAt(look)
    const fov = Math.min(80, THREE.MathUtils.lerp(from.fov ?? 55, goal.fov ?? 55, k) * (camera.aspect < 0.9 ? 1.3 : 1))
    if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() }
    if (t >= s.fly + s.hold) {
      if (i + 1 < shots.length) begin(i + 1)
      else end(false)
    }
  }

  return {
    start,
    update,
    skip: () => { if (i >= 0) end(true) },
    /** For the test script: go straight to shot n of a running finale. */
    jump: (n: number) => { if (i >= 0 && n >= 0 && n < shots.length) begin(n) },
    get active() { return i >= 0 },
    /** Where the camera is looking: the sun's shadows follow this while the finale runs. */
    get focus() { return look },
    report: () => ({ active: i >= 0, shot: i, id: i >= 0 ? shots[i].id : null, t: +t.toFixed(1), shots: shots.map((s) => s.id) }),
  }
}
