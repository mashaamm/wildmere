// The six hidden places, built from simple shapes, and the logic that marks them found.
import * as THREE from 'three'
import { places, heightAt, CAVE, type Place } from './terrain'
import { mulberry32 } from './noise'

const stone = new THREE.MeshLambertMaterial({ color: 0xa79e8e, flatShading: true })
const darkStone = new THREE.MeshLambertMaterial({ color: 0x7c766c, flatShading: true })
const wood = new THREE.MeshLambertMaterial({ color: 0x7a5535, flatShading: true })
const stoneTwoSided = new THREE.MeshLambertMaterial({ color: 0xa79e8e, flatShading: true, side: THREE.DoubleSide })
const mossy = new THREE.MeshLambertMaterial({ color: 0x6f7d4a, flatShading: true })

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

/** Puts a child at local (x, z) resting on the terrain, given the group's world origin. */
function onGround(g: THREE.Group, p: Place, child: THREE.Object3D, x: number, z: number, yOff = 0) {
  child.position.x = x
  child.position.z = z
  child.position.y = heightAt(p.x + x, p.z + z) - p.y + yOff
  g.add(child)
}

type Glow = { light: THREE.PointLight; mat: THREE.MeshBasicMaterial; base: number; night: boolean; flicker: boolean }

function buildPlace(p: Place, glows: Glow[]) {
  const g = new THREE.Group()
  g.position.set(p.x, p.y, p.z)
  const r = mulberry32(p.id.length * 31)
  const glow = (color: number, y: number, size: number, intensity: number, night: boolean, flicker: boolean, dist = 30) => {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), mat)
    orb.position.y = y
    const light = new THREE.PointLight(color, intensity, dist, 1.6)
    light.position.y = y
    g.add(orb, light)
    glows.push({ light, mat, base: intensity, night, flicker })
    return orb
  }

  switch (p.id) {
    case 'moonwell': {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2
        const h = 2.6 + r() * 1.6
        const s = mesh(new THREE.BoxGeometry(1.1, h, 0.7), stone)
        s.rotation.y = -a + Math.PI / 2
        s.rotation.z = (r() - 0.5) * 0.15
        onGround(g, p, s, Math.cos(a) * 9, Math.sin(a) * 9, h / 2 - 0.3)
      }
      const well = mesh(new THREE.CylinderGeometry(1.8, 2, 1, 10, 1, true), stoneTwoSided)
      onGround(g, p, well, 0, 0, 0.5)
      const water = new THREE.Mesh(new THREE.CircleGeometry(1.7, 16), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }))
      water.rotation.x = -Math.PI / 2
      water.position.y = 0.85
      g.add(water)
      glows.push({ light: new THREE.PointLight(0x9fe8ff, 0, 1), mat: water.material as THREE.MeshBasicMaterial, base: 0, night: true, flicker: false })
      glow(0xa8e8ff, 2.2, 0.25, 30, true, false, 24)
      break
    }
    case 'watchtower': {
      const towerH = 13
      const base = mesh(new THREE.CylinderGeometry(3.4, 4, towerH, 9, 1, true), stoneTwoSided)
      onGround(g, p, base, 0, 0, towerH / 2 - 0.5)
      // broken top: a ring of uneven blocks
      for (let i = 0; i < 9; i++) {
        if (r() < 0.35) continue
        const a = (i / 9) * Math.PI * 2
        const bh = 0.6 + r() * 1.8
        g.add(mesh(new THREE.BoxGeometry(1.8, bh, 1.2), darkStone, Math.cos(a) * 3.3, towerH - 0.5 + bh / 2, Math.sin(a) * 3.3))
      }
      const door = mesh(new THREE.BoxGeometry(1.6, 2.6, 1), new THREE.MeshLambertMaterial({ color: 0x2a2420 }))
      onGround(g, p, door, 0, 3.8, 1.3)
      // rubble and a fallen wall
      for (let i = 0; i < 14; i++) {
        const a = r() * Math.PI * 2, d = 5 + r() * 9
        onGround(g, p, mesh(new THREE.DodecahedronGeometry(0.4 + r() * 0.7, 0), darkStone), Math.cos(a) * d, Math.sin(a) * d, 0.2)
      }
      const wall = mesh(new THREE.BoxGeometry(8, 2.4, 0.9), stone)
      wall.rotation.y = 0.6
      onGround(g, p, wall, -9, -4, 1)
      // graves where the skeletons sleep
      for (let i = 0; i < 6; i++) {
        const a = 2.2 + i * 0.35, d = 12 + (i % 2) * 2
        const gs = mesh(new THREE.BoxGeometry(0.9, 1.3, 0.25), darkStone)
        gs.rotation.y = -a
        gs.rotation.z = (r() - 0.5) * 0.3
        onGround(g, p, gs, Math.cos(a) * d, Math.sin(a) * d, 0.5)
      }
      glow(0x9fffb0, towerH + 1.5, 0.3, 0, true, true, 40)
      break
    }
    case 'heartwood': {
      const trunk = mesh(new THREE.CylinderGeometry(2.2, 3.6, 16, 9), new THREE.MeshLambertMaterial({ color: 0x5c3f28, flatShading: true }), 0, 8, 0)
      g.add(trunk)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        const root = mesh(new THREE.ConeGeometry(1.1, 6, 5), wood)
        root.rotation.z = Math.PI / 2.6
        root.rotation.y = -a
        onGround(g, p, root, Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0.6)
      }
      const crown = [[0, 20, 0, 8], [5, 17, 2, 5.5], [-5, 18, -2, 6], [1, 17, -5, 5], [-2, 16, 5, 5]]
      for (const [x, y, z, s] of crown) g.add(mesh(new THREE.IcosahedronGeometry(s, 0), new THREE.MeshLambertMaterial({ color: 0x3f7a3a, flatShading: true }), x, y, z))
      // glowing runes on the bark
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.2), new THREE.MeshBasicMaterial({ color: 0xffd27a, side: THREE.DoubleSide }))
        rune.position.set(Math.cos(a) * 2.95, 3 + (i % 2), Math.sin(a) * 2.95)
        rune.lookAt(Math.cos(a) * 10, rune.position.y, Math.sin(a) * 10)
        g.add(rune)
      }
      glow(0xffd27a, 3.5, 0.01, 12, true, false, 18)
      break
    }
    case 'temple': {
      const plat = mesh(new THREE.BoxGeometry(16, 1, 12), mossy, 0, -0.3, 0)
      plat.rotation.y = 0.2
      g.add(plat)
      for (let i = 0; i < 8; i++) {
        const x = (i % 4) * 4.6 - 6.9, z = i < 4 ? -4.5 : 4.5
        const h = 3 + r() * 5
        const col = mesh(new THREE.CylinderGeometry(0.6, 0.7, h, 8), stone)
        col.position.set(x, h / 2 - 0.4, z)
        col.rotation.z = (r() - 0.5) * 0.25
        col.rotation.x = (r() - 0.5) * 0.2
        g.add(col)
      }
      const roof = mesh(new THREE.BoxGeometry(9, 0.8, 4), darkStone, -1, 7.2, -4.5)
      roof.rotation.z = 0.12
      g.add(roof)
      const idol = mesh(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshLambertMaterial({ color: 0x4a9a8a, flatShading: true }), 0, 1.8, 0)
      g.add(idol)
      glow(0x5ff0d0, 1.8, 0.01, 14, true, false, 20)
      break
    }
    case 'altar': {
      const slab = mesh(new THREE.CylinderGeometry(3, 3.6, 1.2, 8), darkStone, 0, 0.4, 0)
      g.add(slab)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        g.add(mesh(new THREE.BoxGeometry(0.8, 4, 0.8), stone, Math.cos(a) * 4.5, 2, Math.sin(a) * 4.5))
      }
      const bowl = mesh(new THREE.CylinderGeometry(1.4, 0.8, 1, 8), stone, 0, 1.5, 0)
      g.add(bowl)
      const flame = glow(0xff8a3a, 2.8, 0.9, 60, false, true, 60)
      flame.scale.y = 1.8
      break
    }
    case 'cove': {
      // a wrecked hull, tipped on its side
      const hull = new THREE.Group()
      const hullMat = new THREE.MeshLambertMaterial({ color: 0x6a4a30, flatShading: true, side: THREE.DoubleSide })
      // the lower half of a stretched sphere makes the hull; ribs stick out where planks are gone
      const shell = mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 1.4, Math.PI / 2, Math.PI / 2), hullMat)
      shell.scale.set(2.4, 1.8, 7)
      shell.position.y = 1.6
      hull.add(shell)
      for (let i = 0; i < 6; i++) {
        const rib = mesh(new THREE.TorusGeometry(2.1 - Math.abs(i - 2.5) * 0.22, 0.12, 4, 10, Math.PI), wood)
        rib.rotation.z = Math.PI
        rib.position.set(0, 1.6, -4.5 + i * 1.8)
        hull.add(rib)
      }
      const mast = mesh(new THREE.CylinderGeometry(0.2, 0.25, 9, 6), wood, 0, 4.5, 1)
      mast.rotation.z = 0.35
      hull.add(mast)
      hull.rotation.set(0, 0.8, 0.55)
      onGround(g, p, hull, 0, 0, 0.8)
      // lighthouse on the dunes behind
      const lh = new THREE.Group()
      lh.add(mesh(new THREE.CylinderGeometry(1.4, 2.1, 12, 10), new THREE.MeshLambertMaterial({ color: 0xf2ece0, flatShading: true }), 0, 6, 0))
      for (let i = 0; i < 2; i++) lh.add(mesh(new THREE.CylinderGeometry(1.55 + i * 0.25, 1.6 + i * 0.25, 1.2, 10), new THREE.MeshLambertMaterial({ color: 0xc0463a, flatShading: true }), 0, 3.5 + i * 4.2, 0))
      lh.add(mesh(new THREE.ConeGeometry(1.7, 2, 10), new THREE.MeshLambertMaterial({ color: 0xc0463a, flatShading: true }), 0, 14.4, 0))
      const lx = Math.sign(-p.x) * 12, lz = Math.sign(-p.z) * 12
      onGround(g, p, lh, lx, lz)
      const lamp = glow(0xfff1b0, 12.8, 0.7, 40, true, false, 50)
      lamp.position.set(lx, lh.position.y + 12.8, lz)
      glows[glows.length - 1].light.position.copy(lamp.position)
      // barrels and crates on the sand
      for (let i = 0; i < 5; i++) {
        const b = mesh(i % 2 ? new THREE.CylinderGeometry(0.45, 0.45, 1, 8) : new THREE.BoxGeometry(0.9, 0.9, 0.9), wood)
        b.rotation.set(r(), r(), r() * 0.4)
        onGround(g, p, b, -4 + r() * 8, 4 + r() * 4, 0.4)
      }
      break
    }
  }
  return g
}

const STORE = 'wildmere.found.v1'

export function createPlaces(scene: THREE.Scene) {
  const glows: Glow[] = []
  for (const p of places) scene.add(buildPlace(p, glows))
  const found = new Set<string>(JSON.parse(localStorage.getItem(STORE) ?? '[]'))
  let onFound: (p: Place) => void = () => {}
  /** The cave opens once every one of the six is found. */
  const unlocked = () => places.every((p) => found.has(p.id))
  const sixFound = () => places.filter((p) => found.has(p.id)).length

  function update(px: number, pz: number, night: number, elapsed: number) {
    for (const g of glows) {
      const on = g.night ? night : 1
      const fl = g.flicker ? 0.75 + 0.25 * Math.sin(elapsed * 13) * Math.sin(elapsed * 7.3) : 1
      g.light.intensity = g.base * Math.max(on, g.night ? 0 : 1) * fl
      g.mat.opacity = g.night ? 0.25 + 0.7 * night : 0.85 * fl
    }
    for (const p of places) {
      if (found.has(p.id)) continue
      if (Math.hypot(px - p.x, pz - p.z) < p.range) markFound(p.id)
    }
    if (unlocked() && !found.has(CAVE.id) && Math.hypot(px - CAVE.x, pz - CAVE.z) < CAVE.range) markFound(CAVE.id)
  }

  function markFound(id: string) {
    if (found.has(id)) return
    found.add(id)
    localStorage.setItem(STORE, JSON.stringify([...found]))
    onFound(id === CAVE.id ? CAVE : places.find((p) => p.id === id)!)
  }

  return {
    update,
    found,
    markFound,
    unlocked,
    sixFound,
    set onFound(f: (p: Place) => void) { onFound = f },
    reset() { found.clear(); localStorage.removeItem(STORE) },
  }
}
