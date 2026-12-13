// The finale: the camera rises over the whole island, then visits each place in story order
// while its memory plays and its page shows as a caption, pulls back out, and comes down
// to the traveller again. The game loop hands the camera over while it runs.
import * as THREE from 'three'
import { places, heightAt, MOUTH } from './terrain'
import { PAGES } from './story'

type Pose = { pos: THREE.Vector3; target: THREE.Vector3 }
type Shot = {
  id: string // a place id, 'caveOutside', 'over', 'end' or 'home'
  hold: number // seconds after arriving
  fly: number // seconds to get there
  caption?: { title: string; text: string }
  pose(t: number, out: Pose): void // where the camera wants to be, t seconds after arriving
}

const FLY = 3.2, HOLD = 8.5

function overview(t: number, out: Pose) {
  const a = 0.35 + t * 0.025
  out.pos.set(Math.sin(a) * 560, 640, Math.cos(a) * 560)
  out.target.set(0, 0, -20)
}

function orbit(cx: number, cz: number, cy: number, r: number, h: number, a0: number) {
  return (t: number, out: Pose) => {
    const a = a0 + t * 0.04
    const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r
    out.pos.set(x, Math.max(cy + h, heightAt(x, z) + 4), z)
    out.target.set(cx, cy + 1.6, cz)
  }
}

/** Per place: the camera's distance, height and side, and where in the scene to aim (metres from the centre),
 *  chosen so the ghosts are in view and nothing tall stands between them and the camera. */
const VIEW: Record<string, { r: number; h: number; side: (p: { x: number; z: number }) => number; aim: [number, number] }> = {
  moonwell: { r: 17, h: 7, side: () => Math.atan2(0.5, 1), aim: [2, 2] },
  watchtower: { r: 24, h: 11, side: () => Math.atan2(-0.7, 1), aim: [-1, 8] },
  heartwood: { r: 16, h: 6, side: () => Math.atan2(0.6, 1), aim: [1, 4] },
  temple: { r: 15, h: 7, side: (p) => Math.atan2(-p.x, -p.z), aim: [0, 0] },
  altar: { r: 15, h: 6, side: () => Math.PI / 2 - 0.5, aim: [2.5, 0] },
  cove: { r: 19, h: 7, side: (p) => Math.atan2(p.x, p.z) + 0.5, aim: [-1, 5] }, // from the sea, so the lighthouse is behind
}

function buildShots(home: () => Pose): Shot[] {
  const page = (id: string) => PAGES.find((p) => p.id === id)!
  const shots: Shot[] = [{ id: 'over', fly: 4, hold: 3.5, caption: { title: 'Wildmere remembers', text: 'Seven places, one story.' }, pose: overview }]
  for (const pg of PAGES) {
    if (pg.id === 'cave') {
      // the cave room is under the island; show Maren walking in through the mouth instead
      const a0 = Math.atan2(MOUTH.outX, MOUTH.outZ)
      shots.push({ id: 'caveOutside', fly: FLY, hold: HOLD + 1, caption: { title: pg.title, text: pg.text }, pose: orbit(MOUTH.x + MOUTH.outX * 6, MOUTH.z + MOUTH.outZ * 6, heightAt(MOUTH.x, MOUTH.z) + 1, 22, 7, a0 - 0.35) })
      continue
    }
    const p = places.find((q) => q.id === pg.id)!
    const v = VIEW[p.id]
    const cx = p.x + v.aim[0], cz = p.z + v.aim[1]
    shots.push({ id: p.id, fly: FLY, hold: HOLD, caption: { title: page(p.id).title, text: page(p.id).text }, pose: orbit(cx, cz, Math.max(heightAt(cx, cz), p.y), v.r, v.h, v.side(p)) })
  }
  shots.push({ id: 'end', fly: 4, hold: 5, caption: { title: 'Keep the flame. Keep the well.', text: 'Wildmere is yours now.' }, pose: overview })
  shots.push({ id: 'home', fly: 3.5, hold: 0, pose: (_t, out) => { const h = home(); out.pos.copy(h.pos); out.target.copy(h.target) } })
  return shots
}

export function createFinale(camera: THREE.PerspectiveCamera, home: () => Pose, hooks: {
  onArrive(id: string): void // a shot reached its place: start its memory
  onCaption(c: { title: string; text: string } | null): void
  onEnd(skipped: boolean): void
}) {
  let shots: Shot[] = []
  let i = -1, t = 0
  let arrived = false
  const from: Pose = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  const goal: Pose = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  const look = new THREE.Vector3()

  function begin(n: number) {
    i = n; t = 0; arrived = false
    from.pos.copy(camera.position)
    from.target.copy(look)
    hooks.onCaption(null)
  }

  function start() {
    shots = buildShots(home)
    camera.getWorldDirection(look).multiplyScalar(10).add(camera.position)
    begin(0)
  }

  function end(skipped: boolean) {
    i = -1
    hooks.onCaption(null)
    hooks.onEnd(skipped)
  }

  function update(dt: number) {
    if (i < 0) return
    const s = shots[i]
    t += dt
    if (!arrived && t >= s.fly - 1.5) { arrived = true; hooks.onArrive(s.id) }
    if (t >= s.fly && s.caption) hooks.onCaption(s.caption)
    const k = THREE.MathUtils.smootherstep(t, 0, s.fly)
    s.pose(Math.max(0, t - s.fly), goal)
    // fly in an arc: high in the middle of the journey, unless it is a short hop
    const lift = Math.sin(Math.PI * k) * Math.min(120, from.pos.distanceTo(goal.pos) * 0.25)
    camera.position.lerpVectors(from.pos, goal.pos, k)
    camera.position.y += lift
    look.lerpVectors(from.target, goal.target, k)
    camera.lookAt(look)
    if (t >= s.fly + s.hold) {
      if (i + 1 < shots.length) begin(i + 1)
      else end(false)
    }
  }

  return {
    start,
    update,
    skip: () => { if (i >= 0) end(true) },
    get active() { return i >= 0 },
    /** Where the camera is looking: the sun's shadows follow this while the finale runs. */
    get focus() { return look },
    report: () => ({ active: i >= 0, shot: i, id: i >= 0 ? shots[i].id : null, shots: shots.map((s) => s.id) }),
  }
}
