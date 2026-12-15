# Wildmere

A walkable fantasy island in the browser. Old stones, quiet woods and six hidden places. The map shows only rumours.

**Play: https://mashaamm.github.io/wildmere/**

![A knight talks to a small wizard by a glowing tree](docs/screenshot.webp)

## What's on the island

- An island made in code: a mountain, a lake, a river, a swamp and beaches, with wind in the grass and foam on the sea.
- Day and night (an 8 minute day). Deer herds that flee, rabbits, foxes, bird flocks and fireflies. Skeletons rise at the Old Watchtower by night.
- Six hidden places to find, a parchment map with rumour circles and fog, your own pins, and travel by map.
- A keeper's journal, a cave behind the falls you can walk into, and a story finale with talking people, ships, a storm and music.
- Sound made live in the browser: wind, waves, birds, owls, footsteps.
- Works with keyboard and mouse, or a touch joystick on phones.

Controls: `W A S D` walk, `Shift` run, `Space` jump, drag to look, `M` map, `J` journal, `H` all controls.

What's next is on the [public roadmap](https://github.com/users/mashaamm/projects/2).

## Run it

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev      # local dev server
bun run check    # typecheck
bun run build    # one self-contained file in dist/index.html
```

`bun run shot` opens the build in Chrome and checks the page at desktop and phone width.

## How it was built

I build with AI as a co-builder. I set the goal (walk, explore, find six places), shaped the world and story through feedback, and checked every version in a real browser. The AI wrote much of the code, and every commit says so with a `Co-Authored-By: Claude` line.

Stack: TypeScript, Vite, Three.js.

## Credits

| Asset | Licence |
|---|---|
| KayKit Adventurers and Skeletons characters | CC0 |
| Fox, from the Khronos glTF Sample Assets: model by PixelMannen | CC0 |
| Fox rig and animation by tomkranis, glTF conversion by AsoboStudio and scurest | CC BY 4.0 |

Full licence texts are in `assets/models/`.
