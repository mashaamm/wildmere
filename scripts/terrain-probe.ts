// Prints the places and a rough biome census, to sanity check the island before drawing it.
import { places, heightAt, biomeAt, SPAWN, HALF } from '../src/terrain'
for (const p of places) console.log(p.id.padEnd(11), Math.round(p.x), Math.round(p.z), 'y', p.y.toFixed(1), 'mesh', heightAt(p.x, p.z).toFixed(1), biomeAt(p.x, p.z))
console.log('spawn', heightAt(SPAWN.x, SPAWN.z).toFixed(1), biomeAt(SPAWN.x, SPAWN.z))
const count: Record<string, number> = {}
let max = -Infinity
for (let x = -HALF; x < HALF; x += 10) for (let z = -HALF; z < HALF; z += 10) {
  const b = biomeAt(x, z); count[b] = (count[b] ?? 0) + 1; max = Math.max(max, heightAt(x, z))
}
console.log(count, 'max height', max.toFixed(1))
// ascii map
const chars: Record<string, string> = { sea: ' ', sand: '.', meadow: ',', forest: 'T', swamp: '%', rock: '^', snow: '*' }
for (let z = -HALF; z < HALF; z += 20) {
  let row = ''
  for (let x = -HALF; x < HALF; x += 10) row += chars[biomeAt(x, z)]
  console.log(row)
}
