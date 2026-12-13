// Music for the story, played in code with Web Audio: a soft pad, a harp, a flute melody,
// a bass, and drums for the storm. Each mood has its own chords and a written tune; the
// player changes mood at the next bar line, and fades in and out.

export type Mood = 'warm' | 'mystery' | 'lonely' | 'storm' | 'farewell'

type Score = {
  bpm: number
  chords: number[][] // one chord per bar, as MIDI notes
  tune: [number, number][] // [MIDI note or 0 for a rest, beats]
  harp: 'eighths' | 'quarters' | 'none'
  drums?: boolean
  pad: number // pad loudness
}

const SCORES: Record<Mood, Score> = {
  warm: {
    bpm: 76, pad: 1, harp: 'eighths',
    chords: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]], // D A Bm G
    tune: [[69, 2], [66, 1], [69, 1], [76, 2], [73, 1], [69, 1], [71, 1.5], [73, 0.5], [74, 2], [71, 2], [67, 2],
      [74, 2], [76, 1], [78, 1], [76, 3], [73, 1], [71, 1], [74, 1], [78, 2], [76, 4]],
  },
  mystery: {
    bpm: 64, pad: 1.2, harp: 'quarters',
    chords: [[62, 65, 69], [60, 64, 67], [58, 62, 65], [57, 61, 64]], // Dm C Bb A
    tune: [[74, 2], [77, 2], [76, 3], [0, 1], [74, 1], [70, 1], [74, 2], [73, 4],
      [0, 2], [69, 2], [72, 3], [71, 1], [70, 2], [69, 2], [73, 4]],
  },
  lonely: {
    bpm: 58, pad: 1.1, harp: 'quarters',
    chords: [[59, 62, 66], [55, 59, 62], [62, 66, 69], [57, 61, 64]], // Bm G D A
    tune: [[74, 3], [73, 1], [71, 4], [69, 2], [66, 2], [69, 4], [78, 3], [76, 1], [74, 4], [73, 2], [71, 2], [73, 4]],
  },
  storm: {
    bpm: 100, pad: 0.8, harp: 'none', drums: true,
    chords: [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]], // Dm Bb Gm A, low
    tune: [],
  },
  farewell: {
    bpm: 62, pad: 1, harp: 'eighths',
    chords: [[55, 59, 62], [62, 66, 69], [52, 55, 59], [48, 52, 55]], // G D Em C
    tune: [[74, 3], [71, 1], [69, 3], [66, 1], [67, 2], [71, 2], [69, 4],
      [74, 2], [76, 1], [74, 1], [69, 3], [71, 1], [67, 2], [64, 2], [67, 4]],
  },
}

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

export function createMusic(bus: () => { ctx: AudioContext; out: AudioNode } | null) {
  let ctx: AudioContext | null = null
  let gain: GainNode
  let mood: Mood | null = null
  let want: Mood | null = null
  let step = 0 // eighth notes since the mood began
  let next = 0 // when the next eighth note starts, in context time
  let tunePos = 0 // beats into the tune
  let playing = false

  function setup() {
    const b = bus()
    if (!b) return false
    if (ctx) return true
    ctx = b.ctx
    gain = ctx.createGain()
    gain.gain.value = 0
    // a hall: a short burst of decaying noise as the room's echo
    const len = ctx.sampleRate * 2.8
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
    }
    const verb = ctx.createConvolver()
    verb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.55
    const dry = ctx.createGain()
    dry.gain.value = 0.75
    gain.connect(dry).connect(b.out)
    gain.connect(verb).connect(wet).connect(b.out)
    return true
  }

  // ---- instruments ---------------------------------------------------------------

  function env(t: number, attack: number, hold: number, release: number, vol: number) {
    const g = ctx!.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + attack)
    g.gain.setValueAtTime(vol, t + attack + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release)
    g.connect(gain)
    return g
  }

  function osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, detune = 0) {
    const o = ctx!.createOscillator()
    o.type = type
    o.frequency.value = f
    o.detune.value = detune
    o.connect(to)
    o.start(t)
    o.stop(end)
    return o
  }

  function pad(chord: number[], t: number, dur: number, vol: number) {
    const lp = ctx!.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 900
    lp.connect(env(t, 0.9, Math.max(0, dur - 0.9), 1.4, 0.022 * vol))
    for (const n of chord) for (const d of [-7, 7]) osc('sawtooth', hz(n), t, t + dur + 1.5, lp, d)
  }

  function harp(n: number, t: number) {
    const g = env(t, 0.004, 0, 1.6, 0.05)
    osc('triangle', hz(n), t, t + 1.7, g)
    const g2 = env(t, 0.004, 0, 0.5, 0.015)
    osc('sine', hz(n + 12), t, t + 0.6, g2)
  }

  function flute(n: number, t: number, dur: number) {
    const g = env(t, 0.09, Math.max(0.05, dur - 0.2), 0.35, 0.055)
    const o = osc('sine', hz(n), t, t + dur + 0.5, g)
    // a gentle vibrato that grows into the note
    const lfo = ctx!.createOscillator()
    lfo.frequency.value = 5
    const depth = ctx!.createGain()
    depth.gain.setValueAtTime(0, t)
    depth.gain.linearRampToValueAtTime(hz(n) * 0.006, t + Math.min(0.6, dur))
    lfo.connect(depth).connect(o.frequency)
    lfo.start(t)
    lfo.stop(t + dur + 0.5)
    const g2 = env(t, 0.09, Math.max(0.05, dur - 0.2), 0.35, 0.012)
    osc('triangle', hz(n), t, t + dur + 0.5, g2)
  }

  function bass(n: number, t: number, dur: number, vol = 1) {
    const g = env(t, 0.02, dur * 0.4, dur * 0.8, 0.09 * vol)
    osc('sine', hz(n - 12), t, t + dur * 1.3, g)
    osc('triangle', hz(n - 12), t, t + dur * 1.3, env(t, 0.02, 0, dur * 0.5, 0.03 * vol))
  }

  function drum(t: number, big: boolean) {
    const g = env(t, 0.005, 0, big ? 0.6 : 0.3, big ? 0.32 : 0.16)
    const o = osc('sine', big ? 95 : 140, t, t + 0.7, g)
    o.frequency.exponentialRampToValueAtTime(big ? 38 : 70, t + 0.35)
  }

  function strings(chord: number[], t: number, dur: number) {
    // fast trembling strings for the storm
    const lp = ctx!.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1400
    const g = env(t, 0.2, Math.max(0, dur - 0.2), 0.4, 0.03)
    const trem = ctx!.createGain()
    const lfo = ctx!.createOscillator()
    lfo.frequency.value = 9
    const d = ctx!.createGain()
    d.gain.value = 0.5
    lfo.connect(d).connect(trem.gain)
    lfo.start(t)
    lfo.stop(t + dur + 0.5)
    lp.connect(trem).connect(g)
    for (const n of chord) osc('sawtooth', hz(n + 12), t, t + dur + 0.5, lp, (Math.random() - 0.5) * 10)
  }

  // ---- the player ------------------------------------------------------------------

  function schedule(t: number) {
    const s = SCORES[mood!]
    const beat = 60 / s.bpm
    const eighth = step % 8 // place in the bar
    const bar = Math.floor(step / 8)
    const chord = s.chords[bar % s.chords.length]
    if (eighth === 0) {
      pad(chord, t, beat * 4, s.pad)
      if (mood === 'storm') strings(chord, t, beat * 4)
    }
    if (eighth === 0 || eighth === 4) bass(chord[0], t, beat * 2, mood === 'storm' ? 1.3 : 1)
    if (mood === 'storm' && eighth % 2 === 1) bass(chord[0], t, beat * 0.5, 0.5)
    if (s.drums) {
      if (eighth === 0 || eighth === 4) drum(t, true)
      if (eighth === 6 || eighth === 7) drum(t, false)
    }
    const arp = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2], chord[1], chord[0] + 12]
    if (s.harp === 'eighths') harp(arp[eighth] + 12, t)
    if (s.harp === 'quarters' && eighth % 2 === 0) harp(arp[eighth] + 12, t)
    // the tune: start any note that falls in this eighth
    if (s.tune.length) {
      const total = s.tune.reduce((a, [, b]) => a + b, 0)
      const pos = (step * 0.5) % total
      let at = 0
      for (const [n, b] of s.tune) {
        if (at >= pos && at < pos + 0.5 && n > 0) flute(n, t + (at - pos) * beat, b * beat * 0.95)
        at += b
      }
      tunePos = pos
    }
  }

  function update() {
    if (!playing && !want) return
    if (!setup()) return
    const c = ctx!
    if (!playing) { playing = true; next = c.currentTime + 0.1; step = 0 }
    while (next < c.currentTime + 0.3) {
      // change mood only on a bar line, so chords never break off mid bar
      if (step % 8 === 0 && want !== mood) {
        if (want === null) { playing = false; mood = null; return }
        mood = want
        step = 0
      }
      if (mood) schedule(next)
      next += 60 / SCORES[mood ?? 'warm'].bpm / 2
      step++
    }
  }

  return {
    update,
    /** Start, change or (with null) end the music. */
    set(m: Mood | null) {
      want = m
      if (!setup()) return
      const c = ctx!
      gain.gain.cancelScheduledValues(c.currentTime)
      gain.gain.setTargetAtTime(m ? 0.9 : 0, c.currentTime, m ? 0.8 : 1.2)
    },
    report: () => ({ mood, want, playing, tunePos }),
  }
}
