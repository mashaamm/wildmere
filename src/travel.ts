// Travel: your own pins on the map, and where you land when you travel to a place or a pin.
import * as THREE from 'three'
import { heightAt, slopeAt, places, CAVE, MOUTH, type Place } from './terrain'

export type Pin = { id: string; name: string; x: number; z: number }
export type Spot = { x: number; z: number; yaw: number }

const STORE = 'wildmere.pins.v1'
export const MAX_PINS = 12

export function createPins() {
  let pins: Pin[] = []
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    if (Array.isArray(raw)) pins = raw.filter((p) => typeof p?.x === 'number' && typeof p?.z === 'number' && typeof p?.name === 'string').slice(0, MAX_PINS)
  } catch { /* start with none */ }
  const save = () => localStorage.setItem(STORE, JSON.stringify(pins))
  let next = pins.reduce((m, p) => Math.max(m, Number(p.id.slice(1)) || 0), 0) + 1

  return {
    get list(): readonly Pin[] { return pins },
    add(x: number, z: number, name: string) {
      if (pins.length >= MAX_PINS) return null
      const pin = { id: 'p' + next++, name: name.trim().slice(0, 24) || `Pin ${pins.length + 1}`, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }
      pins.push(pin)
      save()
      return pin
    },
    remove(id: string) { pins = pins.filter((p) => p.id !== id); save() },
    clear() { pins = []; next = 1; localStorage.removeItem(STORE) },
  }
}

/** Where you land for a place: on dry, gentle ground a few steps outside it, looking at its middle. */
function placeSpot(p: Place): Spot {
  // closest to 1.3 times its range wins; dry, gentle, about level with the place,
  // with room for the camera behind you so it does not sit in a hillside
  let best: Spot = { x: p.x, z: p.z, yaw: 0 }, bestScore = Infinity
  for (const k of [1.3, 1.15, 1.45, 1.0, 0.85, 0.7, 1.7]) {
    const d = p.range * k
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2
      const ux = Math.cos(a), uz = Math.sin(a)
      const x = p.x + ux * d, z = p.z + uz * d
      const h = heightAt(x, z)
      if (h < 1.2 || slopeAt(x, z) > 0.35 || Math.abs(h - p.y) > 4) continue
      if (heightAt(x + ux * 5.5, z + uz * 5.5) > h + 1.6) continue
      const score = Math.abs(k - 1.3) * 10 + slopeAt(x, z)
      if (score < bestScore) { bestScore = score; best = { x, z, yaw: Math.atan2(ux, uz) } }
    }
  }
  return best
}

/** The camera looks along yaw from behind you, so yaw points from the place back towards you. */
export const SPOTS: Record<string, Spot> = Object.fromEntries(places.map((p) => [p.id, placeSpot(p)]))
// the cave: outside its mouth, as when you walk out of it, looking at the falls
SPOTS[CAVE.id] = { x: MOUTH.x + MOUTH.outX * 9.5, z: MOUTH.z + MOUTH.outZ * 9.5, yaw: Math.atan2(MOUTH.outX, MOUTH.outZ) }

/** A column of light where you land, fading out over two seconds. */
export function createBeacon(scene: THREE.Scene) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  const geo = new THREE.CylinderGeometry(1.1, 1.6, 14, 20, 1, true)
  geo.translate(0, 7, 0)
  // brightest at the feet, gone at the top
  const col = new Float32Array(geo.attributes.position.count * 3)
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const k = 1 - geo.attributes.position.getY(i) / 14
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  mat.vertexColors = true
  const column = new THREE.Mesh(geo, mat)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.8, 32), ringMat)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.15
  const group = new THREE.Group()
  group.add(column, ring)
  group.visible = false
  scene.add(group)
  let t = -1
  return {
    show(x: number, y: number, z: number) { group.position.set(x, y, z); t = 0; group.visible = true },
    update(dt: number) {
      if (t < 0) return
      t += dt
      const k = t < 0.25 ? t / 0.25 : Math.max(0, 1 - (t - 0.25) / 1.9)
      mat.opacity = 0.38 * k
      ringMat.opacity = 0.5 * k
      ring.scale.setScalar(1 + t * 2.2)
      column.scale.set(1 + t * 0.15, 1, 1 + t * 0.15)
      if (k <= 0 && t > 0.3) { t = -1; group.visible = false }
    },
    get on() { return group.visible },
  }
}
