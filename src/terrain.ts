// The island as numbers: height, biome and the six hidden places.
// The 3D mesh, the creatures and the map all read from here, so they always agree.
import { makeNoise, fbm, clamp, lerp, smoothstep } from './noise'

export const SIZE = 1000 // metres across the square the island sits in
export const HALF = SIZE / 2
export const N = 220 // grid cells per side
export const CELL = SIZE / N
export const SEA_FLOOR = -22

const nHills = makeNoise(11)
const nWarp = makeNoise(23)
const nRidge = makeNoise(37)
const nMoist = makeNoise(41)
const nCoast = makeNoise(53)
const nPool = makeNoise(67)

export const MOUNTAIN = { x: -190, z: -170, r: 270 }
export const SWAMP = { x: 230, z: 150, r: 130 }
export const LAKE = { x: 40, z: 70, r: 48 }
export const RIVER: [number, number][] = [[40, 90], [25, 170], [70, 250], [40, 330], [65, 420], [60, 520]]

export type Biome = 'sea' | 'sand' | 'meadow' | 'forest' | 'swamp' | 'rock' | 'snow'

export type Place = {
  id: string
  name: string
  blurb: string
  x: number
  z: number
  y: number
  flatten: number // radius of the flat pad, 0 for none
  range: number // how close counts as found
}

function islandMask(x: number, z: number) {
  const d = Math.hypot(x, z) / 430
  const wobble = fbm(nCoast, x / 220, z / 220, 4) * 0.28
  return 1 - smoothstep(0.5, 1.05, d + wobble)
}

function ridged(x: number, z: number) {
  let sum = 0, amp = 1, freq = 1, norm = 0
  for (let o = 0; o < 5; o++) {
    const v = 1 - Math.abs(nRidge(x * freq, z * freq))
    sum += amp * v * v
    norm += amp
    amp *= 0.5
    freq *= 2.1
  }
  return sum / norm
}

function distToRiver(x: number, z: number) {
  let best = Infinity
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1]
    const dx = bx - ax, dz = bz - az
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)))
  }
  return best
}

export function swampWeight(x: number, z: number) {
  return 1 - smoothstep(SWAMP.r * 0.55, SWAMP.r, Math.hypot(x - SWAMP.x, z - SWAMP.z))
}

/** Height before the places flatten their pads. */
function baseHeight(x: number, z: number) {
  const wx = x + nWarp(x / 300, z / 300) * 40
  const wz = z + nWarp(z / 300 + 9, x / 300) * 40
  const m = islandMask(wx, wz)
  const hills = fbm(nHills, wx / 240, wz / 240, 5) * 0.5 + 0.5
  const md = Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z) / MOUNTAIN.r
  const mFall = smoothstep(1, 0.15, md)
  const mtn = ridged(wx / 170, wz / 170) * 105 * mFall + 30 * mFall * mFall
  let land = 2.5 + hills * 20 + mtn

  // swamp: flat, low, dotted with pools at sea level
  const s = swampWeight(x, z)
  const pool = nPool(x / 28, z / 28)
  land = lerp(land, 0.7 + hills * 1.2 - (pool > 0.25 ? 1.4 : 0), s)

  // a shallow shelf at the coast gives sandy beaches instead of cliffs
  let h = m < 0.12
    ? lerp(SEA_FLOOR, -2.5, smoothstep(0, 0.12, m))
    : lerp(-2.5, land, Math.pow(smoothstep(0.12, 0.85, m), 1.15))

  // lake basin, then the river valley from the lake to the south coast
  const ld = Math.hypot(x - LAKE.x, z - LAKE.z)
  h = lerp(-3.5, h, smoothstep(LAKE.r * 0.7, LAKE.r * 1.6, ld))
  const rd = distToRiver(x, z)
  if (rd < 70) h = lerp(-2, h, smoothstep(5, 9, rd) * 0.35 + smoothstep(9, 70, rd) * 0.65)
  return h
}

/** Moisture decides forest versus meadow. */
export function moisture(x: number, z: number) {
  let m = fbm(nMoist, x / 190 + 100, z / 190, 4)
  const hw = places.find((p) => p.id === 'heartwood')
  if (hw) m += 0.6 * (1 - smoothstep(30, 110, Math.hypot(x - hw.x, z - hw.z)))
  return m
}

// ---- the six places ------------------------------------------------------

function findPeak() {
  let best = { x: MOUNTAIN.x, z: MOUNTAIN.z, h: -Infinity }
  for (let x = MOUNTAIN.x - 160; x <= MOUNTAIN.x + 160; x += 4)
    for (let z = MOUNTAIN.z - 160; z <= MOUNTAIN.z + 160; z += 4) {
      const h = baseHeight(x, z)
      if (h > best.h) best = { x, z, h }
    }
  return best
}

function findCoast(angleDeg: number) {
  const a = (angleDeg * Math.PI) / 180
  // walk in from the open sea until the first dry sand
  for (let r = 490; r > 100; r -= 2) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    if (baseHeight(x, z) > 0.8) return { x: x - Math.cos(a) * 8, z: z - Math.sin(a) * 8 }
  }
  return { x: Math.cos(a) * 380, z: Math.sin(a) * 380 }
}

const peak = findPeak()
const cove = findCoast(150)

const placeSeeds: Omit<Place, 'y'>[] = [
  { id: 'moonwell', name: 'The Moonwell', blurb: 'A ring of old stones around a well that glows at night.', x: -60, z: 150, flatten: 22, range: 12 },
  { id: 'watchtower', name: 'The Old Watchtower', blurb: 'A broken tower. Something stirs here after dark.', x: 180, z: -120, flatten: 24, range: 14 },
  { id: 'heartwood', name: 'Heartwood', blurb: 'The oldest tree on the island, its bark carved with runes.', x: -230, z: 120, flatten: 20, range: 14 },
  { id: 'temple', name: 'The Sunken Temple', blurb: 'Pillars sinking slowly into the swamp.', x: SWAMP.x + 10, z: SWAMP.z + 5, flatten: 0, range: 16 },
  { id: 'altar', name: 'Skyfire Altar', blurb: 'A flame that has burned on the highest peak for a thousand years.', x: peak.x, z: peak.z, flatten: 22, range: 14 },
  { id: 'cove', name: 'Shipwreck Cove', blurb: 'A wrecked ship and a lighthouse that no one tends.', x: cove.x, z: cove.z, flatten: 0, range: 18 },
]

export const places: Place[] = placeSeeds.map((p) => ({ ...p, y: baseHeight(p.x, p.z) }))
// the temple sits just above the pools
places.find((p) => p.id === 'temple')!.y = 0.6

/** Final analytic height, with the place pads flattened. */
export function rawHeight(x: number, z: number) {
  let h = baseHeight(x, z)
  for (const p of places) {
    if (!p.flatten) continue
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < p.flatten) h = lerp(p.y, h, smoothstep(p.flatten * 0.55, p.flatten, d))
  }
  return h
}

// ---- the grid the mesh and the physics share ------------------------------

export const heights = new Float32Array((N + 1) * (N + 1))
for (let j = 0; j <= N; j++)
  for (let i = 0; i <= N; i++) heights[j * (N + 1) + i] = rawHeight(-HALF + i * CELL, -HALF + j * CELL)

const H = (i: number, j: number) => heights[clamp(j, 0, N) * (N + 1) + clamp(i, 0, N)]

/** Height of the actual triangle mesh at (x, z), so feet sit exactly on the ground. */
export function heightAt(x: number, z: number) {
  const gx = clamp((x + HALF) / CELL, 0, N - 1e-6)
  const gz = clamp((z + HALF) / CELL, 0, N - 1e-6)
  const i = Math.floor(gx), j = Math.floor(gz)
  const fx = gx - i, fz = gz - j
  const h00 = H(i, j), h10 = H(i + 1, j), h01 = H(i, j + 1), h11 = H(i + 1, j + 1)
  if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz
  return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz)
}

export function slopeAt(x: number, z: number) {
  const e = 2
  const dx = heightAt(x + e, z) - heightAt(x - e, z)
  const dz = heightAt(x, z + e) - heightAt(x, z - e)
  return Math.hypot(dx, dz) / (2 * e)
}

export function biomeAt(x: number, z: number, h = heightAt(x, z), slope = slopeAt(x, z)): Biome {
  if (h < -0.2) return 'sea'
  if (h > 66) return 'snow'
  if (h > 46 || slope > 0.85) return 'rock'
  if (swampWeight(x, z) > 0.45) return 'swamp'
  if (h < 1.9) return 'sand'
  return moisture(x, z) > 0.08 ? 'forest' : 'meadow'
}

export function onIsland(x: number, z: number) {
  return Math.abs(x) < HALF - 5 && Math.abs(z) < HALF - 5
}

/** A good spawn: on the meadow near the Moonwell, facing the lake. */
export const SPAWN = { x: -20, z: 200 }

// ---- the seventh place: a cave behind a waterfall on the western cliffs -------

/** Where the falls drop: the foot of a tall cliff on the mountain's west side, found from the terrain. */
function findFalls() {
  const bx = -296, bz = -174, e = 6
  const gx = heightAt(bx + e, bz) - heightAt(bx - e, bz)
  const gz = heightAt(bx, bz + e) - heightAt(bx, bz - e)
  const l = Math.hypot(gx, gz) || 1
  const ux = gx / l, uz = gz / l // uphill, into the cliff
  const base = heightAt(bx, bz)
  // walk uphill until the ground starts to rise: that is the foot of the cliff
  let d = 0
  while (d < 30 && heightAt(bx + ux * d, bz + uz * d) < base + 1.5) d += 0.5
  const footX = bx + ux * d, footZ = bz + uz * d
  // then on up to the lip the water pours over
  let t = 4
  while (t < 30 && heightAt(footX + ux * t, footZ + uz * t) < base + 16) t += 0.5
  return { footX, footZ, ux, uz, base, lipX: footX + ux * t, lipZ: footZ + uz * t, lipY: heightAt(footX + ux * t, footZ + uz * t) }
}

export const FALLS = findFalls()

/** Hidden until the six are found; then it shows on the map, and walking in through its mouth finds it. */
export const CAVE: Place = {
  id: 'cave',
  name: 'The Cave Behind the Falls',
  blurb: 'A dry cave behind the water, where the last keeper left her lantern.',
  // in front of the cave mouth, which sits 4.5 m to the side of the falling water
  x: FALLS.footX - FALLS.ux * 3 - FALLS.uz * 4.5,
  z: FALLS.footZ - FALLS.uz * 3 + FALLS.ux * 4.5,
  y: FALLS.base,
  flatten: 0,
  range: 8,
}

/** The cave mouth on the cliff (4.5 m beside the water), and which way is out of the cliff. */
export const MOUTH = {
  x: FALLS.footX - FALLS.ux * 1 - FALLS.uz * 4.5,
  z: FALLS.footZ - FALLS.uz * 1 + FALLS.ux * 4.5,
  outX: -FALLS.ux,
  outZ: -FALLS.uz,
}
