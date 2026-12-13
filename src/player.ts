// The traveller you steer, and the camera that follows them.
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { heightAt, onIsland, SPAWN } from './terrain'
import { input } from './input'

const WALK = 5.5, RUN = 12, GRAVITY = 24, JUMP = 8.5
const MAX_WADE = 1.3 // deepest water you can walk into
const EYE = 1.55 // eye height when seeing through the traveller's eyes

/** An enclosed room with a flat floor: inside one you see through the traveller's eyes. */
export type Room = { floor: number; inside(x: number, z: number): boolean }

export function createPlayer(gltf: GLTF, camera: THREE.PerspectiveCamera) {
  const root = new THREE.Group()
  const model = gltf.scene
  const box = new THREE.Box3().setFromObject(model)
  const h = box.max.y - box.min.y
  model.scale.setScalar(1.75 / h)
  model.position.y = -box.min.y * (1.75 / h)
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true }
  })
  // the pack shows the rogue holding nothing; hide any loose props if present
  root.add(model)

  const mixer = new THREE.AnimationMixer(model)
  const clip = (n: string) => gltf.animations.find((a) => a.name === n)!
  const actions = {
    idle: mixer.clipAction(clip('Idle')),
    walk: mixer.clipAction(clip('Walking_A')),
    run: mixer.clipAction(clip('Running_A')),
    jump: mixer.clipAction(clip('Jump_Idle')),
    cheer: mixer.clipAction(clip('Cheer')),
    hit: mixer.clipAction(clip('Hit_A')),
  }
  for (const a of [actions.cheer, actions.hit]) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true }
  let current = actions.idle
  current.play()
  let busyUntil = 0 // a one-shot (cheer, hit) is playing

  const fade = (next: THREE.AnimationAction, d = 0.2) => {
    if (next === current) return
    next.reset().fadeIn(d).play()
    current.fadeOut(d)
    current = next
  }

  const pos = new THREE.Vector3(SPAWN.x, heightAt(SPAWN.x, SPAWN.z), SPAWN.z)
  const vel = new THREE.Vector3()
  let vy = 0, grounded = true, facing = Math.PI
  const cam = { yaw: Math.PI * 0.85, pitch: 0.32, dist: 8 }
  const push = new THREE.Vector3()
  let clock = 0
  let room: Room | null = null
  const groundAt = (x: number, z: number) => (room ? room.floor : heightAt(x, z))

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), want = new THREE.Vector3()

  function update(dt: number) {
    clock += dt
    // camera turning
    cam.yaw -= input.lookDX * 0.005
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + input.lookDY * 0.004, room ? -1.2 : -0.15, 1.2)
    cam.dist = THREE.MathUtils.clamp(cam.dist + input.zoom * 0.8, 3.5, 22)
    input.lookDX = 0; input.lookDY = 0; input.zoom = 0

    fwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw))
    right.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw))
    want.set(0, 0, 0).addScaledVector(fwd, input.moveZ).addScaledVector(right, input.moveX)
    const amount = Math.min(want.length(), 1)
    if (amount > 0.01) want.normalize()
    const busy = clock < busyUntil
    const speed = busy ? 0 : (input.run ? RUN : WALK) * amount
    vel.x = THREE.MathUtils.damp(vel.x, want.x * speed, 10, dt)
    vel.z = THREE.MathUtils.damp(vel.z, want.z * speed, 10, dt)

    // knockback from creatures
    vel.add(push)
    push.multiplyScalar(Math.exp(-6 * dt))

    const nx = pos.x + vel.x * dt, nz = pos.z + vel.z * dt
    if (room) {
      // slide along the walls: try the full step, then each axis on its own
      if (room.inside(nx, nz)) { pos.x = nx; pos.z = nz }
      else if (room.inside(nx, pos.z)) { pos.x = nx; vel.z *= 0.2 }
      else if (room.inside(pos.x, nz)) { pos.z = nz; vel.x *= 0.2 }
      else { vel.x *= 0.2; vel.z *= 0.2 }
    } else {
      const ground = heightAt(nx, nz)
      const here = heightAt(pos.x, pos.z)
      const tooDeep = ground < -MAX_WADE
      const tooSteep = grounded && (ground - here) / Math.max(Math.hypot(vel.x, vel.z) * dt, 1e-4) > 2.4 && ground > here + 0.05
      if (onIsland(nx, nz) && !tooDeep && !tooSteep) { pos.x = nx; pos.z = nz }
      else { vel.x *= 0.2; vel.z *= 0.2 }
    }

    if (input.jump && grounded && !busy) { vy = JUMP; grounded = false }
    input.jump = false
    vy -= GRAVITY * dt
    pos.y += vy * dt
    const floor = groundAt(pos.x, pos.z)
    if (pos.y <= floor) { pos.y = floor; vy = 0; grounded = true }
    else if (pos.y > floor + 0.3) grounded = false

    if (amount > 0.01 && !busy) {
      const target = Math.atan2(want.x, want.z)
      let d = target - facing
      d = Math.atan2(Math.sin(d), Math.cos(d))
      facing += d * Math.min(1, dt * 12)
    }
    root.position.copy(pos)
    // wading: sink the model a little in water so it looks like walking through it
    root.rotation.y = facing

    if (!busy) {
      const hs = Math.hypot(vel.x, vel.z)
      if (!grounded) fade(actions.jump, 0.1)
      else if (hs > (WALK + RUN) / 2) fade(actions.run)
      else if (hs > 0.4) fade(actions.walk)
      else fade(actions.idle, 0.3)
      actions.walk.timeScale = THREE.MathUtils.clamp(hs / WALK, 0.6, 1.5)
      actions.run.timeScale = THREE.MathUtils.clamp(hs / 9, 0.8, 1.4)
    } else if (clock >= busyUntil - 0.05) fade(actions.idle, 0.3)
    mixer.update(dt)

    if (room) {
      // through the traveller's eyes: the camera is the head, and W walks where you look
      const eye = pos.y + EYE + (grounded ? Math.sin(clock * 9) * Math.min(Math.hypot(vel.x, vel.z), 6) * 0.006 : 0)
      const cp = Math.cos(cam.pitch)
      camera.position.set(pos.x, eye, pos.z)
      camera.lookAt(pos.x - Math.sin(cam.yaw) * cp, eye - Math.sin(cam.pitch), pos.z - Math.cos(cam.yaw) * cp)
      return
    }
    // camera: orbit behind, never under the ground
    const head = pos.y + 1.5
    const cx = pos.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist
    const cz = pos.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist
    let cy = head + Math.sin(cam.pitch) * cam.dist
    cy = Math.max(cy, heightAt(cx, cz) + 0.8, 0.6)
    camera.position.set(cx, cy, cz)
    camera.lookAt(pos.x, head, pos.z)
  }

  function oneShot(name: 'cheer' | 'hit', seconds: number) {
    const a = actions[name]
    a.reset().fadeIn(0.15).play()
    current.fadeOut(0.15)
    current = a
    busyUntil = clock + seconds
  }

  return {
    root,
    pos,
    cam,
    update,
    get facing() { return facing },
    get speed() { return Math.hypot(vel.x, vel.z) },
    get grounded() { return grounded },
    get inRoom() { return room !== null },
    /** Step into a room at (x, z), looking along yaw, and switch to the traveller's eyes. */
    enterRoom(r: Room, x: number, z: number, yaw: number) {
      room = r
      pos.set(x, r.floor, z)
      vel.set(0, 0, 0); push.set(0, 0, 0); vy = 0
      cam.yaw = yaw; cam.pitch = 0.05
      facing = yaw + Math.PI
      model.visible = false
    },
    cheer: () => oneShot('cheer', 2.2),
    hit(from: THREE.Vector3) {
      if (clock < busyUntil) return false
      push.set(pos.x - from.x, 0, pos.z - from.z).setLength(9)
      vy = 4; grounded = false
      oneShot('hit', 0.6)
      return true
    },
    /** Back to the open island (leaves any room) at (x, z), the camera behind, looking along yaw. */
    teleport(x: number, z: number, yaw?: number) {
      room = null
      model.visible = true
      if (yaw !== undefined) { cam.yaw = yaw; cam.pitch = 0.25; facing = yaw + Math.PI }
      pos.set(x, heightAt(x, z), z)
      vel.set(0, 0, 0); push.set(0, 0, 0)
    },
  }
}

export type Player = ReturnType<typeof createPlayer>
