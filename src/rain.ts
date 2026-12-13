// Rain for the storm: streaks falling in a box that travels with the camera.
import * as THREE from 'three'

export function createRain(scene: THREE.Scene) {
  const N = 1400, BOX = 44, TALL = 30
  const pos = new Float32Array(N * 6)
  const seeds: { x: number; y: number; z: number; v: number }[] = []
  for (let i = 0; i < N; i++) seeds.push({ x: (Math.random() - 0.5) * BOX, y: Math.random() * TALL, z: (Math.random() - 0.5) * BOX, v: 22 + Math.random() * 10 })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const mat = new THREE.LineBasicMaterial({ color: 0xc8d4e0, transparent: true, opacity: 0, depthWrite: false })
  const lines = new THREE.LineSegments(geo, mat)
  lines.frustumCulled = false
  lines.visible = false
  scene.add(lines)

  function update(dt: number, level: number, camera: THREE.Camera) {
    lines.visible = level > 0.01
    if (!lines.visible) return
    mat.opacity = 0.5 * level
    const c = camera.position
    const p = geo.attributes.position as THREE.BufferAttribute
    const n = Math.floor(N * level)
    for (let i = 0; i < N; i++) {
      const s = seeds[i]
      s.y -= s.v * dt
      if (s.y < 0) s.y += TALL
      // wind blows the drops a little sideways
      const x = c.x + s.x + (TALL - s.y) * 0.12, y = c.y - TALL / 2 + s.y, z = c.z + s.z
      if (i >= n) { p.setXYZ(i * 2, 0, -999, 0); p.setXYZ(i * 2 + 1, 0, -999, 0); continue }
      p.setXYZ(i * 2, x, y, z)
      p.setXYZ(i * 2 + 1, x + 0.12, y - 1.1, z)
    }
    p.needsUpdate = true
  }

  return { update }
}
