// The western falls and the cave behind them. The water is always there; the cave
// stays sealed by a boulder until the six places are found.
import * as THREE from 'three'
import { FALLS, heightAt } from './terrain'

const F = FALLS
const rock = new THREE.MeshLambertMaterial({ color: 0x80786c, flatShading: true })

/** Scrolling streaks drawn once on a canvas, so the falling water moves without a shader. */
export function streakTexture() {
  const c = document.createElement('canvas')
  c.width = 64; c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = 'rgba(200, 235, 255, 0.3)'
  ctx.fillRect(0, 0, 64, 256)
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 64, y = Math.random() * 256, h = 20 + Math.random() * 70
    ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + Math.random() * 0.6})`
    ctx.fillRect(x, y, 1 + Math.random() * 2.5, h)
    ctx.fillRect(x, y - 256, 1 + Math.random() * 2.5, h) // wrap
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 2)
  return t
}

export function createFalls(scene: THREE.Scene) {
  const g = new THREE.Group()
  const ux = F.ux, uz = F.uz // into the cliff
  const sx = -uz, sz = ux // sideways along the cliff
  const yaw = Math.atan2(-ux, -uz) // local +z faces out of the cliff
  const at = (along: number, side: number) => [F.footX + ux * along + sx * side, F.footZ + uz * along + sz * side] as const

  // ---- the falling water: a ribbon from the lip, curving out over the cave mouth, down to the pool
  const SEG = 14, WIDTH = 6
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const lipAlong = Math.hypot(F.lipX - F.footX, F.lipZ - F.footZ)
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG
    // leaves the lip, arcs outward, lands about 4.5 m out from the foot, well clear of the cave mouth
    const along = THREE.MathUtils.lerp(lipAlong - 0.5, -4.5, Math.pow(t, 0.55))
    let y = THREE.MathUtils.lerp(F.lipY + 0.3, F.base - 0.6, t * t * 0.55 + t * 0.45)
    for (const side of [-WIDTH / 2, WIDTH / 2]) {
      const [x, z] = at(along, side * (1 - t * 0.15))
      y = Math.max(y, Math.min(heightAt(x, z) + 0.8, y + 3))
      pos.push(x, y, z)
      uv.push(side < 0 ? 0 : 1, 1 - t)
    }
    if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const tex = streakTexture()
  const water = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }))
  water.renderOrder = 2
  scene.add(water)

  // ---- the pool fills the hollow below the falls; higher ground shows through as its shore
  const [poolX, poolZ] = at(-5, 2.5)
  const pool = new THREE.Mesh(new THREE.CircleGeometry(7, 24), new THREE.MeshLambertMaterial({ color: 0x4f9fb8, transparent: true, opacity: 0.85 }))
  pool.rotation.x = -Math.PI / 2
  pool.position.set(poolX, F.base - 0.85, poolZ)
  scene.add(pool)
  // mist puffs that rise from where the water lands and fade as they grow
  const mist: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; x: number; z: number }[] = []
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false })
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + Math.random() * 0.4, 1), mat)
    const [x, z] = at(-4.5 - Math.random() * 1.5, (Math.random() - 0.5) * 6)
    g.add(m)
    mist.push({ m, mat, phase: Math.random() * 3, x, z })
  }

  // ---- the cave mouth: a dark arch in the cliff, framed by rocks
  const mouth = new THREE.Group()
  const [mx, mz] = at(-1, 4.5) // half behind the water, half beside it
  mouth.position.set(mx, heightAt(mx, mz) - 0.25, mz)
  mouth.rotation.y = yaw
  mouth.scale.setScalar(1.15)
  const dark = new THREE.Mesh(new THREE.CircleGeometry(2.6, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x0d0a08 }))
  dark.scale.set(1, 1.7, 1)
  mouth.add(dark)
  // a short dark tunnel behind the arch, so it reads as a way in from the side too
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.4, 4), new THREE.MeshBasicMaterial({ color: 0x0d0a08 }))
  tunnel.position.set(0, 2.2, -2.05)
  mouth.add(tunnel)
  // a lintel of rock bridging the arch back to the cliff face
  const lintel = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4, 0), rock)
  lintel.scale.set(1.9, 0.9, 1.6)
  lintel.position.set(0, 5.4, -1.6)
  lintel.castShadow = true
  mouth.add(lintel)
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + (i % 3) * 0.3, 0), rock)
    r.position.set(Math.cos(a) * 2.9, Math.sin(a) * 4.5, 0.3)
    r.castShadow = true
    mouth.add(r)
  }
  // inside: the lantern glow and a few crystals, only once the cave is open
  const inside = new THREE.Group()
  const crystalMat = new THREE.MeshBasicMaterial({ color: 0x8ff0ff })
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.35 + (i % 2) * 0.2, 0), crystalMat)
    c.position.set(-1.6 + i * 0.8, 0.5 + (i % 2) * 0.4, -0.8)
    c.scale.y = 1.8
    inside.add(c)
  }
  const lantern = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshBasicMaterial({ color: 0xffd27a }))
  lantern.position.set(0, 2.6, -0.6)
  inside.add(lantern)
  const glow = new THREE.PointLight(0xffd8a0, 0, 22, 1.6)
  glow.position.set(0, 2.2, 1.5)
  inside.add(glow)
  mouth.add(inside)
  // the boulder that seals it
  const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(2.7, 0), rock)
  boulder.scale.set(1.15, 1.25, 0.8)
  boulder.castShadow = true
  mouth.add(boulder)
  scene.add(mouth, g)

  let open = -1 // unknown, so the first update sets the scene either way
  let roll = 1 // 0 sealed, 1 rolled aside

  function update(dt: number, elapsed: number, unlocked: boolean, night: number) {
    tex.offset.y += dt * 1.6
    for (const { m, mat, phase, x, z } of mist) {
      const k = ((elapsed * 0.5 + phase) % 3) / 3
      m.position.set(x, F.base - 0.6 + k * 3, z)
      m.scale.setScalar(0.6 + k * 1.6)
      mat.opacity = 0.32 * (1 - k) * Math.min(1, k * 5)
    }
    const want = unlocked ? 1 : 0
    if (open !== want) { open = want; if (!unlocked) roll = 0 }
    if (unlocked && roll < 1) roll = Math.min(1, roll + dt * 0.4)
    boulder.position.set(roll * 4.8, 1.6 - roll * 0.6, 0.6 + roll * 1.8)
    boulder.rotation.z = -roll * 2.2
    inside.visible = roll > 0.3
    glow.intensity = unlocked ? (6 + 14 * night) * (0.9 + 0.1 * Math.sin(elapsed * 9)) : 0
  }

  return { update, pool, water, report: () => ({ sealed: roll < 1, insideVisible: inside.visible }) }
}
