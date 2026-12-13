// The finale's acts: the whole story of Maren, told where it happened, in the order it happened.
// People start as ghosts, turn solid, talk to each other, and fade back into memory.
// Coordinates are metres in each act's frame (see actFrame in main.ts):
//   altar, heartwood, temple, moonwell, cove: world axes around the place
//   watchtower: turned so +z looks out to sea
//   caveOutside: the cave mouth, +z out of the cliff
//   farewell: around the traveller, +z ahead of them
// Facing is an angle where 0 looks along +z and PI / 2 along +x.
import type { Scene, Actor, Mark } from './memories'

const W = 'Walking_A', RUN = 'Running_A', IDLE = 'Idle'
const PI = Math.PI

/** The facing that looks from (x, z) towards (tx, tz). */
const look = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
/** Standing still at one spot through a list of (time, clip, facing). */
const stand = (x: number, z: number, beats: [number, string, number][]): Mark[] => beats.map(([t, anim, face]) => ({ t, x, z, anim, face }))

/** The sea is 92 m out from the tower, this way (radians, 0 = +z). Found with a terrain probe. */
export const TOWER_SEA = 2.18

const altarActors: Actor[] = (() => {
  const m = { x: 0, z: 4.7 }, y = { x: -3.1, z: 6.6 }, e = { x: 3.1, z: 6.8 }
  return [
    { who: 'maren', lantern: true, marks: [
      { t: 0, x: 9, z: 8, anim: W }, { t: 5.5, x: m.x, z: m.z, anim: IDLE, face: look(m.x, m.z, 0, 0) },
      ...stand(m.x, m.z, [[12.3, 'Spellcast_Raise', look(m.x, m.z, 0, 0)], [14.5, IDLE, look(m.x, m.z, 0, 0)], [17, IDLE, look(m.x, m.z, e.x, e.z)], [22, IDLE, look(m.x, m.z, e.x, e.z)]]),
    ] },
    { who: 'ysolde', marks: stand(y.x, y.z, [[0, IDLE, look(y.x, y.z, m.x, m.z)], [10.5, 'Interact', look(y.x, y.z, m.x, m.z)], [12.5, IDLE, look(y.x, y.z, 0, 0)], [15, 'Cheer', look(y.x, y.z, m.x, m.z)], [18, IDLE, look(y.x, y.z, m.x, m.z)], [22, IDLE, look(y.x, y.z, m.x, m.z)]]) },
    { who: 'edric', marks: stand(e.x, e.z, [[0, IDLE, look(e.x, e.z, 10, 2)], [7, IDLE, look(e.x, e.z, m.x, m.z)], [14.3, 'Cheer', look(e.x, e.z, m.x, m.z)], [17, IDLE, look(e.x, e.z, m.x, m.z)], [22, IDLE, look(e.x, e.z, m.x, m.z)]]) },
  ]
})()

const heartwoodActors: Actor[] = (() => {
  const m = { x: 1.2, z: 4.3 }, e = { x: 4.4, z: 8.6 }
  return [
    { who: 'maren', marks: [
      { t: 0, x: 12, z: 10, anim: W }, { t: 4, x: m.x, z: m.z, anim: 'Interact', face: PI },
      ...stand(m.x, m.z, [[6.5, 'Interact', PI], [9.2, 'Interact', PI], [12, IDLE, PI], [14.2, IDLE, look(m.x, m.z, e.x, e.z)]]),
      { t: 19, x: m.x, z: m.z, anim: RUN }, { t: 23, x: 22, z: 24, anim: RUN },
    ] },
    { who: 'edric', enter: 10.5, marks: [
      { t: 0, x: 24, z: 22, anim: RUN }, { t: 10.5, x: 24, z: 22, anim: RUN }, { t: 14.3, x: e.x, z: e.z, anim: IDLE, face: look(e.x, e.z, m.x, m.z) },
      ...stand(e.x, e.z, [[18.6, 'Cheer', look(e.x, e.z, m.x, m.z)]]), { t: 19.4, x: e.x, z: e.z, anim: RUN }, { t: 23, x: 25, z: 26, anim: RUN },
    ] },
  ]
})()

const templeActors: Actor[] = (['maren', 'ysolde', 'bram'] as const).map((who, i): Actor => {
  const a = (i / 3) * PI * 2 + 0.5, r = 2.6
  const x = Math.cos(a) * r, z = Math.sin(a) * r, face = Math.atan2(-x, -z)
  return { who, marks: [
    { t: 0, x: Math.cos(a) * 12, z: Math.sin(a) * 12, anim: W }, { t: 4 + i * 0.3, x, z, anim: 'Sit_Floor_Down', face },
    { t: 5.3 + i * 0.3, x, z, anim: 'Sit_Floor_Idle', face }, { t: 19 + i * 0.2, x, z, anim: 'Sit_Floor_StandUp', face }, { t: 21, x, z, anim: IDLE, face }, { t: 22, x, z, anim: IDLE, face },
  ] }
})

const towerActors: Actor[] = (() => {
  const e = { x: 2, z: 16 }, g1 = { x: -1.2, z: 15.2 }, g2 = { x: 5, z: 14.6 }
  return [
    { who: 'edric', marks: stand(e.x, e.z, [[0, IDLE, 0], [4, 'Cheer', 0], [6.5, IDLE, 0], [7.5, IDLE, look(e.x, e.z, g1.x, g1.z)], [10, IDLE, 0], [16, IDLE, look(e.x, e.z, g2.x, g2.z)], [19.5, IDLE, 0], [26, IDLE, 0]]) },
    { who: 'guard', marks: [
      { t: 0, x: -9, z: -3, anim: RUN }, { t: 2, x: g1.x, z: g1.z, anim: IDLE, face: look(g1.x, g1.z, e.x, e.z) },
      ...stand(g1.x, g1.z, [[4.6, 'Cheer', 0], [7, IDLE, look(g1.x, g1.z, e.x, e.z)], [12, IDLE, 0.2], [22.3, IDLE, look(g1.x, g1.z, e.x, e.z)], [26, IDLE, 0.2]]),
    ] },
    { who: 'guard', marks: stand(g2.x, g2.z, [[0, IDLE, -0.2], [4.8, 'Cheer', -0.2], [7, IDLE, -0.2], [16.5, IDLE, look(g2.x, g2.z, e.x, e.z)], [26, IDLE, look(g2.x, g2.z, e.x, e.z)]]) },
  ]
})()

const coveActors: Actor[] = (() => {
  const tm = { x: -4.6, z: 2.2 }, m = { x: -5.5, z: -0.5 }
  return [
    { who: 'tam', enter: 11, marks: [
      { t: 0, x: -3.4, z: 5.6, anim: 'Lie_Idle', face: PI }, { t: 12.5, x: -3.4, z: 5.6, anim: 'Lie_StandUp', face: PI }, { t: 14.6, x: -3.4, z: 5.6, anim: 'Walking_B' },
      { t: 17, x: tm.x, z: tm.z, anim: 'Hit_B', face: look(tm.x, tm.z, m.x, m.z) },
      ...stand(tm.x, tm.z, [[18, IDLE, look(tm.x, tm.z, m.x, m.z)], [27.5, 'Interact', look(tm.x, tm.z, m.x, m.z)], [29.5, IDLE, look(tm.x, tm.z, m.x, m.z)], [31, IDLE, look(tm.x, tm.z, m.x, m.z)]]),
    ] },
    { who: 'maren', lantern: true, enter: 12.5, marks: [
      { t: 0, x: -16, z: -14, anim: RUN }, { t: 12.5, x: -16, z: -14, anim: RUN }, { t: 17.4, x: m.x, z: m.z, anim: 'Interact', face: look(m.x, m.z, tm.x, tm.z) },
      ...stand(m.x, m.z, [[19, IDLE, look(m.x, m.z, tm.x, tm.z)], [31, IDLE, look(m.x, m.z, tm.x, tm.z)]]),
    ] },
  ]
})()

const moonwellActors: Actor[] = (() => {
  const m = { x: 1.4, z: 2.7 }, e = { x: -1.5, z: 4.6 }, close = { x: 0.2, z: 3.7 }
  return [
    { who: 'maren', lantern: true, marks: [
      { t: 0, x: 14, z: 7, anim: W }, { t: 4, x: m.x, z: m.z, anim: 'Interact', face: look(m.x, m.z, 0, 0) },
      ...stand(m.x, m.z, [[6.6, IDLE, look(m.x, m.z, e.x, e.z)]]),
      { t: 14.6, x: m.x, z: m.z, anim: W }, { t: 15.6, x: close.x, z: close.z, anim: 'Interact', face: look(close.x, close.z, e.x, e.z) },
      ...stand(close.x, close.z, [[17.6, IDLE, look(close.x, close.z, e.x, e.z)]]),
      { t: 20, x: close.x, z: close.z, anim: W }, { t: 27, x: -20, z: -2, anim: W },
    ] },
    { who: 'edric', marks: stand(e.x, e.z, [[0, IDLE, look(e.x, e.z, m.x, m.z)], [15.4, 'Interact', look(e.x, e.z, close.x, close.z)], [17.6, IDLE, look(e.x, e.z, close.x, close.z)], [21, IDLE, -PI / 2 - 0.2], [27, IDLE, -PI / 2 - 0.2]]) },
  ]
})()

export const ACTS: Scene[] = [
  {
    id: 'act:altar', duration: 22, solid: true, time: 0.72, music: [[0, 'warm']],
    actors: altarActors,
    effects: [{ t: 13.2, kind: 'flare', x: 0, y: 2.8, z: 0 }],
    lines: [
      { t: 1.4, who: 1, text: 'She comes. The new keeper of Wildmere.' },
      { t: 4.4, who: 2, text: 'Go on, little sister. Everyone is watching.' },
      { t: 7.8, who: 0, text: 'The flame must never go out.' },
      { t: 10.4, who: 1, text: 'Or the island forgets itself. Light it, Maren.' },
      { t: 14.4, who: 2, text: 'Keeper Maren!' },
      { t: 17.2, who: 0, text: 'I will keep it, Edric. Always.' },
    ],
    cams: [
      { t: 0, a: 0.8, r: 22, h: 9, aim: [1, 4] },
      { t: 5.5, a: 0.75, r: 12, h: 4.5, aim: [0, 4.5] },
      { t: 11.5, a: 1.3, r: 9, h: 2.6, aim: [0, 3.2] },
      { t: 15, a: PI + 0.62, r: 10, h: 3.4, aim: [0, 5.2] },
      { t: 22, a: PI + 0.9, r: 15, h: 6, aim: [0, 4.5] },
    ],
  },
  {
    id: 'act:heartwood', duration: 23, solid: true, time: 0.38, music: [[0, 'warm']],
    actors: heartwoodActors,
    effects: [{ t: 5, kind: 'rune', x: 1.2, y: 1.9, z: 3.5 }, { t: 9.6, kind: 'rune', x: 0.25, y: 1.5, z: 3.7 }],
    lines: [
      { t: 5, who: 0, text: "Every keeper's name. And now mine." },
      { t: 8.2, who: 0, text: 'And this, for whoever comes after me. A door behind the falls...' },
      { t: 11, who: 1, text: 'Maren! Maren!', d: 2.4 },
      { t: 14.4, who: 1, text: 'Sails off the south coast! Three ships!' },
      { t: 16.8, who: 0, text: "Ships? Now? I'm not finished." },
      { t: 18.8, who: 1, text: 'It will keep! Come on!' },
    ],
    cams: [
      { t: 0, a: 0.55, r: 18, h: 6, aim: [1, 5] },
      { t: 5, a: 0.3, r: 8, h: 2.2, aim: [1, 4.5] },
      { t: 10, a: 0.35, r: 11, h: 3, aim: [2, 5.5] },
      { t: 15, a: 0.1, r: 10.5, h: 2.8, aim: [2.6, 6.2] },
      { t: 23, a: 0.9, r: 20, h: 7, aim: [9, 12] },
    ],
  },
  {
    id: 'act:temple', duration: 22, solid: true, time: 0.52, music: [[0, 'mystery']],
    actors: templeActors,
    effects: [{ t: 9.2, kind: 'hum', x: 0, y: 1.8, z: 0 }, { t: 12, kind: 'hum', x: 0, y: 1.8, z: 0 }, { t: 15, kind: 'hum', x: 0, y: 1.8, z: 0 }],
    lines: [
      { t: 5.6, who: 2, text: 'The swamp took another step this year.' },
      { t: 8.6, who: 1, text: 'Hush, Bram. Listen to the stone.' },
      { t: 12.4, who: 0, text: 'It hums louder towards the mountain. Why?' },
      { t: 15.4, who: 1, text: 'Some doors only open for those who listen.' },
      { t: 18.6, who: 2, text: 'Riddles again, Ysolde.' },
    ],
    cams: [
      { t: 0, a: 1.2, r: 20, h: 9, aim: [0, 0] },
      { t: 6, a: 1.5, r: 10, h: 2.6, aim: [0, 0] },
      { t: 12, a: 1.72, r: 9, h: 2.4, aim: [0, 0] },
      { t: 17, a: 1.4, r: 10, h: 3, aim: [0, 0] },
      { t: 22, a: 1.3, r: 18, h: 8, aim: [0, 0] },
    ],
  },
  {
    id: 'act:watchtower', duration: 26, solid: true, time: 0.64, music: [[0, 'warm'], [11, 'lonely']],
    actors: towerActors,
    ships: [0, 1, 2].map((i) => ({
      scale: 2.2, until: 11.6,
      path: [{ t: 0, x: -170 + i * 40, z: 205 + i * 32 }, { t: 12, x: 30 + i * 40, z: 215 + i * 32 }],
    })),
    effects: [{ t: 10.9, kind: 'dip' }],
    lines: [
      { t: 1.4, who: 1, text: 'Sails, Captain! Three ships!' },
      { t: 3.8, who: 0, text: 'Right on time. Signal them in!' },
      { t: 7.4, who: 0, text: "Run and tell Maren. She'll want to see." },
      { t: 11.6, who: -1, text: 'One winter, the ships stopped coming.', d: 3.6 },
      { t: 15.6, who: 0, text: 'Anything?' },
      { t: 17.2, who: 2, text: 'Nothing, Captain. Forty days now.' },
      { t: 20, who: 0, text: 'Then we keep watching.' },
      { t: 22.6, who: 1, text: 'Yes, Captain.' },
    ],
    cams: [
      { t: 0, a: PI + 0.42, r: 112, h: 42, aim: [-10, 80], fov: 52 },
      { t: 6, a: PI + 0.36, r: 108, h: 40, aim: [-4, 80], fov: 50 },
      { t: 10.9, a: PI + 0.3, r: 106, h: 39, aim: [0, 80], fov: 50 },
      { t: 12.2, a: 0.5, r: 10, h: 2.4, aim: [1.8, 15.2], fov: 55 },
      { t: 19, a: 0.1, r: 9, h: 2.2, aim: [2, 15.2], fov: 55 },
      { t: 26, a: -0.3, r: 16, h: 5, aim: [1.5, 15], fov: 55 },
    ],
  },
  {
    id: 'act:cove', duration: 31, solid: true, time: 0.7, music: [[0, 'storm'], [17.5, 'mystery']],
    storm: [[0, 1], [16, 1], [24, 0.35], [31, 0.15]],
    actors: coveActors,
    ships: [{ scale: 1.3, path: [{ t: 0, x: -70, z: 250 }, { t: 8.6, x: -12, z: 34 }], aground: { t: 8.6, roll: 0.5, pitch: -0.12, sink: 0.7 } }],
    effects: [{ t: 2, kind: 'thunder' }, { t: 6.4, kind: 'thunder' }, { t: 8.6, kind: 'crash' }, { t: 12.5, kind: 'thunder' }, { t: 28.4, kind: 'book', x: -4.4, y: 0.12, z: 1.6 }],
    lines: [
      { t: 15, who: 0, text: 'Hello? Is anyone there?' },
      { t: 17.8, who: 1, text: "Here! Take my hand. You're safe now." },
      { t: 20.6, who: 0, text: "The ship's lost. No more will come. The sea roads are closed." },
      { t: 24.4, who: 1, text: 'Then the island has only us.' },
      { t: 26.8, who: 1, text: 'Write down what I tell you, sailor. Someone must know where I went.' },
    ],
    cams: [
      { t: 0, a: PI + 0.3, r: 75, h: 6, aim: [-20, 70], fov: 50 },
      { t: 8.6, a: PI + 0.2, r: 42, h: 5, aim: [-12, 34], fov: 50 },
      { t: 11.5, a: PI + 0.5, r: 30, h: 5, aim: [-8, 22], fov: 52 },
      { t: 15, a: -0.6, r: 12, h: 3, aim: [-4.5, 2.5], fov: 55 },
      { t: 21, a: -1.0, r: 9, h: 2.4, aim: [-5, 1], fov: 55 },
      { t: 31, a: -1.3, r: 15, h: 5, aim: [-5, 1], fov: 55 },
    ],
  },
  {
    id: 'act:moonwell', duration: 27, solid: true, time: 0.79, music: [[0, 'farewell']],
    actors: moonwellActors,
    effects: [{ t: 4.6, kind: 'hum', x: 0, y: 1.2, z: 0 }],
    lines: [
      { t: 5.2, who: 1, text: "You're really going, then." },
      { t: 7.6, who: 0, text: 'The keepers are gone, Edric. Someone has to wait for the next one.' },
      { t: 11.8, who: 1, text: 'Then let me come with you.' },
      { t: 14, who: 0, text: 'No. Keep the tower, brother. Keep watching.' },
      { t: 17.6, who: 1, text: 'Always.' },
      { t: 20.6, who: 0, text: 'Goodbye, Edric.' },
    ],
    cams: [
      { t: 0, a: 0.5, r: 16, h: 6, aim: [0.5, 3] },
      { t: 6, a: 0.95, r: 8.5, h: 3.4, aim: [0, 3.6] },
      { t: 13, a: 0.72, r: 8, h: 4.6, aim: [0, 3.8] },
      { t: 19, a: -0.2, r: 10, h: 4.8, aim: [-1, 3.6] },
      { t: 27, a: -0.5, r: 18, h: 6, aim: [-9, 1] },
    ],
  },
  {
    id: 'act:caveOutside', duration: 14, solid: true, time: 0.81, music: [[0, 'mystery']],
    actors: [{ who: 'maren', lantern: true, marks: [{ t: 0, x: 0, z: 15, anim: W }, { t: 11, x: 0, z: 0.5, anim: W }, { t: 14, x: 0, z: -2, anim: W }] }],
    lines: [
      { t: 2.4, who: 0, text: 'Six places hold the key.' },
      { t: 6.8, who: 0, text: 'Someone will come. Someone always does.' },
    ],
    cams: [
      { t: 0, a: -0.45, r: 20, h: 8, aim: [0, 8] },
      { t: 8, a: -0.3, r: 15, h: 6.5, aim: [0, 4] },
      { t: 14, a: -0.2, r: 13, h: 6, aim: [0, 2] },
    ],
  },
  {
    // the people of the story come to meet the traveller who found them
    id: 'act:farewell', duration: 19, solid: true, music: [[0, 'warm']],
    actors: ([['maren', 0, 4.6], ['edric', -1.9, 5.2], ['ysolde', 1.9, 5.3], ['tam', -3.7, 6.2], ['bram', 3.7, 6.3]] as const).map(([who, x, z], i): Actor => ({
      who, lantern: who === 'maren',
      marks: stand(x, z, [[0, IDLE, look(x, z, 0, 0)], [14.6 + i * 0.15, 'Cheer', look(x, z, 0, 0)], [17.5, IDLE, look(x, z, 0, 0)], [19, IDLE, look(x, z, 0, 0)]]),
    })),
    lines: [
      { t: 2.6, who: 0, text: 'You found every place, traveller.' },
      { t: 5.2, who: 1, text: 'The tower is yours to watch now.' },
      { t: 7.6, who: 2, text: 'Keep the flame burning.' },
      { t: 9.8, who: 3, text: 'And mind the rocks at the cove!' },
      { t: 12.2, who: 0, text: 'Wildmere is yours now. Keep it alive.' },
    ],
    cams: [
      { t: 0, a: PI, r: 11, h: 2.6, aim: [0, 4] },
      { t: 10, a: PI + 0.35, r: 9.5, h: 2.2, aim: [0, 4.5] },
      { t: 19, a: PI + 0.1, r: 9, h: 2.4, aim: [0, 4] },
    ],
  },
]
