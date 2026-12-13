// The painted map: drawn once from the same terrain numbers as the 3D island,
// then covered with parchment where you have not walked yet.
import { HALF, SIZE, heightAt, biomeAt, places, CAVE, type Biome, type Place } from './terrain'
import { mulberry32 } from './noise'
import type { Pin } from './travel'

const PX = 512
const FOG = 128
const PAINT: Record<Biome, [number, number, number]> = {
  sea: [70, 140, 170],
  sand: [232, 212, 160],
  meadow: [160, 186, 96],
  forest: [92, 136, 72],
  swamp: [118, 124, 78],
  rock: [160, 150, 136],
  snow: [246, 244, 238],
}
const PARCHMENT = 'rgb(226, 208, 170)'

const toPx = (w: number) => ((w + HALF) / SIZE) * PX

function paintBase() {
  const c = document.createElement('canvas')
  c.width = c.height = PX
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(PX, PX)
  const m = SIZE / PX
  for (let j = 0; j < PX; j++)
    for (let i = 0; i < PX; i++) {
      const x = -HALF + (i + 0.5) * m, z = -HALF + (j + 0.5) * m
      const h = heightAt(x, z)
      const b = biomeAt(x, z, h)
      let [r, g, bl] = PAINT[b]
      if (b === 'sea') {
        const d = Math.min(-h / 20, 1)
        r = 120 - d * 60; g = 196 - d * 70; bl = 200 - d * 40
      } else {
        // hill shading from the north west, like an old atlas
        const shade = (heightAt(x - 2, z - 2) - heightAt(x + 2, z + 2)) * 0.9
        const k = 1 + Math.max(-0.35, Math.min(0.35, shade * 0.12))
        r *= k; g *= k; bl *= k
        // faint contour lines every 15 m
        if (h > 3 && Math.abs(((h % 15) + 15) % 15) < 0.7) { r *= 0.88; g *= 0.88; bl *= 0.88 }
      }
      const o = (j * PX + i) * 4
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = bl; img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  return c
}

export function createMap() {
  const base = paintBase()
  const fogData = new Uint8ClampedArray(FOG * FOG * 4)
  const fog = document.createElement('canvas')
  fog.width = fog.height = FOG
  const fctx = fog.getContext('2d')!
  const fimg = fctx.createImageData(FOG, FOG)
  const explored = new Uint8Array(FOG * FOG)
  const saved = localStorage.getItem('wildmere.explored.v1')
  if (saved) {
    try { const bin = atob(saved); for (let i = 0; i < Math.min(bin.length, explored.length); i++) explored[i] = bin.charCodeAt(i) } catch { /* start fresh */ }
  }
  let fogDirty = true
  let lastSave = 0

  // each unfound place shows as a "rumour" circle somewhere around it
  const rumours = [...places, CAVE].map((p) => {
    const r = mulberry32(p.id.charCodeAt(0) * 97 + p.id.length)
    const a = r() * Math.PI * 2, d = 20 + r() * 35
    return { id: p.id, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 75 }
  })

  function reveal(x: number, z: number, radius = 55) {
    const cx = ((x + HALF) / SIZE) * FOG, cz = ((z + HALF) / SIZE) * FOG
    const rr = (radius / SIZE) * FOG
    for (let j = Math.floor(cz - rr); j <= cz + rr; j++)
      for (let i = Math.floor(cx - rr); i <= cx + rr; i++) {
        if (i < 0 || j < 0 || i >= FOG || j >= FOG) continue
        const d = Math.hypot(i - cx, j - cz) / rr
        if (d > 1) continue
        const v = Math.round(255 * Math.min(1, (1 - d) * 2))
        if (v > explored[j * FOG + i]) { explored[j * FOG + i] = v; fogDirty = true }
      }
  }

  function updateFog() {
    if (!fogDirty) return
    fogDirty = false
    for (let i = 0; i < FOG * FOG; i++) {
      fimg.data[i * 4] = 226; fimg.data[i * 4 + 1] = 208; fimg.data[i * 4 + 2] = 170
      fimg.data[i * 4 + 3] = Math.round(205 * (1 - explored[i] / 255)) // the island stays faintly visible under the parchment
    }
    fogData.set(fimg.data)
    fctx.putImageData(fimg, 0, 0)
  }

  function save(now: number) {
    if (now - lastSave < 3) return
    lastSave = now
    let s = ''
    for (let i = 0; i < explored.length; i++) s += String.fromCharCode(explored[i])
    localStorage.setItem('wildmere.explored.v1', btoa(s))
  }

  function drawMarkers(ctx: CanvasRenderingContext2D, scale: number, ox: number, oy: number, found: Set<string>, labels: boolean) {
    const P = (w: number) => toPx(w) * scale
    const unlocked = places.every((p) => found.has(p.id))
    for (const r of rumours) {
      if (found.has(r.id)) continue
      if (r.id === CAVE.id && !unlocked) continue // the seventh stays secret until the six are found
      ctx.save()
      ctx.setLineDash([6 * Math.max(scale, 0.6), 5 * Math.max(scale, 0.6)])
      ctx.strokeStyle = 'rgba(120, 60, 30, 0.85)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(P(r.x) - ox, P(r.z) - oy, (r.r / SIZE) * PX * scale, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(120, 60, 30, 0.9)'
      ctx.font = `bold ${Math.round(16 * Math.max(scale, 0.8))}px Georgia, serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('?', P(r.x) - ox, P(r.z) - oy)
      ctx.restore()
    }
    for (const p of [...places, CAVE]) {
      if (!found.has(p.id)) continue
      const x = P(p.x) - ox, y = P(p.z) - oy
      drawStar(ctx, x, y, 8 * Math.max(scale, 0.8))
      if (labels) {
        ctx.font = `600 ${Math.round(13 * Math.max(scale, 1))}px Georgia, serif`
        ctx.textAlign = 'center'
        ctx.lineWidth = 4
        ctx.strokeStyle = 'rgba(250, 240, 220, 0.9)'
        ctx.strokeText(p.name, x, y - 16 * Math.max(scale, 1))
        ctx.fillStyle = '#4a2a18'
        ctx.fillText(p.name, x, y - 16 * Math.max(scale, 1))
      }
    }
  }

  /** Your own pins: a small red flag each, with its name on the big map. The chosen one is drawn gold. */
  function drawPins(ctx: CanvasRenderingContext2D, scale: number, ox: number, oy: number, pins: readonly Pin[], labels: boolean, selected: string) {
    const P = (w: number) => toPx(w) * scale
    const k = Math.max(scale, 0.8)
    for (const pin of pins) {
      const x = P(pin.x) - ox, y = P(pin.z) - oy
      drawFlag(ctx, x, y, 11 * k, pin.id === selected)
      if (!labels) continue
      ctx.font = `italic ${Math.round(12 * Math.max(scale, 1))}px Georgia, serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 4
      ctx.strokeStyle = 'rgba(250, 240, 220, 0.9)'
      ctx.strokeText(pin.name, x + 9 * k, y - 7 * k)
      ctx.fillStyle = '#3a2418'
      ctx.fillText(pin.name, x + 9 * k, y - 7 * k)
    }
  }

  function drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, size: number) {
    ctx.save()
    ctx.translate(x, y)
    // facing is the angle of the walking direction around y; on the map +z points down
    ctx.rotate(-facing + Math.PI)
    ctx.beginPath()
    ctx.moveTo(0, -size)
    ctx.lineTo(size * 0.65, size * 0.75)
    ctx.lineTo(0, size * 0.35)
    ctx.lineTo(-size * 0.65, size * 0.75)
    ctx.closePath()
    ctx.fillStyle = '#c0392b'
    ctx.strokeStyle = '#fff8e8'
    ctx.lineWidth = 2
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  /** Small north-up map around the player, drawn into a round canvas. */
  function drawMini(canvas: HTMLCanvasElement, px: number, pz: number, facing: number, found: Set<string>, pins: readonly Pin[] = []) {
    updateFog()
    const ctx = canvas.getContext('2d')!
    const W = canvas.width
    const span = 260 // metres shown across
    const scale = (W / span) * (SIZE / PX)
    const cx = toPx(px) * scale, cy = toPx(pz) * scale
    const ox = cx - W / 2, oy = cy - W / 2
    ctx.clearRect(0, 0, W, W)
    ctx.save()
    ctx.beginPath()
    ctx.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2)
    ctx.clip()
    ctx.fillStyle = 'rgb(70, 130, 160)'
    ctx.fillRect(0, 0, W, W)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(base, -ox, -oy, PX * scale, PX * scale)
    ctx.drawImage(fog, -ox, -oy, PX * scale, PX * scale)
    drawMarkers(ctx, scale, ox, oy, found, false)
    drawPins(ctx, scale, ox, oy, pins, false, '')
    drawPlayer(ctx, W / 2, W / 2, facing, W * 0.06)
    ctx.restore()
  }

  /** The whole island, for the big map. */
  function drawFull(canvas: HTMLCanvasElement, px: number, pz: number, facing: number, found: Set<string>, pins: readonly Pin[] = [], selected = '') {
    updateFog()
    const ctx = canvas.getContext('2d')!
    const W = canvas.width
    const scale = W / PX
    ctx.fillStyle = PARCHMENT
    ctx.fillRect(0, 0, W, W)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(base, 0, 0, W, W)
    ctx.drawImage(fog, 0, 0, W, W)
    drawMarkers(ctx, scale, 0, 0, found, true)
    drawPins(ctx, scale, 0, 0, pins, true, selected)
    drawPlayer(ctx, toPx(px) * scale, toPx(pz) * scale, facing, 11 * Math.max(scale, 1))
    // compass rose
    ctx.save()
    ctx.translate(W - 40 * scale, 44 * scale)
    ctx.fillStyle = '#4a2a18'
    ctx.font = `bold ${Math.round(16 * scale)}px Georgia, serif`
    ctx.textAlign = 'center'
    ctx.fillText('N', 0, -14 * scale)
    ctx.beginPath(); ctx.moveTo(0, -8 * scale); ctx.lineTo(5 * scale, 8 * scale); ctx.lineTo(0, 4 * scale); ctx.lineTo(-5 * scale, 8 * scale); ctx.closePath(); ctx.fill()
    ctx.restore()
  }

  function exploredShare() {
    let s = 0
    for (const v of explored) if (v > 128) s++
    return s / explored.length
  }

  function resetFog() { explored.fill(0); fogDirty = true; localStorage.removeItem('wildmere.explored.v1') }

  /** Which rumour circles the map would draw for this set of found places. */
  const rumoursShown = (found: Set<string>) => rumours.filter((r) => !found.has(r.id) && (r.id !== CAVE.id || places.every((p) => found.has(p.id)))).map((r) => r.id)

  /** Has the traveller walked near (x, z)? Pins only go on land you have seen. */
  function exploredAt(x: number, z: number) {
    const i = Math.floor(((x + HALF) / SIZE) * FOG), j = Math.floor(((z + HALF) / SIZE) * FOG)
    if (i < 0 || j < 0 || i >= FOG || j >= FOG) return false
    return explored[j * FOG + i] > 128
  }

  return { reveal, save, drawMini, drawFull, exploredShare, resetFog, rumoursShown, exploredAt }
}

function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, selected: boolean) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#3a2418'
  ctx.lineWidth = Math.max(1.5, h * 0.14)
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 1.25); ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x, y - h * 1.25); ctx.lineTo(x + h * 0.8, y - h * 0.98); ctx.lineTo(x, y - h * 0.7)
  ctx.closePath()
  ctx.fillStyle = selected ? '#e8a020' : '#c0392b'
  ctx.lineWidth = 1.2
  ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, h * 0.16), 0, Math.PI * 2); ctx.fillStyle = '#3a2418'; ctx.fill()
  ctx.restore()
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const rr = i % 2 ? r * 0.45 : r
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fillStyle = '#e8a020'
  ctx.strokeStyle = '#5a2a10'
  ctx.lineWidth = 1.5
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

export type { Place }
