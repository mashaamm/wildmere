// The visible island: terrain, sea, and everything that grows on it.
import * as THREE from 'three'
import { N, CELL, HALF, heights, heightAt, slopeAt, biomeAt, places, swampWeight, type Biome } from './terrain'
import { mulberry32 } from './noise'

const BIOME_COLOR: Record<Biome, number> = {
  sea: 0xc9b98a,
  sand: 0xe6cf98,
  meadow: 0x8fb04a,
  forest: 0x5d8a3a,
  swamp: 0x6b7340,
  rock: 0x8d8478,
  snow: 0xf4f1ea,
}

export function buildTerrain() {
  const tris = N * N * 2
  const pos = new Float32Array(tris * 9)
  const col = new Float32Array(tris * 9)
  const rand = mulberry32(5)
  const c = new THREE.Color()
  const tmp = new THREE.Color()
  let k = 0
  const V = (i: number, j: number) => [-HALF + i * CELL, heights[j * (N + 1) + i], -HALF + j * CELL] as const
  const pushTri = (a: readonly number[], b: readonly number[], d: readonly number[]) => {
    const cx = (a[0] + b[0] + d[0]) / 3, cy = (a[1] + b[1] + d[1]) / 3, cz = (a[2] + b[2] + d[2]) / 3
    let biome = biomeAt(cx, cz, cy, slopeAt(cx, cz))
    if (biome === 'sea' && cy > -1.5) biome = 'sand'
    c.setHex(BIOME_COLOR[biome])
    // blend sand into grass and grass into rock so the edges are soft
    if (biome === 'meadow' || biome === 'forest') {
      const dry = THREE.MathUtils.smoothstep(cy, 1.9, 3.2)
      c.lerp(tmp.setHex(BIOME_COLOR.sand), 1 - dry)
      if (cy > 30) c.lerp(tmp.setHex(BIOME_COLOR.rock), THREE.MathUtils.smoothstep(cy, 30, 46) * 0.7)
    }
    if (biome === 'rock' && cy > 52) c.lerp(tmp.setHex(BIOME_COLOR.snow), THREE.MathUtils.smoothstep(cy, 52, 66) * 0.6)
    if (cy < -0.5) c.lerp(tmp.setHex(0x9a8a62), THREE.MathUtils.smoothstep(-cy, 0.5, 6))
    const j = (rand() - 0.5) * 0.07
    c.offsetHSL(j * 0.3, 0, j)
    for (const v of [a, b, d]) {
      pos.set(v, k)
      col.set([c.r, c.g, c.b], k)
      k += 3
    }
  }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const v00 = V(i, j), v10 = V(i + 1, j), v01 = V(i, j + 1), v11 = V(i + 1, j + 1)
      pushTri(v00, v01, v10)
      pushTri(v10, v01, v11)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  mesh.receiveShadow = true
  mesh.name = 'terrain'
  return mesh
}

// ---- sea ------------------------------------------------------------------

export function buildSea() {
  const S = 2400, SEG = 300
  const geo = new THREE.PlaneGeometry(S, S, SEG, SEG)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position as THREE.BufferAttribute
  const depth = new Float32Array(p.count)
  const swamp = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const inside = Math.abs(x) < HALF && Math.abs(z) < HALF
    depth[i] = inside ? -heightAt(x, z) : 30
    swamp[i] = inside ? swampWeight(x, z) : 0
  }
  geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1))
  geo.setAttribute('swamp', new THREE.BufferAttribute(swamp, 1))
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2) },
    uSunColor: { value: new THREE.Color(0xffe2b5) },
    uSky: { value: new THREE.Color(0xbcd6e8) },
    uDeep: { value: new THREE.Color(0x1f5d7a) },
    uShallow: { value: new THREE.Color(0x4fc0b8) },
    uLight: { value: 1 },
    fogColor: { value: new THREE.Color() },
    fogNear: { value: 1 },
    fogFar: { value: 1000 },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    fog: true,
    vertexShader: /* glsl */ `
      attribute float depth;
      attribute float swamp;
      uniform float uTime;
      varying float vDepth;
      varying float vSwamp;
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.05 + uTime * 0.9) * 0.18 + sin(p.z * 0.07 + uTime * 1.3) * 0.14;
        p.y += w * clamp(depth / 4.0, 0.0, 1.0);
        vDepth = depth;
        vSwamp = swamp;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir, uSunColor, uSky, uDeep, uShallow;
      uniform float uLight;
      varying float vDepth;
      varying float vSwamp;
      varying vec3 vWorld;
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        if (vDepth < -0.4) discard;
        vec2 uv = vWorld.xz;
        // small moving ripples make a fake normal for the sun glint
        float n1 = vnoise(uv * 0.35 + vec2(uTime * 0.25, uTime * 0.1));
        float n2 = vnoise(uv * 0.6 - vec2(uTime * 0.15, uTime * 0.3));
        vec3 nrm = normalize(vec3((n1 - 0.5) * 0.5, 1.0, (n2 - 0.5) * 0.5));
        vec3 view = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(view, nrm), 0.0), 3.0);
        float d = clamp(vDepth / 9.0, 0.0, 1.0);
        vec3 shallow = mix(uShallow, vec3(0.33, 0.38, 0.18), vSwamp);
        vec3 col = mix(shallow, uDeep, d);
        col = mix(col, uSky, fres * 0.55) * uLight;
        vec3 h = normalize(uSunDir + view);
        float spec = pow(max(dot(nrm, h), 0.0), 120.0) * step(0.0, uSunDir.y);
        col += uSunColor * spec * 1.4;
        // shore foam: a band that breathes in and out with the waves
        float band = 0.5 + 0.5 * sin(vDepth * 3.0 - uTime * 1.6 + vnoise(uv * 0.2) * 4.0);
        float foam = (1.0 - smoothstep(0.0, 1.1, vDepth)) * smoothstep(0.35, 0.9, band + vnoise(uv * 1.3) * 0.4);
        foam *= 1.0 - vSwamp;
        col = mix(col, vec3(0.97) * uLight, foam * 0.85);
        float alpha = mix(0.55, 0.94, smoothstep(0.0, 3.0, vDepth));
        alpha = max(alpha, foam);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.y = 0
  mesh.name = 'sea'
  return { mesh, uniforms }
}

// ---- plants and rocks -------------------------------------------------------

type Spot = { x: number; z: number; y: number; s: number; r: number }

function nearPlace(x: number, z: number, pad: number) {
  for (const p of places) if (Math.hypot(x - p.x, z - p.z) < (p.flatten || p.range) + pad) return true
  return false
}

function scatter(count: number, seed: number, accept: (x: number, z: number, y: number, b: Biome, r: () => number) => boolean, scale: [number, number]) {
  const rand = mulberry32(seed)
  const out: Spot[] = []
  let tries = 0
  while (out.length < count && tries < count * 40) {
    tries++
    const x = (rand() * 2 - 1) * (HALF - 20)
    const z = (rand() * 2 - 1) * (HALF - 20)
    const y = heightAt(x, z)
    if (y < 0.4) continue
    const b = biomeAt(x, z, y)
    if (!accept(x, z, y, b, rand)) continue
    out.push({ x, z, y, s: scale[0] + rand() * (scale[1] - scale[0]), r: rand() * Math.PI * 2 })
  }
  return out
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, spots: Spot[], opts: { shadow?: boolean; yOff?: number; tilt?: number } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3()
  spots.forEach((sp, i) => {
    e.set((Math.sin(sp.r * 3) * (opts.tilt ?? 0)), sp.r, Math.cos(sp.r * 5) * (opts.tilt ?? 0))
    q.setFromEuler(e)
    s.setScalar(sp.s)
    p.set(sp.x, sp.y + (opts.yOff ?? 0) * sp.s, sp.z)
    mesh.setMatrixAt(i, m.compose(p, q, s))
  })
  mesh.castShadow = !!opts.shadow
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}

function merge(parts: { geo: THREE.BufferGeometry; color: number; y?: number }[]) {
  // merges simple parts into one geometry with vertex colours
  const geos = parts.map(({ geo, color, y }) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    if (y) g.translate(0, y, 0)
    const n = g.attributes.position.count
    const cc = new Float32Array(n * 3)
    const c = new THREE.Color(color)
    for (let i = 0; i < n; i++) cc.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3))
    g.deleteAttribute('uv')
    return g
  })
  let total = 0
  for (const g of geos) total += g.attributes.position.count
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3)
  let o = 0
  for (const g of geos) {
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    col.set(g.attributes.color.array as Float32Array, o * 3)
    o += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.computeVertexNormals()
  return out
}

/** Wind sway for plants: bends vertices by their height. */
export const windUniforms = { uTime: { value: 0 } }
function windy(mat: THREE.MeshLambertMaterial, strength: number) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniforms.uTime
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec3 ip = instanceMatrix[3].xyz;
       #else
         vec3 ip = vec3(0.0);
       #endif
       float sway = sin(uTime * 1.7 + ip.x * 0.08 + ip.z * 0.06) + 0.4 * sin(uTime * 3.1 + ip.x * 0.3);
       transformed.x += sway * ${strength.toFixed(3)} * max(position.y, 0.0);
       transformed.z += sway * ${(strength * 0.6).toFixed(3)} * max(position.y, 0.0);`,
    )
  }
  return mat
}

export function buildPlants() {
  const group = new THREE.Group()
  group.name = 'plants'
  const flat = (color = 0xffffff) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color })

  // pine: trunk and three cones
  const pine = merge([
    { geo: new THREE.CylinderGeometry(0.25, 0.4, 2.4, 5), color: 0x6b4a2f, y: 1.2 },
    { geo: new THREE.ConeGeometry(2.6, 3.6, 7), color: 0x2f6b3f, y: 3.6 },
    { geo: new THREE.ConeGeometry(2.0, 3.0, 7), color: 0x3a7a46, y: 5.3 },
    { geo: new THREE.ConeGeometry(1.3, 2.4, 7), color: 0x4a8a50, y: 6.9 },
  ])
  // round tree: trunk and two blobs
  const oak = merge([
    { geo: new THREE.CylinderGeometry(0.3, 0.5, 3, 6), color: 0x7a5535, y: 1.5 },
    { geo: new THREE.IcosahedronGeometry(2.6, 0), color: 0x6f9a3a, y: 4.6 },
    { geo: new THREE.IcosahedronGeometry(1.8, 0), color: 0x86ad45, y: 6.0 },
  ])
  const deadTree = merge([
    { geo: new THREE.CylinderGeometry(0.15, 0.35, 4, 5), color: 0x5a5040, y: 2 },
    { geo: new THREE.IcosahedronGeometry(1.4, 0), color: 0x5f6a38, y: 4.2 },
  ])
  const bush = merge([{ geo: new THREE.IcosahedronGeometry(1, 0), color: 0x5f8f3a, y: 0.6 }])
  const rock = new THREE.DodecahedronGeometry(1, 0)
  const grassGeo = (() => {
    const g = new THREE.BufferGeometry()
    const v: number[] = []
    // five thin blades leaning outwards, each with a front and a back face
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + b * 0.7
      const ox = Math.cos(a) * 0.12, oz = Math.sin(a) * 0.12
      const px = -Math.sin(a) * 0.07, pz = Math.cos(a) * 0.07
      const h = 0.45 + (b % 3) * 0.12
      const tx = ox * 2.2, tz = oz * 2.2
      v.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, tx, h, tz)
      v.push(ox + px, 0, oz + pz, ox - px, 0, oz - pz, tx, h, tz)
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.computeVertexNormals()
    // point all normals up so grass is lit like the ground under it
    const n = g.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0)
    return g
  })()
  const flowerGeo = merge([
    { geo: new THREE.CylinderGeometry(0.03, 0.03, 0.5, 3), color: 0x4f7a2a, y: 0.25 },
    { geo: new THREE.OctahedronGeometry(0.16, 0), color: 0xffffff, y: 0.55 },
  ])

  const pines = scatter(2600, 1, (x, z, y, b, r) => !nearPlace(x, z, 4) && ((b === 'forest' && y > 14 && r() < 0.8) || (b === 'rock' && y < 52 && r() < 0.25) || (b === 'meadow' && y > 26 && r() < 0.05)), [0.8, 1.5])
  const oaks = scatter(1700, 2, (x, z, y, b, r) => !nearPlace(x, z, 4) && ((b === 'forest' && y <= 22 && r() < 0.85) || (b === 'meadow' && r() < 0.05)), [0.8, 1.4])
  const deads = scatter(260, 3, (x, z, _y, b) => !nearPlace(x, z, 2) && b === 'swamp', [0.8, 1.3])
  const bushes = scatter(1800, 4, (x, z, _y, b) => !nearPlace(x, z, 0) && (b === 'forest' || b === 'meadow' || b === 'swamp'), [0.5, 1.2])
  const rocks = scatter(900, 5, (x, z, _y, b, r) => !nearPlace(x, z, 0) && (b === 'rock' || b === 'snow' || (b === 'sand' && r() < 0.3) || r() < 0.08), [0.4, 2.2])
  const grass = scatter(45000, 6, (x, z, _y, b) => !nearPlace(x, z, -6) && (b === 'meadow' || b === 'forest' || b === 'swamp'), [0.7, 1.5])
  const flowers = scatter(5000, 7, (_x, _z, _y, b) => b === 'meadow', [0.8, 1.3])

  group.add(instanced(pine, windy(flat(), 0.012), pines, { shadow: true }))
  group.add(instanced(oak, windy(flat(), 0.01), oaks, { shadow: true }))
  group.add(instanced(deadTree, flat(), deads, { shadow: true, tilt: 0.12 }))
  group.add(instanced(bush, windy(flat(), 0.03), bushes, { shadow: true }))
  group.add(instanced(rock, new THREE.MeshLambertMaterial({ color: 0x9a9184, flatShading: true }), rocks, { shadow: true, yOff: 0.2, tilt: 0.5 }))

  const grassMat = windy(new THREE.MeshLambertMaterial({ color: 0xffffff }), 0.12)
  const gm = instanced(grassGeo, grassMat, grass)
  // tint each tuft a little
  const gc = new THREE.Color()
  const gr = mulberry32(8)
  grass.forEach((s, i) => {
    const b = biomeAt(s.x, s.z, s.y)
    gc.setHex(b === 'forest' ? 0x7fae48 : b === 'swamp' ? 0x8a9048 : 0xb2d066).offsetHSL((gr() - 0.5) * 0.04, 0, (gr() - 0.5) * 0.1)
    gm.setColorAt(i, gc)
  })
  group.add(gm)

  const fm = instanced(flowerGeo, windy(flat(), 0.08), flowers)
  const petals = [0xf2d24b, 0xf5f0e6, 0xd96aa0, 0x8f7ae0, 0xf08a4b]
  flowers.forEach((_s, i) => fm.setColorAt(i, gc.setHex(petals[i % petals.length])))
  group.add(fm)

  return { group, treeSpots: [...pines, ...oaks] }
}
