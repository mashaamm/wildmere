// Memories: short scenes that play at each place, acted by the people in the journal.
// Each scene is a list of actors, each walking between timed marks and playing a clip at each
// one, plus timed effects (a rune lights, a flame flares), and for the finale's acts: spoken
// lines, ships, a storm and music cues. Glimpses in normal play are ghosts; the finale's acts
// start as ghosts, turn solid while the memory plays, and turn back before they fade.
import * as THREE from 'three'
import { places, heightAt, MOUTH, type Place } from './terrain'
import { ROLES, type Role, type Person, createCast } from './cast'
import { createFleet, type Voyage } from './ships'
import type { Mood } from './music'
import { ACTS } from './acts'

export type Mark = { t: number; x: number; z: number; anim?: string; face?: number }
/** `enter`: the person is not there before this time, and arrives as a ghost. */
export type Actor = { who: Role; marks: Mark[]; lantern?: boolean; enter?: number }
export type Effect = { t: number; kind: 'rune' | 'flare' | 'hum' | 'book' | 'lantern' | 'dip' | 'thunder' | 'crash'; x?: number; y?: number; z?: number }
/** A spoken line: `who` is the actor's index, or -1 for the narrator. */
export type Line = { t: number; who: number; text: string; d?: number }
/** Where the camera is during an act: angle round the aim point (0 looks from +z), distance, height, all in the scene's frame. */
export type CamKey = { t: number; a: number; r: number; h: number; aim: [number, number]; ay?: number; fov?: number }
export type Scene = {
  id: string
  duration: number
  actors: Actor[]
  effects?: Effect[]
  lines?: Line[]
  solid?: boolean
  ships?: Voyage[]
  storm?: [number, number][] // [t, level 0..1]
  music?: [number, Mood][]
  time?: number // time of day for the act
  cams?: CamKey[]
}

/** Where a scene happens: local (x, z) to world, and the floor height there. */
export type Frame = { toWorld(x: number, z: number): { x: number; z: number }; yaw: number; floor(x: number, z: number): number }

const W = 'Walking_A', IDLE = 'Idle'

const at = (id: string) => places.find((p) => p.id === id) as Place
const cove = at('cove')
const lighthouse = { x: Math.sign(-cove.x) * 12, z: Math.sign(-cove.z) * 12 }

// The glimpses you catch in normal play. Local coordinates are metres from the place's centre,
// world axes, except the cave scenes, which use the cave room's own frame (and the mouth's, outside).
const GLIMPSES: Scene[] = [
  {
    id: 'moonwell', duration: 15,
    actors: [{ who: 'maren', lantern: true, marks: [
      { t: 0, x: 14, z: 7, anim: W }, { t: 4, x: 1.2, z: 2.8, anim: 'Interact', face: Math.PI * 1.1 },
      { t: 7.5, x: 1.2, z: 2.8, anim: IDLE, face: Math.PI * 1.1 }, { t: 9, x: 1.2, z: 2.8, anim: W }, { t: 15, x: -16, z: -1, anim: W },
    ] }],
    effects: [{ t: 4.5, kind: 'hum', x: 0, y: 1.2, z: 0 }],
  },
  {
    id: 'watchtower', duration: 15,
    actors: [
      { who: 'edric', marks: [{ t: 0, x: 1.5, z: 6, anim: IDLE, face: 0.6 }, { t: 6, x: 1.5, z: 6, anim: 'Interact', face: 0.6 }, { t: 8, x: 1.5, z: 6, anim: IDLE, face: 0.6 }, { t: 15, x: 1.5, z: 6, anim: IDLE, face: 0.6 }] },
      ...[0, 1, 2, 3].map((i): Actor => ({ who: 'skeleton', marks: [
        { t: 0, x: -14 + i * 0.2, z: 16 + i * 2.2, anim: 'Walking_D_Skeletons' },
        { t: 5 + i * 0.4, x: -3 + i * 2, z: 11, anim: 'Skeleton_Inactive_Standing_Pose', face: Math.PI },
        { t: 15, x: -3 + i * 2, z: 11, anim: 'Skeleton_Inactive_Standing_Pose', face: Math.PI },
      ] })),
    ],
  },
  {
    id: 'heartwood', duration: 14,
    actors: [{ who: 'maren', marks: [
      { t: 0, x: 12, z: 9, anim: W }, { t: 4, x: 1.2, z: 4.3, anim: 'Interact', face: Math.PI }, { t: 6.5, x: 1.2, z: 4.3, anim: 'Interact', face: Math.PI },
      { t: 9, x: 1.2, z: 4.3, anim: IDLE, face: 0.4 }, { t: 10, x: 1.2, z: 4.3, anim: 'Running_A' }, { t: 14, x: -22, z: 14, anim: 'Running_A' },
    ] }],
    effects: [{ t: 5, kind: 'rune', x: 1.2, y: 1.9, z: 3.5 }, { t: 7.5, kind: 'rune', x: 0.25, y: 1.5, z: 3.7 }],
  },
  {
    id: 'temple', duration: 14,
    actors: (['maren', 'ysolde', 'bram'] as Role[]).map((who, i): Actor => {
      const a = (i / 3) * Math.PI * 2 + 0.5, r = 2.6
      const x = Math.cos(a) * r, z = Math.sin(a) * r, face = Math.atan2(-x, -z)
      return { who, marks: [
        { t: 0, x: Math.cos(a) * 12, z: Math.sin(a) * 12, anim: W }, { t: 4 + i * 0.3, x, z, anim: 'Sit_Floor_Down', face },
        { t: 5.3 + i * 0.3, x, z, anim: 'Sit_Floor_Idle', face }, { t: 12, x, z, anim: 'Sit_Floor_StandUp', face }, { t: 14, x, z, anim: IDLE, face },
      ] }
    }),
    effects: [{ t: 6, kind: 'hum', x: 0, y: 1.8, z: 0 }, { t: 9, kind: 'hum', x: 0, y: 1.8, z: 0 }],
  },
  {
    id: 'altar', duration: 13,
    actors: [{ who: 'maren', lantern: true, marks: [
      { t: 0, x: 14, z: 2, anim: W }, { t: 4.5, x: 4.3, z: 0.4, anim: 'Spellcast_Raise', face: -Math.PI / 2 },
      { t: 7, x: 4.3, z: 0.4, anim: 'Cheer', face: -Math.PI / 2 }, { t: 10, x: 4.3, z: 0.4, anim: IDLE, face: -Math.PI / 2 }, { t: 13, x: 4.3, z: 0.4, anim: IDLE, face: -Math.PI / 2 },
    ] }],
    effects: [{ t: 5.5, kind: 'flare', x: 0, y: 2.8, z: 0 }],
  },
  {
    id: 'cove', duration: 15,
    actors: [{ who: 'tam', marks: [
      { t: 0, x: 1, z: 3, anim: 'Lie_StandUp', face: 0.3 }, { t: 2.5, x: 1, z: 3, anim: 'Walking_B' }, { t: 6, x: -2, z: 8, anim: 'Hit_B', face: 0.4 },
      { t: 7, x: -2, z: 8, anim: 'Walking_B' }, { t: 15, x: lighthouse.x * 0.8, z: lighthouse.z * 0.8, anim: 'Walking_B' },
    ] }],
    effects: [{ t: 6.6, kind: 'book', x: -2.2, y: 0.12, z: 8.4 }],
  },
  {
    id: 'cave', duration: 19,
    actors: [{ who: 'maren', lantern: true, marks: [
      { t: 0, x: 0, z: 8.5, anim: W }, { t: 5, x: -1.9, z: -7.6, anim: 'Interact', face: Math.PI }, { t: 7, x: -1.9, z: -7.6, anim: W },
      { t: 8.5, x: 0.6, z: -8.6, anim: 'Interact', face: Math.PI }, { t: 12, x: 0.6, z: -8.6, anim: W }, { t: 15, x: -4.8, z: -5.2, anim: 'Lie_Down', face: 0.4 },
      { t: 17, x: -4.8, z: -5.2, anim: 'Lie_Idle', face: 0.4 }, { t: 19, x: -4.8, z: -5.2, anim: 'Lie_Idle', face: 0.4 },
    ] }],
    effects: [{ t: 6, kind: 'lantern', x: -1.85, y: 2.15, z: -8.4 }],
  },
]

const ALL: Scene[] = [...GLIMPSES, ...ACTS]

/** A frame for a place on the island: world axes, standing on the ground. */
export function placeFrame(p: { x: number; z: number }, minY = -Infinity): Frame {
  return { toWorld: (x, z) => ({ x: p.x + x, z: p.z + z }), yaw: 0, floor: (x, z) => Math.max(heightAt(p.x + x, p.z + z), minY) }
}

/** A frame turned by `yaw` about a point: local +z points along (sin yaw, cos yaw). */
export function turnedFrame(p: { x: number; z: number }, yaw: number, minY = -Infinity): Frame {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  const toWorld = (x: number, z: number) => ({ x: p.x + x * c + z * s, z: p.z - x * s + z * c })
  return { toWorld, yaw, floor: (x, z) => { const w = toWorld(x, z); return Math.max(heightAt(w.x, w.z), minY) } }
}

/** The mouth of the cave, +z out of the cliff. */
export const mouthFrame: Frame = turnedFrame(MOUTH, Math.atan2(MOUTH.outX, MOUTH.outZ))

export type StageHooks = {
  /** A person speaks: show a bubble and murmur. `who` null is the narrator. */
  onLine(who: THREE.Object3D | null, role: Role | null, text: string, seconds: number): void
  /** Something happens off the stage: a fade to dark, thunder, a crash, a change of music. */
  onCue(kind: string): void
}

export function createMemories(scene: THREE.Scene, cast: ReturnType<typeof createCast>, hooks: StageHooks) {
  const fleet = createFleet(scene)

  type Live = { person: Person; def: Actor; sparks: THREE.Points; sparkMat: THREE.PointsMaterial; facing: number; lantern?: { glow: THREE.Mesh; light: THREE.PointLight } }
  let active: { scene: Scene; frame: Frame; t: number; actors: Live[]; fx: THREE.Object3D[]; fired: Set<string>; mats: THREE.Material[] } | null = null

  const sparkGeo = new THREE.BufferGeometry()
  const sp = new Float32Array(16 * 3)
  for (let i = 0; i < 16; i++) sp.set([(Math.random() - 0.5) * 1.2, Math.random() * 2, (Math.random() - 0.5) * 1.2], i * 3)
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3))

  function makeActor(def: Actor, mats: THREE.Material[]): Live {
    const person = cast.make(def.who)
    const sparkMat = new THREE.PointsMaterial({ color: ROLES[def.who].ghost, size: 0.09, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    mats.push(sparkMat)
    const sparks = new THREE.Points(sparkGeo, sparkMat)
    person.root.add(sparks)
    let lantern: Live['lantern']
    if (def.lantern) {
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0 })
      mats.push(glowMat)
      const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), glowMat)
      glow.position.set(0.45, 0.95, 0.25)
      const light = new THREE.PointLight(0xffc070, 0, 10, 1.6)
      light.position.copy(glow.position)
      person.root.add(glow, light)
      lantern = { glow, light }
    }
    person.setLook(1, 0)
    scene.add(person.root)
    return { person, def, sparks, sparkMat, facing: 0, lantern }
  }

  function stop() {
    if (!active) return
    for (const a of active.actors) { a.person.dispose(); scene.remove(a.person.root) }
    for (const f of active.fx) scene.remove(f)
    for (const m of active.mats) m.dispose()
    fleet.stop()
    active = null
  }

  function play(id: string, frame: Frame) {
    stop()
    const s = ALL.find((x) => x.id === id)
    if (!s) return
    const mats: THREE.Material[] = []
    active = { scene: s, frame, t: 0, actors: s.actors.map((d) => makeActor(d, mats)), fx: [], fired: new Set(), mats }
    if (s.ships) fleet.start(s.ships, frame.toWorld)
    update(0, 0)
  }

  function fire(e: Effect) {
    if (!active) return
    if (e.kind === 'dip' || e.kind === 'thunder' || e.kind === 'crash') { hooks.onCue(e.kind); return }
    const ex = e.x ?? 0, ez = e.z ?? 0
    const w = active.frame.toWorld(ex, ez)
    const y = active.frame.floor(ex, ez) + (e.y ?? 0)
    const color = e.kind === 'flare' || e.kind === 'lantern' ? 0xffb050 : e.kind === 'rune' ? 0xffd27a : e.kind === 'book' ? 0xfff0c0 : 0x8ff0e0
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false })
    active.mats.push(mat)
    const geo = e.kind === 'rune' ? new THREE.PlaneGeometry(0.4, 0.9) : e.kind === 'book' ? new THREE.BoxGeometry(0.4, 0.08, 0.3) : new THREE.IcosahedronGeometry(e.kind === 'flare' ? 0.8 : e.kind === 'lantern' ? 0.2 : 0.5, 1)
    const m = new THREE.Mesh(geo, mat)
    m.position.set(w.x, y, w.z)
    if (e.kind === 'rune') { m.rotation.y = Math.atan2(ex, ez) + active.frame.yaw; mat.side = THREE.DoubleSide } // face out from the trunk
    const light = new THREE.PointLight(color, e.kind === 'flare' ? 80 : 18, e.kind === 'flare' ? 40 : 14, 1.6)
    light.position.copy(m.position)
    m.userData = { born: active.t, kind: e.kind, light }
    scene.add(m, light)
    active.fx.push(m, light)
  }

  /** How ghostly the actors are at time t: solid acts turn solid after 2.5 s and back before the end. */
  function ghostAt(s: Scene, t: number) {
    if (!s.solid) return 1
    return 1 - THREE.MathUtils.smoothstep(t, 0.6, 2.6) * (1 - THREE.MathUtils.smoothstep(t, s.duration - 2.6, s.duration - 0.9))
  }

  function update(dt: number, elapsed: number) {
    if (!active) return
    const s = active.scene, f = active.frame
    active.t += dt
    const t = active.t
    if (t > s.duration) { stop(); return }
    const fade = Math.min(1, t / 1.2) * Math.min(1, (s.duration - t) / 1.4)
    const ghost = ghostAt(s, t)
    for (const a of active.actors) {
      const ms = a.def.marks
      let i = 0
      while (i < ms.length - 1 && ms[i + 1].t <= t) i++
      const m0 = ms[i], m1 = ms[Math.min(i + 1, ms.length - 1)]
      const k = m1.t > m0.t ? THREE.MathUtils.clamp((t - m0.t) / (m1.t - m0.t), 0, 1) : 0
      const lx = THREE.MathUtils.lerp(m0.x, m1.x, k), lz = THREE.MathUtils.lerp(m0.z, m1.z, k)
      const moving = Math.hypot(m1.x - m0.x, m1.z - m0.z) > 0.05 && k < 1
      if (moving) a.facing = Math.atan2(m1.x - m0.x, m1.z - m0.z)
      else if (m0.face !== undefined) {
        let d = m0.face - a.facing
        while (d > Math.PI) d -= Math.PI * 2
        while (d < -Math.PI) d += Math.PI * 2
        a.facing += d * Math.min(1, dt * 4)
      }
      const w = f.toWorld(lx, lz)
      const root = a.person.root
      root.position.set(w.x, f.floor(lx, lz), w.z)
      root.rotation.y = a.facing + f.yaw
      a.person.play(m0.anim ?? (moving ? W : IDLE))
      a.person.mixer.update(dt)
      const enter = a.def.enter ?? -1
      root.visible = t >= enter
      const own = enter < 0 ? 1 : THREE.MathUtils.clamp((t - enter) / 0.6, 0, 1)
      const g = enter < 0 ? ghost : Math.max(ghost, 1 - THREE.MathUtils.smoothstep(t, enter + 0.3, enter + 1.8))
      a.person.setLook(g, fade * own)
      a.sparkMat.opacity = 0.9 * fade * own * (0.25 + 0.75 * g)
      if (a.lantern) {
        a.lantern.light.intensity = 14 * fade * own
        ;(a.lantern.glow.material as THREE.MeshBasicMaterial).opacity = fade
      }
      a.sparks.rotation.y = elapsed * 0.6
      a.sparks.position.y = ((elapsed * 0.4) % 1) * 0.3
    }
    ;(s.effects ?? []).forEach((e, n) => { if (t >= e.t && !active!.fired.has('e' + n)) { active!.fired.add('e' + n); fire(e) } })
    ;(s.lines ?? []).forEach((l, n) => {
      if (t < l.t || active!.fired.has('l' + n)) return
      active!.fired.add('l' + n)
      const words = l.text.split(/\s+/).length
      const seconds = l.d ?? Math.max(2.4, 1.2 + words * 0.36)
      const a = l.who >= 0 ? active!.actors[l.who] : null
      hooks.onLine(a ? a.person.root : null, a ? a.def.who : null, l.text, seconds)
    })
    ;(s.music ?? []).forEach(([mt, mood], n) => { if (t >= mt && !active!.fired.has('m' + n)) { active!.fired.add('m' + n); hooks.onCue('music:' + mood) } })
    fleet.update(t, dt, elapsed)
    for (const o of active.fx) {
      if (!(o as THREE.Mesh).isMesh) continue
      const age = t - o.userData.born
      const mat = (o as THREE.Mesh).material as THREE.MeshBasicMaterial
      const light = o.userData.light as THREE.PointLight
      if (o.userData.kind === 'flare' || o.userData.kind === 'hum') {
        const pulse = Math.max(0, 1 - age / 2.5)
        o.scale.setScalar(1 + age * (o.userData.kind === 'flare' ? 1.2 : 2))
        mat.opacity = pulse * (o.userData.kind === 'flare' ? 0.35 : 0.6)
        light.intensity = (o.userData.kind === 'flare' ? 80 : 18) * pulse
      } else {
        mat.opacity = fade
        light.intensity = 10 * fade
      }
    }
  }

  /** The storm's strength now, from the act's storm keys. */
  function storm() {
    if (!active?.scene.storm) return 0
    const ks = active.scene.storm, t = active.t
    if (t <= ks[0][0]) return ks[0][1]
    for (let i = 0; i < ks.length - 1; i++) if (t < ks[i + 1][0]) return THREE.MathUtils.lerp(ks[i][1], ks[i + 1][1], (t - ks[i][0]) / (ks[i + 1][0] - ks[i][0]))
    return ks[ks.length - 1][1]
  }

  return {
    play,
    stop,
    update,
    storm,
    get active() { return active ? active.scene.id : null },
    /** A scene's data, for the finale's pacing and cameras. */
    scene: (id: string) => ALL.find((s) => s.id === id),
    report: () => active ? {
      id: active.scene.id, t: +active.t.toFixed(1), actors: active.actors.length, fx: active.fx.length / 2,
      roles: active.actors.map((a) => a.def.who), ghost: +ghostAt(active.scene, active.t).toFixed(2), ships: fleet.count, storm: +storm().toFixed(2),
    } : null,
  }
}
