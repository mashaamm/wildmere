// The cave behind the falls, as a room you can walk around in. The cliff is part of the
// height map and cannot hold a tunnel, so the room is built deep under the island and
// you are carried there through the mouth. Local +z points out of the cliff, towards the falls.
import * as THREE from 'three'
import { MOUTH } from './terrain'
import { streakTexture } from './falls'
import { mulberry32 } from './noise'

const RX = 9, RZ = 13, RY = 5.6 // chamber half sizes
const DEPTH = -400 // far below the sea floor, out of sight of everything else
const EXIT_Z = 10 // the opening sits on the wall at this local z

const rockMat = new THREE.MeshLambertMaterial({ color: 0x7a6a5a, flatShading: true })
const darkRock = new THREE.MeshLambertMaterial({ color: 0x5a4c40, flatShading: true })
const woodMat = new THREE.MeshLambertMaterial({ color: 0x6a4a2e, flatShading: true })

/** Same jitter for the same direction, so seam vertices of the sphere stay joined. */
function jitter(x: number, y: number, z: number) {
  const k = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
  return k - Math.floor(k)
}

function chamber() {
  const geo = new THREE.SphereGeometry(1, 22, 14)
  const p = geo.attributes.position as THREE.BufferAttribute
  const colors: number[] = []
  const floor = new THREE.Color(0x8a7a62), wall = new THREE.Color(0x7a6a5a), c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const j = 0.88 + jitter(+x.toFixed(3), +y.toFixed(3), +z.toFixed(3)) * 0.24
    if (y < 0) {
      // the lower half folds flat into the floor, pulled in a little so it meets the wall
      x *= 1.02; z *= 1.02; y = -0.02 * j
    } else { x *= j; y *= j; z *= j }
    p.setXYZ(i, x * RX, y * RY, z * RZ)
    c.copy(y <= 0 ? floor : wall).offsetHSL(0, 0, (j - 1) * 0.3)
    colors.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.BackSide }))
  m.receiveShadow = true
  return m
}

/** Ceiling height at local (x, z), a little under the real one to keep hanging rocks inside. */
const ceilingAt = (x: number, z: number) => RY * 0.86 * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (z / RZ) ** 2))

/** Maren's words on the back wall, drawn as pale chalk. */
function writing() {
  const c = document.createElement('canvas')
  c.width = 1024; c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = 'rgba(240, 228, 200, 0.92)'
  ctx.textAlign = 'center'
  ctx.font = 'italic 54px Georgia, serif'
  const lines = ['If you found all six,', 'you know this island as I did.', 'Keep the flame. Keep the well.', 'Wildmere is yours now.']
  lines.forEach((l, i) => ctx.fillText(l, 512, 110 + i * 92))
  ctx.font = 'italic 40px Georgia, serif'
  ctx.fillText('Maren', 760, 480)
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 4
  return new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false }))
}

function archShape(w: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(-w / 2, h - w / 2)
  s.absarc(0, h - w / 2, w / 2, Math.PI, 0, true)
  s.lineTo(w / 2, 0)
  s.closePath()
  return new THREE.ShapeGeometry(s, 12)
}

export function createCaveRoom(scene: THREE.Scene) {
  const g = new THREE.Group()
  // the room sits under the mountain, so the opening lines up with the mouth on the map
  const yaw = Math.atan2(MOUTH.outX, MOUTH.outZ)
  const ox = MOUTH.x - MOUTH.outX * EXIT_Z, oz = MOUTH.z - MOUTH.outZ * EXIT_Z
  g.position.set(ox, DEPTH, oz)
  g.rotation.y = yaw
  const r = mulberry32(77)
  const sin = Math.sin(yaw), cos = Math.cos(yaw)
  const toLocal = (x: number, z: number) => { const dx = x - ox, dz = z - oz; return { x: dx * cos - dz * sin, z: dx * sin + dz * cos } }
  const toWorld = (x: number, z: number) => ({ x: ox + x * cos + z * sin, z: oz - x * sin + z * cos })
  const add = (m: THREE.Object3D, x: number, y: number, z: number) => { m.position.set(x, y, z); g.add(m); return m }

  g.add(chamber())

  // ---- the way out: daylight through falling water, framed by rock
  const archGeo = archShape(3.2, 3.4)
  const sky = new THREE.MeshBasicMaterial({ color: 0xffffff })
  add(new THREE.Mesh(archGeo, sky), 0, 0, EXIT_Z + 0.2).rotation.y = Math.PI
  // the grass outside, seen low through the water
  const grass = new THREE.MeshBasicMaterial({ color: 0x7fa050 })
  add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), grass), 0, 0.45, EXIT_Z + 0.15).rotation.y = Math.PI
  const streaks = streakTexture()
  streaks.repeat.set(1.5, 1)
  add(new THREE.Mesh(archGeo, new THREE.MeshBasicMaterial({ map: streaks, transparent: true, opacity: 0.85, depthWrite: false })), 0, 0, EXIT_Z + 0.1).rotation.y = Math.PI
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + r() * 0.5, 0), darkRock)
    add(rock, Math.cos(a) * 2.1, 1.8 + Math.sin(a) * 2.1, EXIT_Z - 0.2)
    rock.rotation.set(r() * 3, r() * 3, 0)
  }
  // rough rock walls leading to the opening, so it feels like a passage
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + r() * 0.5, 0), i % 2 ? rockMat : darkRock)
      rock.scale.set(0.9, 1.2, 1)
      add(rock, side * (2.5 + r() * 0.3), 0.9 + (i % 3) * 1.3, EXIT_Z - 0.8 - Math.floor(i / 3) * 1.8).rotation.set(r() * 3, r() * 3, r() * 3)
    }
  const daylight = new THREE.PointLight(0xffffff, 0, 14, 1.6)
  add(daylight, 0, 2.2, EXIT_Z - 1.5)

  // ---- Maren's corner at the back: her lantern on a post, the words on the wall, her bed and books
  const post = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 6), woodMat), -2.6, 1.3, -8.4)
  post.castShadow = true
  add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), woodMat), -2.2, 2.55, -8.4)
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.45, 6, 1, true), new THREE.MeshLambertMaterial({ color: 0x3a2a1a, wireframe: true })), -1.85, 2.15, -8.4)
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd27a })
  const flame = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), flameMat), -1.85, 2.13, -8.4)
  const lantern = new THREE.PointLight(0xffb860, 30, 24, 1.5)
  add(lantern, -1.85, 2.0, -8.0)

  const words = writing()
  add(words, 0.6, 1.9, -9.8)

  const bed = add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 2.2), new THREE.MeshLambertMaterial({ color: 0x7a3a2a, flatShading: true })), -5.2, 0.09, -5.5)
  bed.rotation.y = 0.4
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 8), new THREE.MeshLambertMaterial({ color: 0xd8c8a0 })), -5.6, 0.22, -6.5).rotation.set(0, 0.4, Math.PI / 2)
  const crate = add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.7), woodMat), 2.6, 0.35, -8.2)
  crate.rotation.y = -0.3
  crate.castShadow = true
  const bookColors = [0x6a2a2a, 0x2a4a6a, 0x3a5a2a]
  bookColors.forEach((col, i) => {
    const b = add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.3), new THREE.MeshLambertMaterial({ color: col })), 2.6, 0.74 + i * 0.08, -8.2)
    b.rotation.y = r() * 0.8
  })
  // a cold fire ring in the middle
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), darkRock), Math.cos(a) * 0.75, 0.12, -1 + Math.sin(a) * 0.75)
  }
  add(new THREE.Mesh(new THREE.CircleGeometry(0.6, 10), new THREE.MeshLambertMaterial({ color: 0x3a3430 })), 0, 0.02, -1).rotation.x = -Math.PI / 2

  // ---- crystals glowing in the far right corner
  const crystalMat = new THREE.MeshBasicMaterial({ color: 0x8ff0ff })
  const crystalSpot = { x: 5.4, z: -4.5 }
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.2 + r() * 0.3, 0), crystalMat)
    c.scale.y = 2 + r() * 1.5
    add(c, crystalSpot.x + (r() - 0.5) * 1.6, 0.3 + r() * 0.3, crystalSpot.z + (r() - 0.5) * 1.6).rotation.set((r() - 0.5) * 0.8, r() * 3, (r() - 0.5) * 0.8)
  }
  const crystalLight = new THREE.PointLight(0x7fe8ff, 8, 12, 1.6)
  add(crystalLight, crystalSpot.x, 1.2, crystalSpot.z)

  // ---- hanging rocks and a few on the floor by the walls
  for (let i = 0; i < 14; i++) {
    const x = (r() - 0.5) * RX * 1.4, z = (r() - 0.5) * RZ * 1.4
    const top = ceilingAt(x, z)
    if (top < 2.8 || Math.abs(x) < 3 && z > 6) continue
    const len = 0.6 + r() * 1.2
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.2 + r() * 0.2, len, 5), rockMat)
    s.rotation.x = Math.PI
    add(s, x, top - len / 2 + 0.3, z)
  }
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2, k = 0.78 + r() * 0.12
    const x = Math.cos(a) * RX * k, z = Math.sin(a) * RZ * k
    if (z > 6 && Math.abs(x) < 4) continue
    add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + r() * 0.5, 0), darkRock), x, 0.2, z).rotation.set(r() * 3, r() * 3, 0)
  }

  scene.add(g)

  /** Local walkable area: an ellipse a little inside the walls, plus the passage to the opening. */
  function walkable(lx: number, lz: number) {
    if ((lx / (RX - 1.4)) ** 2 + (lz / (RZ - 1.6)) ** 2 < 1) return true
    return Math.abs(lx) < 1.5 && lz > 0 && lz < EXIT_Z - 0.4
  }
  // the crystals, the post and the crate are solid; the low fire ring can be stepped over
  const solids = [{ x: crystalSpot.x, z: crystalSpot.z, r: 1.1 }, { x: -2.6, z: -8.4, r: 0.35 }, { x: 2.6, z: -8.2, r: 0.6 }]

  return {
    floor: DEPTH,
    inside(x: number, z: number) {
      const l = toLocal(x, z)
      return walkable(l.x, l.z) && solids.every((s) => Math.hypot(l.x - s.x, l.z - s.z) > s.r)
    },
    /** True once you step into the bright opening. */
    atExit(x: number, z: number) { const l = toLocal(x, z); return l.z > EXIT_Z - 1.6 && Math.abs(l.x) < 1.6 },
    /** Where you stand on arrival, looking into the cave; yaw is the player camera's. */
    entry: () => { const p = toWorld(0, EXIT_Z - 3.2); return { ...p, yaw: yaw } },
    /** Points of interest in world x, z, for the test script and for facing things. */
    spots: () => ({ lantern: toWorld(-1.85, -8.4), writing: toWorld(0.6, -9.8), crystals: toWorld(crystalSpot.x, crystalSpot.z), exit: toWorld(0, EXIT_Z), centre: toWorld(0, 0) }),
    toLocal,
    toWorld,
    yaw,
    update(dt: number, elapsed: number, horizon: THREE.Color, night: number) {
      streaks.offset.y += dt * 1.6
      // the opening shows the sky outside, darker at night
      sky.color.copy(horizon).multiplyScalar(0.78 - night * 0.45)
      grass.color.setHex(0x7fa050).multiplyScalar(0.85 - night * 0.6)
      daylight.color.copy(horizon)
      daylight.intensity = 10 * (1 - night * 0.85)
      const fl = 0.85 + 0.15 * Math.sin(elapsed * 11) * Math.sin(elapsed * 6.7)
      lantern.intensity = 30 * fl
      flame.scale.setScalar(0.9 + 0.2 * fl)
      crystalLight.intensity = 7 + 2 * Math.sin(elapsed * 1.3)
    },
  }
}
