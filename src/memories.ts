// Memories: short scenes that play at each place, acted by glowing ghosts of the people
// in the journal. Each scene is a list of actors, each walking between timed marks and
// playing a clip at each one, plus a few timed effects (a rune lights, a flame flares).
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { places, heightAt, MOUTH, type Place } from './terrain'

type Mark = { t: number; x: number; z: number; anim?: string; face?: number }
type Actor = { who: 'maren' | 'keeper' | 'guard'; marks: Mark[]; lantern?: boolean }
type Effect = { t: number; kind: 'rune' | 'flare' | 'hum' | 'book' | 'lantern'; x: number; y: number; z: number }
type Scene = { id: string; duration: number; actors: Actor[]; effects?: Effect[] }

/** Where a scene happens: local (x, z) to world, and the floor height there. */
export type Frame = { toWorld(x: number, z: number): { x: number; z: number }; yaw: number; floor(x: number, z: number): number }

const W = 'Walking_A', IDLE = 'Idle'

const at = (id: string) => places.find((p) => p.id === id) as Place
const cove = at('cove')
const lighthouse = { x: Math.sign(-cove.x) * 12, z: Math.sign(-cove.z) * 12 }

// Local coordinates are metres from the place's centre, world axes, except the cave scenes,
// which use the cave room's own frame (and the mouth's, outside).
const SCENES: Scene[] = [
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
      { who: 'keeper', marks: [{ t: 0, x: 1.5, z: 6, anim: IDLE, face: 0.6 }, { t: 6, x: 1.5, z: 6, anim: 'Interact', face: 0.6 }, { t: 8, x: 1.5, z: 6, anim: IDLE, face: 0.6 }, { t: 15, x: 1.5, z: 6, anim: IDLE, face: 0.6 }] },
      ...[0, 1, 2, 3].map((i): Actor => ({ who: 'guard', marks: [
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
    actors: [0, 1, 2].map((i): Actor => {
      const a = (i / 3) * Math.PI * 2 + 0.5, r = 2.6
      const x = Math.cos(a) * r, z = Math.sin(a) * r, face = Math.atan2(-x, -z)
      return { who: i === 0 ? 'maren' : 'keeper', marks: [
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
    actors: [{ who: 'keeper', marks: [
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
  {
    // for the finale: Maren carries her lantern in through the mouth (+z is out of the cliff)
    id: 'caveOutside', duration: 11,
    actors: [{ who: 'maren', lantern: true, marks: [{ t: 0, x: 0, z: 14, anim: W }, { t: 9, x: 0, z: 0.5, anim: W }, { t: 11, x: 0, z: -1.5, anim: W }] }],
  },
]

const TINT = { maren: 0xffe6b0, keeper: 0xbfe2ff, guard: 0xa8ffd8 }

/** A frame for a place on the island: world axes, standing on the ground. */
export function placeFrame(p: { x: number; z: number }, minY = -Infinity): Frame {
  return { toWorld: (x, z) => ({ x: p.x + x, z: p.z + z }), yaw: 0, floor: (x, z) => Math.max(heightAt(p.x + x, p.z + z), minY) }
}

/** The mouth of the cave, +z out of the cliff. */
export const mouthFrame: Frame = (() => {
  const yaw = Math.atan2(MOUTH.outX, MOUTH.outZ), s = Math.sin(yaw), c = Math.cos(yaw)
  const toWorld = (x: number, z: number) => ({ x: MOUTH.x + x * c + z * s, z: MOUTH.z - x * s + z * c })
  return { toWorld, yaw, floor: (x, z) => { const w = toWorld(x, z); return heightAt(w.x, w.z) } }
})()

export function createMemories(scene: THREE.Scene, rogue: GLTF, skel: GLTF) {
  const ghostOf = (g: GLTF, keep: (name: string) => boolean) => {
    const box = new THREE.Box3().setFromObject(g.scene)
    const k = 1.75 / (box.max.y - box.min.y)
    return { g, keep, k, lift: -box.min.y * k }
  }
  const people = ghostOf(rogue, (n) => n.startsWith('Rogue_'))
  const skeletons = ghostOf(skel, () => true)

  type Live = {
    root: THREE.Group; mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction>; current?: THREE.AnimationAction
    def: Actor; clips: THREE.AnimationClip[]; sparks: THREE.Points; facing: number
  }
  let active: { scene: Scene; frame: Frame; t: number; actors: Live[]; fx: THREE.Object3D[]; fired: Set<number>; mats: THREE.Material[] } | null = null

  const sparkGeo = new THREE.BufferGeometry()
  const sp = new Float32Array(16 * 3)
  for (let i = 0; i < 16; i++) sp.set([(Math.random() - 0.5) * 1.2, Math.random() * 2, (Math.random() - 0.5) * 1.2], i * 3)
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3))

  function makeActor(def: Actor, mats: THREE.Material[]): Live {
    const src = def.who === 'guard' ? skeletons : people
    const model = cloneSkinned(src.g.scene) as THREE.Object3D
    model.scale.setScalar(src.k)
    model.position.y = src.lift
    model.visible = true // the player hides its own model in the cave, and a clone would copy that
    const mat = new THREE.MeshBasicMaterial({ color: TINT[def.who], transparent: true, opacity: 0, depthWrite: false })
    mats.push(mat)
    model.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      if (!src.keep(m.name)) { m.visible = false; return }
      m.material = mat
      m.castShadow = false
    })
    const root = new THREE.Group()
    root.add(model)
    const sparkMat = new THREE.PointsMaterial({ color: TINT[def.who], size: 0.09, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    mats.push(sparkMat)
    const sparks = new THREE.Points(sparkGeo, sparkMat)
    root.add(sparks)
    if (def.lantern) {
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0 })
      mats.push(glowMat)
      const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), glowMat)
      glow.position.set(0.45, 0.95, 0.25)
      const light = new THREE.PointLight(0xffc070, 0, 10, 1.6)
      light.position.copy(glow.position)
      light.userData.lantern = true
      root.add(glow, light)
    }
    scene.add(root)
    return { root, mixer: new THREE.AnimationMixer(model), actions: new Map(), def, clips: src.g.animations, sparks, facing: 0 }
  }

  function playClip(a: Live, name: string) {
    let act = a.actions.get(name)
    if (!act) {
      const clip = a.clips.find((c) => c.name === name)
      if (!clip) return
      act = a.mixer.clipAction(clip)
      if (/Down|StandUp|Interact|Cheer|Hit|Raise|Lie_Down/.test(name)) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true }
      a.actions.set(name, act)
    }
    if (a.current === act) return
    act.reset().fadeIn(0.3).play()
    a.current?.fadeOut(0.3)
    a.current = act
  }

  function stop() {
    if (!active) return
    for (const a of active.actors) { a.mixer.stopAllAction(); scene.remove(a.root) }
    for (const f of active.fx) scene.remove(f)
    for (const m of active.mats) m.dispose()
    active = null
  }

  function play(id: string, frame: Frame) {
    stop()
    const s = SCENES.find((x) => x.id === id)
    if (!s) return
    const mats: THREE.Material[] = []
    active = { scene: s, frame, t: 0, actors: s.actors.map((d) => makeActor(d, mats)), fx: [], fired: new Set(), mats }
    update(0, 0)
  }

  function fire(e: Effect) {
    if (!active) return
    const w = active.frame.toWorld(e.x, e.z)
    const y = active.frame.floor(e.x, e.z) + e.y
    const color = e.kind === 'flare' || e.kind === 'lantern' ? 0xffb050 : e.kind === 'rune' ? 0xffd27a : e.kind === 'book' ? 0xfff0c0 : 0x8ff0e0
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false })
    active.mats.push(mat)
    const geo = e.kind === 'rune' ? new THREE.PlaneGeometry(0.4, 0.9) : e.kind === 'book' ? new THREE.BoxGeometry(0.4, 0.08, 0.3) : new THREE.IcosahedronGeometry(e.kind === 'flare' ? 0.8 : e.kind === 'lantern' ? 0.2 : 0.5, 1)
    const m = new THREE.Mesh(geo, mat)
    m.position.set(w.x, y, w.z)
    if (e.kind === 'rune') { m.rotation.y = Math.atan2(e.x, e.z) + active.frame.yaw; mat.side = THREE.DoubleSide } // face out from the trunk
    const light = new THREE.PointLight(color, e.kind === 'flare' ? 80 : 18, e.kind === 'flare' ? 40 : 14, 1.6)
    light.position.copy(m.position)
    m.userData = { born: active.t, kind: e.kind, light }
    scene.add(m, light)
    active.fx.push(m, light)
  }

  function update(dt: number, elapsed: number) {
    if (!active) return
    const s = active.scene, f = active.frame
    active.t += dt
    const t = active.t
    if (t > s.duration) { stop(); return }
    const fade = Math.min(1, t / 1.2) * Math.min(1, (s.duration - t) / 1.4)
    for (const a of active.actors) {
      const ms = a.def.marks
      let i = 0
      while (i < ms.length - 1 && ms[i + 1].t <= t) i++
      const m0 = ms[i], m1 = ms[Math.min(i + 1, ms.length - 1)]
      const k = m1.t > m0.t ? THREE.MathUtils.clamp((t - m0.t) / (m1.t - m0.t), 0, 1) : 0
      const lx = THREE.MathUtils.lerp(m0.x, m1.x, k), lz = THREE.MathUtils.lerp(m0.z, m1.z, k)
      const moving = Math.hypot(m1.x - m0.x, m1.z - m0.z) > 0.05 && k < 1
      if (moving) a.facing = Math.atan2(m1.x - m0.x, m1.z - m0.z)
      else if (m0.face !== undefined) a.facing = THREE.MathUtils.lerp(a.facing, m0.face, Math.min(1, dt * 4))
      const w = f.toWorld(lx, lz)
      a.root.position.set(w.x, f.floor(lx, lz), w.z)
      a.root.rotation.y = a.facing + f.yaw
      playClip(a, m0.anim ?? (moving ? W : IDLE))
      a.mixer.update(dt)
      a.root.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material & { opacity?: number }
        if (o === a.sparks) (mat as THREE.PointsMaterial).opacity = 0.9 * fade
        else if ((o as THREE.Mesh).isMesh && o.visible && mat && 'opacity' in mat) mat.opacity = (a.def.who === 'maren' ? 0.78 : 0.68) * fade
        if ((o as THREE.PointLight).isPointLight && o.userData.lantern) (o as THREE.PointLight).intensity = 14 * fade
      })
      a.sparks.rotation.y = elapsed * 0.6
      a.sparks.position.y = ((elapsed * 0.4) % 1) * 0.3
    }
    ;(s.effects ?? []).forEach((e, n) => { if (t >= e.t && !active!.fired.has(n)) { active!.fired.add(n); fire(e) } })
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

  return {
    play,
    stop,
    update,
    get active() { return active ? active.scene.id : null },
    /** Seconds a scene lasts, for the finale's pacing. */
    duration: (id: string) => SCENES.find((s) => s.id === id)?.duration ?? 0,
    report: () => active ? { id: active.scene.id, t: +active.t.toFixed(1), actors: active.actors.length, fx: active.fx.length / 2 } : null,
  }
}
