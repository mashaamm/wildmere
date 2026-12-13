// Sailing ships, built in code: a lofted hull, a deck, a stern castle, a mast with a billowing
// sail and a flag. A ship follows timed points on the sea, rocks on the swell, and can run
// aground: it lurches, heels over and settles, its mast breaking.
import * as THREE from 'three'

const wood = new THREE.MeshLambertMaterial({ color: 0x7a5232, flatShading: true })
const darkWood = new THREE.MeshLambertMaterial({ color: 0x4e3420, flatShading: true })
const sailMat = new THREE.MeshLambertMaterial({ color: 0xf1e6cc, side: THREE.DoubleSide })
const flagMat = new THREE.MeshLambertMaterial({ color: 0xc0463a, side: THREE.DoubleSide })

/** A hull from cross sections along its length: pointed bow (+z), round stern. */
function hullGeometry(len: number, beam: number, depth: number) {
  const rings = 14, around = 7
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rings; i++) {
    const u = i / rings // 0 stern, 1 bow
    const z = (u - 0.5) * len
    const w = beam * 0.5 * (u < 0.75 ? 0.82 + 0.18 * Math.sin((u / 0.75) * Math.PI * 0.5) : Math.cos(((u - 0.75) / 0.25) * Math.PI * 0.5) + 0.02)
    const rise = 0.6 * Math.pow(Math.abs(u - 0.45) * 1.8, 2) // the ends sweep up
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI // half a circle, gunwale to gunwale
      pos.push(Math.cos(a) * w, -Math.sin(a) * depth * (1 - rise * 0.5) + rise, z)
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j, b = a + around + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export type Ship = {
  group: THREE.Group
  update(dt: number, elapsed: number): void
  mast: THREE.Group
}

export function buildShip(scale = 1): Ship {
  const len = 16, beam = 5, depth = 2.4
  const group = new THREE.Group()
  const body = new THREE.Group() // rolls and pitches inside the group
  group.add(body)
  const hullMat = wood.clone()
  hullMat.side = THREE.DoubleSide
  const hull = new THREE.Mesh(hullGeometry(len, beam, depth), hullMat)
  hull.castShadow = true
  body.add(hull)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.78, 0.2, len * 0.78), darkWood)
  deck.position.set(0, 0.05, -0.6)
  body.add(deck)
  const castle = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.8, 1.6, 3.4), wood)
  castle.position.set(0, 0.85, -len * 0.36)
  castle.castShadow = true
  body.add(castle)
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, len * 0.7), darkWood)
    rail.position.set(s * beam * 0.4, 0.4, 0.2)
    body.add(rail)
  }
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 5, 5), darkWood)
  bowsprit.rotation.x = Math.PI / 2 - 0.35
  bowsprit.position.set(0, 1.2, len * 0.55)
  body.add(bowsprit)

  const mast = new THREE.Group()
  mast.position.set(0, 0, 1)
  body.add(mast)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 15, 6), darkWood)
  pole.position.y = 7.5
  pole.castShadow = true
  mast.add(pole)
  const sails: THREE.Mesh[] = []
  for (const [y, w, h] of [[10.5, 8, 4.6], [5.6, 9.4, 4.8]] as const) {
    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, w + 0.8, 5), darkWood)
    yard.rotation.z = Math.PI / 2
    yard.position.y = y + h / 2
    mast.add(yard)
    const sg = new THREE.PlaneGeometry(w, h, 8, 4)
    const sail = new THREE.Mesh(sg, sailMat)
    sail.position.set(0, y, 0.25)
    sail.userData.base = Float32Array.from(sg.attributes.position.array as Float32Array)
    sail.userData.w = w
    sail.userData.h = h
    sail.castShadow = true
    mast.add(sail)
    sails.push(sail)
  }
  const fg = new THREE.PlaneGeometry(1.8, 0.9, 6, 1)
  fg.translate(0.9, 0, 0)
  const flag = new THREE.Mesh(fg, flagMat)
  flag.position.set(0, 15.2, 0)
  flag.rotation.y = Math.PI / 2
  flag.userData.base = Float32Array.from(fg.attributes.position.array as Float32Array)
  mast.add(flag)
  group.scale.setScalar(scale)

  function update(_dt: number, elapsed: number) {
    // the sails fill with wind: push the middle forward, more at the bottom
    for (const s of sails) {
      const p = (s.geometry as THREE.PlaneGeometry).attributes.position as THREE.BufferAttribute
      const b = s.userData.base as Float32Array
      const w = s.userData.w as number, h = s.userData.h as number
      for (let i = 0; i < p.count; i++) {
        const x = b[i * 3], y = b[i * 3 + 1]
        const across = 1 - Math.pow((2 * x) / w, 2)
        const down = 0.6 + 0.4 * (0.5 - y / h)
        p.setZ(i, across * down * (1.3 + 0.12 * Math.sin(elapsed * 2.1 + x * 0.4)))
      }
      p.needsUpdate = true
      s.geometry.computeVertexNormals()
    }
    const fp = flag.geometry.attributes.position as THREE.BufferAttribute
    const fb = flag.userData.base as Float32Array
    for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(elapsed * 6 - fb[i * 3] * 2.2) * 0.18 * (fb[i * 3] / 1.8))
    fp.needsUpdate = true
  }

  return { group, update, mast }
}

/** A ship's part in a scene: timed points in the scene's local frame, and maybe a grounding. */
export type Voyage = {
  path: { t: number; x: number; z: number }[]
  scale?: number
  aground?: { t: number; roll: number; pitch: number; sink: number } // strikes the rocks at t
  until?: number // gone after this time
}

/** Runs ships for one scene. `toWorld` maps the scene's local x, z to the world. */
export function createFleet(scene: THREE.Scene) {
  type Live = { ship: Ship; v: Voyage; heading: number }
  let live: Live[] = []
  let toWorld: (x: number, z: number) => { x: number; z: number } = (x, z) => ({ x, z })

  function start(voyages: Voyage[], frame: (x: number, z: number) => { x: number; z: number }) {
    stop()
    toWorld = frame
    live = voyages.map((v) => {
      const ship = buildShip(v.scale ?? 1)
      scene.add(ship.group)
      return { ship, v, heading: 0 }
    })
  }

  function stop() {
    for (const l of live) {
      scene.remove(l.ship.group)
      l.ship.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() })
    }
    live = []
  }

  function update(t: number, dt: number, elapsed: number) {
    for (const l of live) {
      const { path, aground, until } = l.v
      l.ship.group.visible = until === undefined || t < until
      if (!l.ship.group.visible) continue
      let i = 0
      while (i < path.length - 2 && path[i + 1].t <= t) i++
      const a = path[i], b = path[Math.min(i + 1, path.length - 1)]
      const k = b.t > a.t ? THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 1
      const lx = THREE.MathUtils.lerp(a.x, b.x, k), lz = THREE.MathUtils.lerp(a.z, b.z, k)
      const w = toWorld(lx, lz)
      const ahead = toWorld(b.x, b.z), behind = toWorld(a.x, a.z)
      if (Math.hypot(ahead.x - behind.x, ahead.z - behind.z) > 0.5) {
        const want = Math.atan2(ahead.x - behind.x, ahead.z - behind.z)
        let d = want - l.heading
        while (d > Math.PI) d -= Math.PI * 2
        while (d < -Math.PI) d += Math.PI * 2
        l.heading += d * Math.min(1, dt * 1.5)
      }
      const g = l.ship.group, body = g.children[0]
      g.position.set(w.x, 0, w.z)
      g.rotation.y = l.heading
      // the swell
      let roll = Math.sin(elapsed * 0.9 + w.x * 0.01) * 0.05, pitch = Math.sin(elapsed * 0.7 + 1) * 0.03, y = Math.sin(elapsed * 1.1) * 0.25
      if (aground && t > aground.t) {
        const s = THREE.MathUtils.smootherstep(t, aground.t, aground.t + 2.5)
        const jolt = Math.exp(-(t - aground.t) * 3) * Math.sin((t - aground.t) * 18) * 0.12
        roll = roll * (1 - s) + aground.roll * s + jolt
        pitch = pitch * (1 - s) + aground.pitch * s
        y = y * (1 - s) - aground.sink * s
        l.ship.mast.rotation.z = -0.5 * THREE.MathUtils.smootherstep(t, aground.t + 0.8, aground.t + 2.2)
      }
      body.rotation.set(pitch, 0, roll)
      body.position.y = y
      l.ship.update(dt, elapsed)
    }
  }

  return { start, stop, update, get count() { return live.filter((l) => l.ship.group.visible).length } }
}
