// All the island's sounds, made in code with Web Audio: no sound files.
// Layers: wind, waves, the falls, birds by day, crickets and owls at night, footsteps, chimes, rattles.
import { heightAt, biomeAt, type Biome } from './terrain'

type Layer = { gain: GainNode; level: number }

export function createAudio() {
  let ctx: AudioContext | null = null
  let master: GainNode
  let muted = localStorage.getItem('wildmere.muted') === '1'
  const layers: Record<string, Layer> = {}
  let noiseBuf: AudioBuffer
  let nextBird = 0, nextOwl = 0, nextCricket = 0, nextRattle = 0
  let stepPhase = 0
  let seaNear = 0, seaCheck = 0

  function makeNoise(c: AudioContext) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = b.getChannelData(0)
    let last = 0
    for (let i = 0; i < d.length; i++) {
      // brownish noise: softer and warmer than white noise
      const w = Math.random() * 2 - 1
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5 * 0.6 + w * 0.4 * 0.15
    }
    return b
  }

  function loopNoise(c: AudioContext, filterType: BiquadFilterType, freq: number, q: number) {
    const src = c.createBufferSource()
    src.buffer = noiseBuf
    src.loop = true
    src.loopStart = Math.random()
    const f = c.createBiquadFilter()
    f.type = filterType
    f.frequency.value = freq
    f.Q.value = q
    const g = c.createGain()
    g.gain.value = 0
    src.connect(f).connect(g).connect(master)
    src.start(0, Math.random() * 1.5)
    return { gain: g, filter: f }
  }

  /** Must run inside a click or key press, or the browser keeps audio silent. */
  function start() {
    if (ctx) { void ctx.resume(); return }
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.7
    // a short echo gives everything a little air
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.23
    const fb = ctx.createGain()
    fb.gain.value = 0.25
    const wet = ctx.createGain()
    wet.gain.value = 0.22
    master.connect(ctx.destination)
    master.connect(delay)
    delay.connect(fb).connect(delay)
    delay.connect(wet).connect(ctx.destination)
    noiseBuf = makeNoise(ctx)
    const wind = loopNoise(ctx, 'bandpass', 500, 0.6)
    const waves = loopNoise(ctx, 'lowpass', 700, 0.5)
    layers.wind = { gain: wind.gain, level: 0 }
    layers.waves = { gain: waves.gain, level: 0 }
    const falls = loopNoise(ctx, 'bandpass', 1100, 0.4)
    layers.falls = { gain: falls.gain, level: 0 }
    layers.rain = { gain: loopNoise(ctx, 'highpass', 2400, 0.5).gain, level: 0 }
    ;(layers.wind as Layer & { filter?: BiquadFilterNode }).filter = wind.filter
    layers.birds = { gain: ctx.createGain(), level: 0 }
    layers.night = { gain: ctx.createGain(), level: 0 }
    layers.birds.gain.connect(master)
    layers.night.gain.connect(master)
  }

  function setLevel(name: string, v: number, t = 0.6) {
    const l = layers[name]
    if (!l || !ctx) return
    l.level = v
    l.gain.gain.setTargetAtTime(v, ctx.currentTime, t)
  }

  // ---- one-shot sounds ----------------------------------------------------------

  function tone(freq: number, dur: number, type: OscillatorType, vol: number, dest: AudioNode, when = 0, glideTo?: number) {
    if (!ctx) return
    const t = ctx.currentTime + when
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 4))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(dest)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  function burst(dur: number, filterType: BiquadFilterType, freq: number, vol: number, q = 1, when = 0) {
    if (!ctx) return
    const t = ctx.currentTime + when
    const s = ctx.createBufferSource()
    s.buffer = noiseBuf
    const f = ctx.createBiquadFilter()
    f.type = filterType
    f.frequency.value = freq
    f.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f).connect(g).connect(master)
    s.start(t, Math.random() * 1.5, dur + 0.05)
  }

  function bird() {
    if (!ctx) return
    const base = 2200 + Math.random() * 1800
    const notes = 2 + Math.floor(Math.random() * 5)
    for (let i = 0; i < notes; i++) {
      const f = base * (0.85 + Math.random() * 0.4)
      tone(f, 0.07 + Math.random() * 0.08, 'sine', 0.06, layers.birds.gain, i * (0.09 + Math.random() * 0.06), f * (Math.random() < 0.5 ? 1.35 : 0.75))
    }
  }

  function owl() {
    tone(380, 0.35, 'sine', 0.12, layers.night.gain, 0, 340)
    tone(360, 0.6, 'sine', 0.12, layers.night.gain, 0.55, 300)
  }

  function crickets() {
    // a cricket chirp is a few very fast pulses of a high tone
    for (let i = 0; i < 4; i++) tone(4400 + Math.random() * 300, 0.03, 'square', 0.018, layers.night.gain, i * 0.05)
  }

  const STEP: Record<Biome, [BiquadFilterType, number, number, number]> = {
    sand: ['lowpass', 900, 0.5, 0.14],
    meadow: ['bandpass', 1800, 0.8, 0.09],
    forest: ['bandpass', 1400, 0.8, 0.1],
    swamp: ['lowpass', 500, 1.5, 0.18],
    rock: ['bandpass', 2600, 4, 0.12],
    snow: ['highpass', 2200, 0.7, 0.12],
    sea: ['lowpass', 400, 1, 0.2],
  }

  function footstep(x: number, z: number, indoors: boolean) {
    const h = heightAt(x, z)
    const b: Biome = indoors ? 'rock' : h < 0 ? 'sea' : biomeAt(x, z, h)
    const [type, freq, q, vol] = STEP[b]
    burst(b === 'snow' ? 0.12 : 0.08, type, freq * (0.9 + Math.random() * 0.2), vol, q)
  }

  // ---- per frame -------------------------------------------------------------------

  function update(dt: number, s: { x: number; z: number; y: number; speed: number; grounded: boolean; night: number; skeletonNear: number; falls: number; indoors: boolean }) {
    if (!ctx) return
    const now = ctx.currentTime
    // how close the sea is: sample a ring around the player twice a second
    seaCheck -= dt
    if (seaCheck < 0) {
      seaCheck = 0.5
      let wet = 0
      for (let r = 20; r <= 80; r += 30)
        for (let a = 0; a < 8; a++) if (heightAt(s.x + Math.cos(a * 0.785) * r, s.z + Math.sin(a * 0.785) * r) < 0) wet += (100 - r) / 100
      seaNear = Math.min(1, wet / 5)
    }
    const height = s.indoors ? 0 : Math.max(0, s.y)
    const out = s.indoors ? 0.12 : 1 // rock walls muffle the outside
    const breathe = 0.75 + 0.25 * Math.sin(now * 0.4) * Math.sin(now * 0.13)
    setLevel('wind', (0.06 + Math.min(height / 120, 1) * 0.3) * breathe * out)
    const wf = (layers.wind as Layer & { filter?: BiquadFilterNode }).filter
    if (wf) wf.frequency.setTargetAtTime(380 + height * 4 + breathe * 200, now, 0.5)
    setLevel('waves', seaNear * (0.18 + 0.12 * Math.sin(now * 0.9)) * out, 0.3)
    setLevel('falls', s.indoors ? 0.14 : s.falls * s.falls * 0.32, 0.3)
    const b = biomeAt(s.x, s.z)
    const green = b === 'forest' || b === 'meadow' ? 1 : b === 'swamp' ? 0.5 : 0.2
    setLevel('birds', (1 - s.night) * green * out)
    setLevel('night', s.night * out * (1 - storm))
    setLevel('rain', storm * 0.55, 0.8)

    if (s.night < 0.5 && now > nextBird) { nextBird = now + 1 + Math.random() * 4 / Math.max(green, 0.2); bird() }
    if (s.night > 0.5 && now > nextCricket) { nextCricket = now + 0.25 + Math.random() * 0.6; crickets() }
    if (s.night > 0.6 && now > nextOwl) { nextOwl = now + 12 + Math.random() * 20; owl() }
    if (s.skeletonNear > 0 && now > nextRattle) {
      nextRattle = now + 0.6 + Math.random() * 1.2
      for (let i = 0; i < 5; i++) burst(0.025, 'bandpass', 3000 + Math.random() * 1500, 0.12 * s.skeletonNear, 6, i * 0.045)
    }
    // footsteps: one every half stride
    if (s.grounded && s.speed > 0.5) {
      stepPhase += dt * (1.4 + s.speed * 0.32)
      if (stepPhase > 1) { stepPhase -= 1; footstep(s.x, s.z, s.indoors) }
    } else stepPhase = 0.8
  }

  function chime() {
    if (!ctx) return
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((f, i) => tone(f, 1.6, 'triangle', 0.12, master, i * 0.12))
    tone(261.6, 2.4, 'sine', 0.1, master)
  }

  function thud() {
    if (!ctx) return
    tone(140, 0.25, 'sine', 0.35, master, 0, 60)
    burst(0.15, 'lowpass', 600, 0.25)
  }

  /** The mountain shifting as the cave opens: a long low roll. */
  function rumble() {
    if (!ctx) return
    tone(55, 3.5, 'sine', 0.4, master, 0, 38)
    tone(82, 2.5, 'triangle', 0.15, master, 0.3, 50)
    for (let i = 0; i < 6; i++) burst(0.6, 'lowpass', 240, 0.3, 1, i * 0.4)
  }

  function jump() { burst(0.12, 'bandpass', 900, 0.06, 1) }

  /** Travel: a rising shimmer as you go, a soft bell as you land. */
  function warp() {
    if (!ctx) return
    tone(220, 0.9, 'sine', 0.16, master, 0, 880)
    tone(330, 0.9, 'triangle', 0.06, master, 0.05, 1320)
    burst(0.9, 'bandpass', 3200, 0.07, 2)
    ;[1046.5, 1318.5, 1568].forEach((f, i) => tone(f, 1.4, 'triangle', 0.07, master, 0.75 + i * 0.07))
    tone(392, 1.8, 'sine', 0.08, master, 0.75)
  }

  // ---- the story: voices, rain and thunder -------------------------------------------

  // vowel formants (Hz): a, e, i, o, u
  const VOWELS: [number, number][] = [[800, 1200], [500, 1900], [320, 2300], [500, 900], [350, 800]]

  /** A made-up murmur in a person's voice, one soft syllable per word piece. Returns its length in seconds. */
  function murmur(voice: { pitch: number; speed: number }, syllables: number) {
    if (!ctx) return 0
    let at = 0
    const n = Math.min(syllables, 14)
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + at
      const dur = (0.1 + Math.random() * 0.06) / voice.speed
      // the voice rises at the start and falls towards the end, like a sentence
      const shape = 1 + 0.12 * Math.sin((i / Math.max(1, n - 1)) * Math.PI) - (i === n - 1 ? 0.1 : 0)
      const f0 = voice.pitch * shape * (0.94 + Math.random() * 0.12)
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f0, t)
      o.frequency.linearRampToValueAtTime(f0 * (0.9 + Math.random() * 0.15), t + dur)
      const [f1, f2] = VOWELS[Math.floor(Math.random() * VOWELS.length)]
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.05, t + 0.02)
      g.gain.linearRampToValueAtTime(0.035, t + dur * 0.7)
      g.gain.linearRampToValueAtTime(0, t + dur)
      for (const [f, q, v] of [[f1, 6, 1], [f2, 8, 0.5]] as const) {
        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = f
        bp.Q.value = q
        const fg = ctx.createGain()
        fg.gain.value = v
        o.connect(bp).connect(fg).connect(g)
      }
      g.connect(master)
      o.start(t)
      o.stop(t + dur + 0.02)
      if (Math.random() < 0.4) burst(0.025, 'highpass', 3500, 0.025, 1, at) // a soft consonant
      at += dur + (Math.random() < 0.25 ? 0.09 : 0.025) / voice.speed
    }
    return at
  }

  let storm = 0
  function setStorm(s: number) { storm = s }

  function thunder() {
    if (!ctx) return
    burst(0.25, 'lowpass', 2000, 0.35)
    for (let i = 0; i < 7; i++) burst(0.9, 'lowpass', 160 + Math.random() * 120, 0.45, 1, 0.15 + i * 0.35 + Math.random() * 0.2)
    tone(48, 3, 'sine', 0.3, master, 0.1, 32)
  }

  /** A wave breaking a hull: a crack and a groan of timber. */
  function crash() {
    if (!ctx) return
    burst(0.4, 'bandpass', 900, 0.5, 2)
    for (let i = 0; i < 5; i++) burst(0.12, 'bandpass', 400 + Math.random() * 600, 0.3, 4, 0.1 + i * 0.13)
    tone(110, 1.4, 'sawtooth', 0.06, master, 0.3, 70)
  }

  /** For the music: the audio context and where to send sound, once sound has started. */
  function bus() { return ctx ? { ctx, out: master } : null }

  function setMuted(m: boolean) {
    muted = m
    localStorage.setItem('wildmere.muted', m ? '1' : '0')
    if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.1)
  }

  return {
    start, update, chime, thud, jump, warp, rumble, setMuted, murmur, setStorm, thunder, crash, bus,
    get muted() { return muted },
    report: () => ({
      running: ctx?.state === 'running',
      muted,
      levels: Object.fromEntries(Object.entries(layers).map(([k, l]) => [k, +l.level.toFixed(3)])),
      seaNear: +seaNear.toFixed(2),
    }),
  }
}
