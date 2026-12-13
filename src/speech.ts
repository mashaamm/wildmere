// Speech bubbles over the people in the story. Each bubble follows its speaker's head on
// screen and stays inside the screen; when the speaker is behind the camera it sits at the
// bottom edge. Narration (no speaker) shows as a line of italic text in the middle.
import * as THREE from 'three'

type Bubble = { el: HTMLDivElement; who: THREE.Object3D | null; until: number; born: number }

export function createSpeech(layer: HTMLElement) {
  let bubbles: Bubble[] = []
  const v = new THREE.Vector3()
  let now = 0

  function say(who: THREE.Object3D | null, name: string, text: string, seconds: number) {
    // a new line clears the last ones: at once for the same speaker, quickly for others
    for (const b of bubbles) b.until = Math.min(b.until, b.who === who ? now : now + 0.4)
    const el = document.createElement('div')
    el.className = who ? 'bubble' : 'narration'
    if (who) {
      const n = document.createElement('b')
      n.textContent = name
      el.append(n)
    }
    const p = document.createElement('span')
    p.textContent = text
    el.append(p)
    layer.append(el)
    bubbles.push({ el, who, until: now + seconds, born: now })
    requestAnimationFrame(() => el.classList.add('show'))
  }

  function update(dt: number, camera: THREE.PerspectiveCamera) {
    now += dt
    camera.updateMatrixWorld() // the finale has just moved it
    const w = innerWidth, h = innerHeight
    const top = h * 0.11, bottom = h * 0.62 // keep clear of the letterbox bars and the caption
    for (const b of bubbles) {
      if (now > b.until) b.el.classList.remove('show')
      if (!b.who) continue
      b.who.getWorldPosition(v)
      v.y += 2.15
      v.project(camera)
      const behind = v.z > 1
      const bw = b.el.offsetWidth, bh = b.el.offsetHeight
      let x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h
      if (behind) { x = w - x; y = bottom }
      x = THREE.MathUtils.clamp(x, bw / 2 + 8, w - bw / 2 - 8)
      y = THREE.MathUtils.clamp(y, top + bh, bottom)
      b.el.style.transform = `translate(${(x - bw / 2).toFixed(1)}px, ${(y - bh).toFixed(1)}px)`
    }
    // gone a second after fading out
    bubbles = bubbles.filter((b) => {
      if (now > b.until + 0.8) { b.el.remove(); return false }
      return true
    })
  }

  function clear() {
    for (const b of bubbles) b.el.remove()
    bubbles = []
  }

  return {
    say, update, clear,
    /** For the test script: where each bubble's speaker is on screen (0..1), and whether behind the camera. */
    debug: (camera: THREE.PerspectiveCamera) => bubbles.map((b) => { if (!b.who) return null; b.who.getWorldPosition(v); const w = v.clone(); v.y += 2.15; v.project(camera); return { world: [w.x, w.y, w.z].map((n) => +n.toFixed(1)), ndc: [v.x, v.y, v.z].map((n) => +n.toFixed(3)), cam: camera.position.toArray().map((n) => +n.toFixed(1)) } }),
    report: () => bubbles.filter((b) => now <= b.until).map((b) => b.el.textContent ?? ''),
  }
}
