// The people of the story. Each role is a KayKit character (CC0) with some parts shown or hidden
// and a colour of its own. All of them share the Rogue's rig and animation clips.
// An actor can be a ghost (a glowing see-through outline) or solid, and fade between the two.
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

export type Role = 'maren' | 'edric' | 'ysolde' | 'bram' | 'tam' | 'guard' | 'skeleton'

type RoleDef = {
  model: 'rogue' | 'mage' | 'knight' | 'barbarian' | 'skeleton'
  parts: string[] // node names to show; everything else (weapons, shields) is hidden
  ghost: number // glow colour as a ghost
  tint?: number // multiplies the texture when solid, to tell people in the same clothes apart
  name: string // shown on speech bubbles
  voice: { pitch: number; speed: number } // for the murmur
}

const body = (p: string) => ['ArmLeft', 'ArmRight', 'Body', 'Head', 'LegLeft', 'LegRight', 'Cape'].map((s) => `${p}_${s}`)

export const ROLES: Record<Role, RoleDef> = {
  maren: { model: 'mage', parts: [...body('Mage'), 'Mage_Hat'], ghost: 0xffe6b0, name: 'Maren', voice: { pitch: 300, speed: 1 } },
  edric: { model: 'knight', parts: body('Knight'), ghost: 0xbfe2ff, name: 'Edric', voice: { pitch: 150, speed: 0.9 } },
  ysolde: { model: 'mage', parts: body('Mage'), ghost: 0xd8ccff, tint: 0xd8d8e6, name: 'Old Ysolde', voice: { pitch: 230, speed: 0.75 } },
  bram: { model: 'barbarian', parts: [...body('Barbarian'), 'Barbarian_Hat'], ghost: 0xbfe2ff, name: 'Bram', voice: { pitch: 120, speed: 0.85 } },
  tam: { model: 'barbarian', parts: body('Barbarian'), ghost: 0xbfe2ff, tint: 0xc4d6f0, name: 'Tam the sailor', voice: { pitch: 135, speed: 1.15 } },
  guard: { model: 'knight', parts: [...body('Knight'), 'Knight_Helmet'], ghost: 0xa8ffd8, tint: 0xd0e4d0, name: 'Guard', voice: { pitch: 170, speed: 1.1 } },
  skeleton: { model: 'skeleton', parts: [], ghost: 0xa8ffd8, name: 'Guard', voice: { pitch: 170, speed: 1.1 } },
}

export type Models = { rogue: GLTF; mage: GLTF; knight: GLTF; barbarian: GLTF; skeleton: GLTF }

/** One person on the stage. `ghost` 1 is a glowing outline, 0 is solid; `fade` 0 is gone. */
export type Person = {
  root: THREE.Group
  mixer: THREE.AnimationMixer
  role: Role
  setLook(ghost: number, fade: number): void
  play(clip: string): void
  dispose(): void
}

export function createCast(models: Models) {
  // measure each model before anything rescales it: every person stands 1.75 m tall
  const fit = new Map<string, { k: number; lift: number }>()
  for (const [key, g] of Object.entries(models)) {
    const box = new THREE.Box3().setFromObject(g.scene)
    const k = 1.75 / (box.max.y - box.min.y)
    fit.set(key, { k, lift: -box.min.y * k })
  }
  const clips = { people: models.rogue.animations, skeleton: models.skeleton.animations }
  const ONCE = /Down|StandUp|Interact|Cheer|Hit|Raise|Lie_Down|PickUp|Use_Item|Throw/

  function make(role: Role): Person {
    const def = ROLES[role]
    const src = models[def.model]
    const f = fit.get(def.model)!
    const model = cloneSkinned(src.scene) as THREE.Object3D
    model.scale.setScalar(f.k)
    model.position.y = f.lift
    model.visible = true // the player hides its own model in the cave, and a clone would copy that
    const mats: THREE.MeshStandardMaterial[] = []
    const ghostColor = new THREE.Color(def.ghost)
    const tint = new THREE.Color(def.tint ?? 0xffffff)
    model.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      if (def.model !== 'skeleton' && !def.parts.includes(m.name)) { m.visible = false; return }
      if (def.model === 'skeleton' && /Axe|Blade|Shield|Crossbow|Staff|Hat/.test(m.name)) { m.visible = false; return }
      const base = m.material as THREE.MeshStandardMaterial
      const mat = base.clone()
      mat.transparent = true
      mat.depthWrite = true
      mats.push(mat)
      m.material = mat
      m.castShadow = true
      m.frustumCulled = false
    })
    const root = new THREE.Group()
    root.add(model)
    const mixer = new THREE.AnimationMixer(model)
    const own = def.model === 'skeleton' ? clips.skeleton : clips.people
    const actions = new Map<string, THREE.AnimationAction>()
    let current: THREE.AnimationAction | undefined
    const black = new THREE.Color(0x000000)
    let lastGhost = -1, lastFade = -1

    return {
      root, mixer, role,
      setLook(ghost, fade) {
        if (Math.abs(ghost - lastGhost) < 0.002 && Math.abs(fade - lastFade) < 0.002) return
        lastGhost = ghost; lastFade = fade
        const solid = ghost < 0.01 && fade > 0.99
        for (const m of mats) {
          // a ghost is the glow colour alone; a solid person is the lit texture
          m.color.copy(tint).lerp(black, ghost)
          m.emissive.copy(ghostColor)
          m.emissiveIntensity = ghost
          m.opacity = THREE.MathUtils.lerp(1, 0.72, ghost) * fade
          m.transparent = !solid
          m.depthWrite = ghost < 0.5
        }
        model.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = ghost < 0.5 && fade > 0.5 })
      },
      play(name) {
        let act = actions.get(name)
        if (!act) {
          const clip = own.find((c) => c.name === name)
          if (!clip) return
          act = mixer.clipAction(clip)
          if (ONCE.test(name)) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true }
          actions.set(name, act)
        }
        if (current === act) return
        act.reset().fadeIn(0.3).play()
        current?.fadeOut(0.3)
        current = act
      },
      dispose() {
        mixer.stopAllAction()
        for (const m of mats) m.dispose()
      },
    }
  }

  return { make }
}
