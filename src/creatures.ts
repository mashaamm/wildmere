// Everything that moves on its own: deer, rabbits and birds made in code,
// foxes and skeletons loaded from CC0 / CC BY models.
import * as THREE from 'three'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { heightAt, biomeAt, slopeAt, places, HALF, type Biome } from './terrain'
import { mulberry32 } from './noise'

const lam = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true })
function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}

// ---- shapes built in code ---------------------------------------------------

function makeDeer(stag: boolean) {
  const fur = lam(stag ? 0x9a6a3e : 0xae7c4c), pale = lam(0xeadcc4), dark = lam(0x3a2a20)
  const g = new THREE.Group()
  const body = part(new THREE.BoxGeometry(0.5, 0.5, 1.25), fur, 0, 1.0, 0)
  const rump = part(new THREE.BoxGeometry(0.42, 0.2, 0.3), pale, 0, 0.82, -0.5)
  const neckPivot = new THREE.Group()
  neckPivot.position.set(0, 1.12, 0.52)
  const neck = part(new THREE.BoxGeometry(0.22, 0.6, 0.24), fur, 0, 0.26, 0.06)
  neck.rotation.x = 0.45
  const head = part(new THREE.BoxGeometry(0.24, 0.24, 0.42), fur, 0, 0.56, 0.25)
  const nose = part(new THREE.BoxGeometry(0.14, 0.12, 0.1), dark, 0, 0.52, 0.48)
  const earL = part(new THREE.ConeGeometry(0.07, 0.24, 4), fur, 0.13, 0.72, 0.15)
  const earR = earL.clone(); earR.position.x = -0.13
  earL.rotation.z = -0.6; earR.rotation.z = 0.6
  neckPivot.add(neck, head, nose, earL, earR)
  if (stag) {
    for (const s of [1, -1]) {
      const a = part(new THREE.CylinderGeometry(0.025, 0.035, 0.55, 4), pale, 0.1 * s, 0.92, 0.12)
      a.rotation.z = -0.4 * s
      const b = part(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 4), pale, 0.2 * s, 1.02, 0.22)
      b.rotation.x = 0.7
      neckPivot.add(a, b)
    }
  }
  const legs: THREE.Group[] = []
  for (const [x, z] of [[0.17, 0.48], [-0.17, 0.48], [0.17, -0.48], [-0.17, -0.48]]) {
    const pivot = new THREE.Group()
    pivot.position.set(x, 0.85, z)
    pivot.add(part(new THREE.BoxGeometry(0.1, 0.85, 0.1), fur, 0, -0.42, 0))
    pivot.add(part(new THREE.BoxGeometry(0.11, 0.08, 0.12), dark, 0, -0.82, 0.01))
    legs.push(pivot)
    g.add(pivot)
  }
  const tail = part(new THREE.BoxGeometry(0.1, 0.18, 0.08), pale, 0, 1.08, -0.66)
  g.add(body, rump, neckPivot, tail)
  return { g, legs, neck: neckPivot }
}

function makeRabbit() {
  const fur = lam(0xa08a70), pale = lam(0xf2ece0)
  const g = new THREE.Group()
  const body = part(new THREE.SphereGeometry(0.2, 6, 5), fur, 0, 0.2, 0)
  body.scale.set(1, 0.9, 1.3)
  const head = part(new THREE.SphereGeometry(0.13, 6, 5), fur, 0, 0.34, 0.2)
  const earL = part(new THREE.BoxGeometry(0.05, 0.24, 0.03), fur, 0.05, 0.54, 0.16)
  const earR = earL.clone(); earR.position.x = -0.05
  earL.rotation.x = earR.rotation.x = -0.25
  const tail = part(new THREE.SphereGeometry(0.07, 5, 4), pale, 0, 0.24, -0.26)
  g.add(body, head, earL, earR, tail)
  return { g, legs: [] as THREE.Group[], neck: null as THREE.Group | null }
}

function makeBird(color: number) {
  const g = new THREE.Group()
  const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, flatShading: true })
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.9, 4), mat)
  body.rotation.x = Math.PI / 2
  const wingGeo = new THREE.BufferGeometry()
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 0, 0, -0.2, 1.1, 0, -0.05], 3))
  wingGeo.computeVertexNormals()
  const wl = new THREE.Mesh(wingGeo, mat)
  const wr = new THREE.Mesh(wingGeo, mat)
  wr.scale.x = -1
  g.add(body, wl, wr)
  return { g, wl, wr }
}

// ---- wandering animals ------------------------------------------------------

type Animal = {
  kind: 'deer' | 'rabbit' | 'fox'
  obj: THREE.Object3D
  legs: THREE.Group[]
  neck: THREE.Group | null
  home: THREE.Vector2
  pos: THREE.Vector3
  heading: number
  speed: number
  state: 'graze' | 'walk' | 'flee'
  timer: number
  phase: number
  mixer?: THREE.AnimationMixer
  actions?: Record<string, THREE.AnimationAction>
  anim?: string
}

const SPEC = {
  deer: { walk: 1.4, flee: 9, fear: 18, roam: 60, biomes: ['meadow', 'forest'] as Biome[] },
  rabbit: { walk: 1.2, flee: 7, fear: 9, roam: 25, biomes: ['meadow', 'forest', 'sand'] as Biome[] },
  fox: { walk: 1.6, flee: 8, fear: 14, roam: 50, biomes: ['forest', 'meadow'] as Biome[] },
}

function findSpots(count: number, seed: number, ok: (b: Biome, x: number, z: number) => boolean) {
  const rand = mulberry32(seed)
  const out: THREE.Vector2[] = []
  let tries = 0
  while (out.length < count && tries++ < 20000) {
    const x = (rand() * 2 - 1) * (HALF - 60), z = (rand() * 2 - 1) * (HALF - 60)
    if (ok(biomeAt(x, z), x, z) && slopeAt(x, z) < 0.5) out.push(new THREE.Vector2(x, z))
  }
  return out
}

function walkable(kind: Animal['kind'], x: number, z: number) {
  const h = heightAt(x, z)
  if (h < 0.3 || slopeAt(x, z) > 0.7) return false
  return SPEC[kind].biomes.includes(biomeAt(x, z, h)) || kind === 'deer'
}

export function createCreatures(scene: THREE.Scene, foxGltf: GLTF, skelGltf: GLTF) {
  const rand = mulberry32(77)
  const animals: Animal[] = []

  const add = (kind: Animal['kind'], obj: THREE.Object3D, home: THREE.Vector2, extra: Partial<Animal> = {}) => {
    const a: Animal = {
      kind, obj, legs: [], neck: null, home,
      pos: new THREE.Vector3(home.x + (rand() - 0.5) * 10, 0, home.y + (rand() - 0.5) * 10),
      heading: rand() * Math.PI * 2, speed: 0, state: 'graze', timer: rand() * 4, phase: rand() * 10,
      ...extra,
    }
    a.pos.y = heightAt(a.pos.x, a.pos.z)
    scene.add(obj)
    animals.push(a)
    return a
  }

  // deer herds in the meadows
  for (const home of findSpots(7, 3, (b) => b === 'meadow')) {
    const n = 4 + Math.floor(rand() * 4)
    for (let i = 0; i < n; i++) {
      const d = makeDeer(i === 0)
      d.g.scale.setScalar(0.9 + rand() * 0.25)
      add('deer', d.g, home, { legs: d.legs, neck: d.neck })
    }
  }
  // rabbits everywhere green
  for (const home of findSpots(34, 4, (b) => b === 'meadow' || b === 'forest')) add('rabbit', makeRabbit().g, home)

  // foxes: the glTF model, cloned with its own skeleton and animations
  const foxBox = new THREE.Box3().setFromObject(foxGltf.scene)
  const foxScale = 1.0 / Math.max(foxBox.max.x - foxBox.min.x, foxBox.max.z - foxBox.min.z, 1e-3)
  for (const home of findSpots(10, 5, (b) => b === 'forest')) {
    const f = SkeletonUtils.clone(foxGltf.scene)
    f.scale.setScalar(foxScale)
    f.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
    const holder = new THREE.Group()
    holder.add(f)
    const mixer = new THREE.AnimationMixer(f)
    const actions: Record<string, THREE.AnimationAction> = {}
    for (const c of foxGltf.animations) actions[c.name] = mixer.clipAction(c)
    actions.Survey.play()
    add('fox', holder, home, { mixer, actions, anim: 'Survey' })
  }

  // ---- birds: flocks circling over the land
  const flocks: { center: THREE.Vector3; r: number; speed: number; birds: { g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; off: number; h: number }[] }[] = []
  for (const [i, c] of [[-60, 120], [150, -60], [-200, 60], [200, 220], [-120, -260]].entries()) {
    const center = new THREE.Vector3(c[0], Math.max(heightAt(c[0], c[1]), 0) + 28 + i * 4, c[1])
    const birds = []
    for (let k = 0; k < 7; k++) {
      const b = makeBird(i % 2 ? 0x3a3a44 : 0xf2efe8)
      scene.add(b.g)
      birds.push({ ...b, off: k * 0.35 + rand() * 0.2, h: (rand() - 0.5) * 6 })
    }
    flocks.push({ center, r: 40 + rand() * 30, speed: 0.12 + rand() * 0.06, birds })
  }

  // ---- skeletons by the old tower, only at night
  const tower = places.find((p) => p.id === 'watchtower')!
  const skBox = new THREE.Box3().setFromObject(skelGltf.scene)
  const skScale = 1.7 / (skBox.max.y - skBox.min.y)
  type Skel = { obj: THREE.Group; mixer: THREE.AnimationMixer; act: Record<string, THREE.AnimationAction>; cur: string; grave: THREE.Vector2; pos: THREE.Vector3; heading: number; state: 'asleep' | 'rising' | 'roam' | 'chase' | 'attack' | 'sinking'; timer: number; sink: number }
  const skels: Skel[] = []
  for (let i = 0; i < 6; i++) {
    const a = 2.2 + i * 0.35, d = 12 + (i % 2) * 2
    const grave = new THREE.Vector2(tower.x + Math.cos(a) * (d + 1.2), tower.z + Math.sin(a) * (d + 1.2))
    const s = SkeletonUtils.clone(skelGltf.scene) as THREE.Group
    s.scale.setScalar(skScale)
    s.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
    const obj = new THREE.Group()
    obj.add(s)
    obj.visible = false
    scene.add(obj)
    const mixer = new THREE.AnimationMixer(s)
    const act: Record<string, THREE.AnimationAction> = {}
    for (const n of ['Skeletons_Awaken_Floor_Long', 'Walking_D_Skeletons', 'Running_C', 'Unarmed_Melee_Attack_Punch_A', 'Idle_B', 'Taunt']) {
      const c = skelGltf.animations.find((x) => x.name === n)
      if (c) act[n] = mixer.clipAction(c)
    }
    for (const n of ['Skeletons_Awaken_Floor_Long', 'Unarmed_Melee_Attack_Punch_A']) { act[n].setLoop(THREE.LoopOnce, 1); act[n].clampWhenFinished = true }
    skels.push({ obj, mixer, act, cur: '', grave, pos: new THREE.Vector3(grave.x, heightAt(grave.x, grave.y), grave.y), heading: rand() * 6, state: 'asleep', timer: i * 0.8, sink: 0 })
  }
  const playSk = (s: Skel, n: string, fade = 0.25) => {
    if (s.cur === n) return
    const next = s.act[n]
    next.reset().fadeIn(fade).play()
    if (s.cur) s.act[s.cur].fadeOut(fade)
    s.cur = n
  }

  const fox = (a: Animal, n: string) => {
    if (a.anim === n || !a.actions) return
    a.actions[n].reset().fadeIn(0.25).play()
    a.actions[a.anim!].fadeOut(0.25)
    a.anim = n
  }

  let lastFlee = 0

  function update(dt: number, elapsed: number, player: THREE.Vector3, night: number, hitPlayer: (from: THREE.Vector3) => void) {
    // animals
    let fleeing = 0
    for (const a of animals) {
      const spec = SPEC[a.kind]
      const dx = a.pos.x - player.x, dz = a.pos.z - player.z
      const dist = Math.hypot(dx, dz)
      if (dist > 260) { a.obj.visible = false; continue }
      a.obj.visible = true
      a.timer -= dt
      if (dist < spec.fear && a.state !== 'flee') { a.state = 'flee'; a.timer = 3 + rand() * 2 }
      if (a.state === 'flee') {
        fleeing++
        const away = Math.atan2(dx, dz)
        a.heading = turn(a.heading, away, dt * 6)
        a.speed = THREE.MathUtils.damp(a.speed, spec.flee, 4, dt)
        if (a.timer < 0 && dist > spec.fear * 1.8) { a.state = 'walk'; a.timer = 2 }
      } else if (a.timer < 0) {
        // pick the next thing to do: graze in place or amble somewhere near home
        if (a.state === 'graze') {
          a.state = 'walk'; a.timer = 2 + rand() * 5
          const toHome = Math.atan2(a.home.x - a.pos.x, a.home.y - a.pos.z)
          const far = Math.hypot(a.home.x - a.pos.x, a.home.y - a.pos.z) > spec.roam
          a.heading = far ? toHome : a.heading + (rand() - 0.5) * 2.5
        } else { a.state = 'graze'; a.timer = 3 + rand() * 6 }
      }
      if (a.state === 'walk') a.speed = THREE.MathUtils.damp(a.speed, spec.walk, 3, dt)
      if (a.state === 'graze') a.speed = THREE.MathUtils.damp(a.speed, 0, 5, dt)

      const nx = a.pos.x + Math.sin(a.heading) * a.speed * dt
      const nz = a.pos.z + Math.cos(a.heading) * a.speed * dt
      if (walkable(a.kind, nx, nz)) { a.pos.x = nx; a.pos.z = nz }
      else a.heading += (a.state === 'flee' ? 1.5 : 2.5) * (rand() < 0.5 ? 1 : -1) * dt * 10
      a.pos.y = heightAt(a.pos.x, a.pos.z)
      a.phase += dt * (1.5 + a.speed * 1.6)

      a.obj.position.copy(a.pos)
      a.obj.rotation.y = a.heading
      if (a.kind === 'deer') {
        const sw = Math.min(a.speed / 3, 1) * 0.6
        a.legs.forEach((l, i) => { l.rotation.x = Math.sin(a.phase * 2 + (i === 0 || i === 3 ? 0 : Math.PI)) * sw })
        if (a.neck) a.neck.rotation.x = THREE.MathUtils.damp(a.neck.rotation.x, a.state === 'graze' ? 1.25 + Math.sin(elapsed * 2 + a.phase) * 0.05 : a.state === 'flee' ? -0.15 : 0, 4, dt)
        if (a.speed > 4) a.obj.position.y += Math.abs(Math.sin(a.phase * 2)) * 0.25
      } else if (a.kind === 'rabbit') {
        if (a.speed > 0.3) a.obj.position.y += Math.abs(Math.sin(a.phase * 3)) * 0.3
      } else {
        fox(a, a.speed > 4 ? 'Run' : a.speed > 0.4 ? 'Walk' : 'Survey')
        if (dist < 160) a.mixer!.update(dt)
      }
    }
    if (fleeing) lastFlee = elapsed

    // birds
    for (const f of flocks) {
      f.birds.forEach((b, i) => {
        const t = elapsed * f.speed + b.off
        const r = f.r + Math.sin(t * 3 + i) * 6
        b.g.position.set(f.center.x + Math.cos(t) * r, f.center.y + b.h + Math.sin(elapsed * 0.7 + i) * 2, f.center.z + Math.sin(t) * r)
        b.g.rotation.y = -t
        b.g.rotation.z = -0.25
        const flap = Math.sin(elapsed * 9 + i * 1.3) * 0.7 * (Math.sin(elapsed * 0.5 + i) > -0.3 ? 1 : 0.1)
        b.wl.rotation.z = flap
        b.wr.rotation.z = -flap
      })
    }

    // skeletons
    let awake = 0
    const towerDist = Math.hypot(player.x - tower.x, player.z - tower.z)
    for (const s of skels) {
      const isNight = night > 0.6
      s.timer -= dt
      if (s.state === 'asleep') {
        s.obj.visible = false
        if (isNight && s.timer < 0) {
          s.state = 'rising'; s.obj.visible = true; s.sink = 0
          s.pos.set(s.grave.x, heightAt(s.grave.x, s.grave.y), s.grave.y)
          playSk(s, 'Skeletons_Awaken_Floor_Long', 0); s.timer = 4
        }
      } else if (!isNight && s.state !== 'sinking') {
        s.state = 'sinking'; s.timer = 2; playSk(s, 'Idle_B')
      }
      if (s.state === 'sinking') {
        s.sink += dt * 1.2
        if (s.timer < 0) { s.state = 'asleep'; s.timer = rand() * 4; s.obj.visible = false }
      }
      if (s.state === 'rising' && s.timer < 0) { s.state = 'roam'; s.timer = 0 }
      const dx = player.x - s.pos.x, dz = player.z - s.pos.z
      const d = Math.hypot(dx, dz)
      if (s.state === 'roam' || s.state === 'chase') {
        if (d < 22 && towerDist < 60) s.state = 'chase'
        else if (s.state === 'chase') s.state = 'roam'
        let speed = 0
        if (s.state === 'chase') {
          s.heading = turn(s.heading, Math.atan2(dx, dz), dt * 5)
          speed = 3.4
          playSk(s, 'Running_C')
          if (d < 1.6) { s.state = 'attack'; s.timer = 1.1; playSk(s, 'Unarmed_Melee_Attack_Punch_A', 0.1) }
        } else {
          if (s.timer < 0) { s.timer = 2 + rand() * 3; s.heading += (rand() - 0.5) * 2 }
          // stay near the graves
          const home = Math.hypot(s.pos.x - tower.x, s.pos.z - tower.z)
          if (home > 28) s.heading = turn(s.heading, Math.atan2(tower.x - s.pos.x, tower.z - s.pos.z), dt * 3)
          speed = 1.1
          playSk(s, 'Walking_D_Skeletons')
        }
        const nx = s.pos.x + Math.sin(s.heading) * speed * dt, nz = s.pos.z + Math.cos(s.heading) * speed * dt
        if (heightAt(nx, nz) > 0.3) { s.pos.x = nx; s.pos.z = nz }
      }
      if (s.state === 'attack') {
        if (s.timer < 0.6 && s.timer + dt >= 0.6 && d < 2.2) hitPlayer(s.pos)
        if (s.timer < 0) { s.state = 'roam'; s.timer = 1.5; playSk(s, 'Taunt') }
      }
      if (s.obj.visible) {
        awake++
        s.pos.y = heightAt(s.pos.x, s.pos.z)
        s.obj.position.set(s.pos.x, s.pos.y - s.sink, s.pos.z)
        s.obj.rotation.y = s.heading
        s.mixer.update(dt)
      }
    }
    return { awake, fleeing, lastFlee }
  }

  function census() {
    return {
      deer: animals.filter((a) => a.kind === 'deer').length,
      rabbits: animals.filter((a) => a.kind === 'rabbit').length,
      foxes: animals.filter((a) => a.kind === 'fox').length,
      birds: flocks.reduce((n, f) => n + f.birds.length, 0),
      skeletonsAwake: skels.filter((s) => s.obj.visible).length,
      fleeing: animals.filter((a) => a.state === 'flee').length,
    }
  }

  return { update, census, animals, skels, herds: animals.filter((a) => a.kind === 'deer').map((a) => a.home) }
}

function turn(from: number, to: number, k: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + d * Math.min(1, k)
}
