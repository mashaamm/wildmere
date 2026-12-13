// Keyboard, mouse drag and touch: one place that turns them into "move", "look", "jump".
export const input = {
  moveX: 0, // -1 left, 1 right
  moveZ: 0, // -1 back, 1 forward
  run: false,
  jump: false,
  lookDX: 0, // accumulated since last frame
  lookDY: 0,
  zoom: 0,
}

const keys = new Set<string>()
let joyX = 0, joyY = 0

export function setupInput(canvas: HTMLElement, onKey: (k: string) => void) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return
    // typing a pin name: letters go into the box, only Escape still reaches the game
    if (e.target instanceof HTMLInputElement && e.code !== 'Escape') return
    keys.add(e.code)
    if (e.code === 'Space') { input.jump = true; e.preventDefault() }
    onKey(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())

  // drag anywhere on the canvas to look around
  let dragId: number | null = null, lx = 0, ly = 0
  canvas.addEventListener('pointerdown', (e) => {
    if (dragId !== null) return
    dragId = e.pointerId; lx = e.clientX; ly = e.clientY
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return
    input.lookDX += e.clientX - lx; input.lookDY += e.clientY - ly
    lx = e.clientX; ly = e.clientY
  })
  const end = (e: PointerEvent) => { if (e.pointerId === dragId) dragId = null }
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
  canvas.addEventListener('wheel', (e) => { input.zoom += Math.sign(e.deltaY); e.preventDefault() }, { passive: false })
}

/** On-screen thumb stick for phones. */
export function setupJoystick(base: HTMLElement, knob: HTMLElement) {
  let id: number | null = null, cx = 0, cy = 0
  const R = 44
  base.addEventListener('pointerdown', (e) => {
    id = e.pointerId
    const r = base.getBoundingClientRect()
    cx = r.left + r.width / 2; cy = r.top + r.height / 2
    base.setPointerCapture(e.pointerId)
    move(e)
    e.stopPropagation()
  })
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    let dx = e.clientX - cx, dy = e.clientY - cy
    const d = Math.hypot(dx, dy)
    if (d > R) { dx *= R / d; dy *= R / d }
    knob.style.transform = `translate(${dx}px, ${dy}px)`
    joyX = dx / R; joyY = -dy / R
  }
  base.addEventListener('pointermove', move)
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    id = null; joyX = 0; joyY = 0
    knob.style.transform = ''
  }
  base.addEventListener('pointerup', end)
  base.addEventListener('pointercancel', end)
}

/** Call once per frame before reading input. */
export function pollInput() {
  const k = (c: string) => keys.has(c)
  let x = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0)
  let z = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0)
  input.run = k('ShiftLeft') || k('ShiftRight')
  if (joyX !== 0 || joyY !== 0) {
    x = joyX; z = joyY
    input.run = Math.hypot(joyX, joyY) > 0.85
  }
  input.moveX = x; input.moveZ = z
}

/** Lets the test script drive the player without real keys. */
export function setVirtualStick(x: number, y: number) { joyX = x; joyY = y }
