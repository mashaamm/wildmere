// Sky dome, sun, moon, stars, fireflies and the colours of each hour.
import * as THREE from 'three'
import { mulberry32 } from './noise'
import { heightAt, biomeAt, HALF } from './terrain'

type Key = { t: number; top: number; horizon: number; sun: number; sunI: number; hemi: number; ground: number; hemiI: number; fog: number }

// t: 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset
const KEYS: Key[] = [
  { t: 0.0, top: 0x0f1a3c, horizon: 0x2a3a62, sun: 0xa8bce8, sunI: 0.9, hemi: 0x7484b8, ground: 0x2a2a3e, hemiI: 1.0, fog: 0x2a3a62 },
  { t: 0.2, top: 0x1a2550, horizon: 0x4a4a70, sun: 0xa8bce8, sunI: 0.7, hemi: 0x7078a8, ground: 0x2a2630, hemiI: 0.95, fog: 0x3c4062 },
  { t: 0.26, top: 0x5a78b0, horizon: 0xf2a86a, sun: 0xffa060, sunI: 1.4, hemi: 0xf6d8c0, ground: 0x5a4a3a, hemiI: 1.0, fog: 0xe8b890 },
  { t: 0.34, top: 0x6aa0d8, horizon: 0xf2dcbc, sun: 0xffdcaa, sunI: 2.2, hemi: 0xfdf2e2, ground: 0x6b6440, hemiI: 1.45, fog: 0xead8bf },
  { t: 0.5, top: 0x5f9fe0, horizon: 0xe6e2d0, sun: 0xfff0d8, sunI: 2.5, hemi: 0xfdf6ea, ground: 0x6b6440, hemiI: 1.55, fog: 0xdcdccc },
  { t: 0.66, top: 0x6aa0d8, horizon: 0xf2dcbc, sun: 0xffdcaa, sunI: 2.2, hemi: 0xfdf2e2, ground: 0x6b6440, hemiI: 1.45, fog: 0xead8bf },
  { t: 0.74, top: 0x5a6aa8, horizon: 0xf09060, sun: 0xff8a50, sunI: 1.4, hemi: 0xf0c8b0, ground: 0x5a4030, hemiI: 1.0, fog: 0xe09a78 },
  { t: 0.8, top: 0x1a2550, horizon: 0x4a3a60, sun: 0xa8bce8, sunI: 0.7, hemi: 0x7078a8, ground: 0x2a2630, hemiI: 0.95, fog: 0x3c4062 },
  { t: 1.0, top: 0x0f1a3c, horizon: 0x2a3a62, sun: 0xa8bce8, sunI: 0.9, hemi: 0x7484b8, ground: 0x2a2a3e, hemiI: 1.0, fog: 0x2a3a62 },
]

const ca = new THREE.Color(), cb = new THREE.Color()
function mixHex(a: number, b: number, t: number, out: THREE.Color) {
  return out.copy(ca.setHex(a)).lerp(cb.setHex(b), t)
}

/** A soft round dot, so points look like glowing specks instead of squares. */
function glowDot() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.8)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

export function createSky(scene: THREE.Scene) {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() },
    uNight: { value: 0 },
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 16),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uSunDir, uSunColor; uniform float uNight;
        varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(smoothstep(-0.05, 0.6, h), 0.8));
          float s = max(dot(normalize(vDir), uSunDir), 0.0);
          col += uSunColor * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.25) * (1.0 - uNight);
          vec3 moonDir = -uSunDir;
          float m = max(dot(normalize(vDir), moonDir), 0.0);
          col += vec3(0.9, 0.92, 1.0) * (smoothstep(0.9993, 0.9996, m) * 0.9 + pow(m, 40.0) * 0.08) * uNight;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  )
  dome.renderOrder = -1
  dome.frustumCulled = false
  scene.add(dome)

  // stars
  const rand = mulberry32(99)
  const sp: number[] = []
  for (let i = 0; i < 1600; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2
    const r = Math.sqrt(1 - u * u)
    const y = Math.abs(u)
    sp.push(Math.cos(a) * r * 1300, y * 1300, Math.sin(a) * r * 1300)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3))
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })
  const stars = new THREE.Points(starGeo, starMat)
  stars.frustumCulled = false
  scene.add(stars)

  // fireflies: in the forest and swamp, glowing only at night
  const ff: number[] = []
  const fr = mulberry32(12)
  while (ff.length < 900 * 3) {
    const x = (fr() * 2 - 1) * (HALF - 40), z = (fr() * 2 - 1) * (HALF - 40)
    const b = biomeAt(x, z)
    if (b !== 'forest' && b !== 'swamp' && b !== 'meadow') continue
    if (b === 'meadow' && fr() < 0.7) continue
    ff.push(x, heightAt(x, z) + 0.6 + fr() * 2.2, z)
  }
  const ffGeo = new THREE.BufferGeometry()
  ffGeo.setAttribute('position', new THREE.Float32BufferAttribute(ff, 3))
  const ffBase = Float32Array.from(ff)
  const ffMat = new THREE.PointsMaterial({ map: glowDot(), color: 0xd8ff7a, size: 0.9, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  const fireflies = new THREE.Points(ffGeo, ffMat)
  fireflies.frustumCulled = false
  scene.add(fireflies)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.5)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(0xffffff, 2.3)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera
  sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 400
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.04
  scene.add(sun, sun.target)

  const fog = new THREE.Fog(0xead8bf, 90, 620)
  scene.fog = fog

  const state = { time: 0.3, night: 0 }
  const sunDir = new THREE.Vector3()
  const tmp = new THREE.Color()

  function update(time: number, focus: THREE.Vector3, elapsed: number) {
    state.time = ((time % 1) + 1) % 1
    const t = state.time
    let i = 0
    while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++
    const a = KEYS[i], b = KEYS[i + 1]
    const f = THREE.MathUtils.smoothstep(t, a.t, b.t)
    // sun goes round: east at sunrise, overhead at noon
    const ang = (t - 0.25) * Math.PI * 2
    sunDir.set(Math.cos(ang) * 0.8, Math.sin(ang), 0.35).normalize()
    const night = 1 - THREE.MathUtils.smoothstep(sunDir.y, -0.12, 0.1)
    state.night = night

    uniforms.uTop.value.copy(mixHex(a.top, b.top, f, tmp))
    uniforms.uHorizon.value.copy(mixHex(a.horizon, b.horizon, f, tmp))
    uniforms.uSunDir.value.copy(sunDir)
    uniforms.uSunColor.value.copy(mixHex(a.sun, b.sun, f, tmp))
    uniforms.uNight.value = night
    fog.color.copy(mixHex(a.fog, b.fog, f, tmp))
    hemi.color.copy(mixHex(a.hemi, b.hemi, f, tmp))
    hemi.groundColor.copy(mixHex(a.ground, b.ground, f, tmp))
    hemi.intensity = THREE.MathUtils.lerp(a.hemiI, b.hemiI, f)
    sun.color.copy(mixHex(a.sun, b.sun, f, tmp))
    sun.intensity = THREE.MathUtils.lerp(a.sunI, b.sunI, f)
    // at night the moon lights the land from the opposite side
    const lightDir = night > 0.5 ? sunDir.clone().negate() : sunDir
    if (lightDir.y < 0.15) lightDir.y = 0.15
    sun.position.copy(focus).addScaledVector(lightDir.normalize(), 200)
    sun.target.position.copy(focus)

    dome.position.copy(focus)
    stars.position.copy(focus)
    starMat.opacity = night * 0.95
    ffMat.opacity = night
    if (night > 0.01) {
      const p = ffGeo.attributes.position as THREE.BufferAttribute
      for (let k = 0; k < p.count; k++) {
        const ph = k * 1.37
        p.setXYZ(k, ffBase[k * 3] + Math.sin(elapsed * 0.6 + ph) * 1.2, ffBase[k * 3 + 1] + Math.sin(elapsed * 1.1 + ph * 2) * 0.4, ffBase[k * 3 + 2] + Math.cos(elapsed * 0.5 + ph) * 1.2)
      }
      p.needsUpdate = true
    }
    // a storm: grey low cloud, dim light; lightning lights everything for a moment
    if (storm > 0.001 || flash > 0.001) {
      const grey = tmp.setHex(0x4c535c)
      uniforms.uTop.value.lerp(tmp.setHex(0x3a4048), storm * 0.9)
      uniforms.uHorizon.value.lerp(grey.setHex(0x5a6068), storm * 0.85)
      fog.color.lerp(tmp.setHex(0x565d66), storm * 0.85)
      hemi.intensity *= 1 - storm * 0.45
      sun.intensity *= 1 - storm * 0.8
      uniforms.uSunColor.value.multiplyScalar(1 - storm * 0.9)
      hemi.intensity += flash * 3
      fog.color.lerp(tmp.setHex(0xdde6ff), flash * 0.5)
      uniforms.uHorizon.value.lerp(tmp.setHex(0xdde6ff), flash * 0.6)
      starMat.opacity *= 1 - storm
    }
    return { sunDir, night, sunColor: sun.color, horizon: uniforms.uHorizon.value, light: (1 - night * 0.6) * (1 - storm * 0.45) }
  }

  let storm = 0, flash = 0
  return {
    update, state, sun, hemi,
    /** How stormy the sky is (0 to 1), and the brightness of a lightning flash (fades by itself in main). */
    setStorm(s: number, f: number) { storm = s; flash = f },
  }
}
