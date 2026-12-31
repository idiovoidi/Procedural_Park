import { GAME_CONFIG, TAU } from '@core/constants'
import { disposeThreeObject, log } from '@core/utils'
import type { CreatureModel, PoseInput, ShellFur } from '@rendering/models/creature'
import { creatureDetailRange } from '@rendering/models/creature/detail-setting'
import * as THREE from 'three'
import {
  applyBehaviorEffects,
  type BehaviorContext,
  type BehaviorState_Internal,
  getMouthOpenAmount,
  getWingFlapSpeedMultiplier,
  updateBehaviorState as updateBehaviorStateLogic,
  updateMovement,
} from './creature-behavior'
import { deriveAnatomy } from './genome/derive'
import { createSeededRandom } from './genome/random'
import type { Genome, PartFamily } from './genome/types'
import type { BehaviorState, CreatureInstance } from './types'

// The body generator is a sizeable piece of code that the first screen doesn't need, so it
// downloads on its own while the game starts. Creatures exist straight away and grow their
// bodies once it is here.
type Models = typeof import('@rendering/models/creature')
let models: Models | null = null

/** Resolves once creatures can grow bodies. */
export const creatureModelsReady: Promise<void> = import('@rendering/models/creature').then(
  (loaded) => {
    models = loaded
  },
  (error) => log.error('Creature bodies failed to download; creatures stay invisible', error)
)

const BODY = GAME_CONFIG.CREATURE_BODY
const UP = new THREE.Vector3(0, 1, 0)

const _toCamera = new THREE.Vector3()
const _headAt = new THREE.Vector3()

export type SpawnOptions = {
  /** Terrain height lookup. Walking and slithering creatures stand on it; others ignore it. */
  groundHeightAt?: (x: number, z: number) => number
  /**
   * Grow the body on a later frame instead of now (also what happens while the body generator is
   * still downloading). For spawning many creatures at once: each
   * frame spends a small budget on it, so the game never stalls.
   */
  later?: boolean
}

/** How fast creatures turn, in radians a second: by themselves, and when something is on. */
const TURN_RATE = 2.2
const DRIVEN_TURN_RATE = 5
// Speed at which a creature's gait reaches full stride, in world units per second
const FULL_STRIDE_SPEED = 1.5
/** Share of a stride each foot spends on the ground, and its reach as a share of leg length. */
const STANCE = 0.58
const STEP_REACH = 0.6
// What the current frame has already spent on growing bodies
let budgetFrame = Number.NaN
let budgetSpent = 0
let budget: number = BODY.GROW_BUDGET_MS
let frameStart = Number.NaN

/** Run `build` if this frame (told apart by its time) has budget left. */
function buildWithinBudget(frame: number, build: () => void): void {
  const start = performance.now()
  if (frame !== budgetFrame) {
    const last = Math.min(1000, start - frameStart)
    budget = Math.max(BODY.GROW_BUDGET_MS, last > 0 ? last * BODY.GROW_FRAME_SHARE : 0)
    budgetFrame = frame
    budgetSpent = 0
    frameStart = start
  }
  if (budgetSpent >= budget) return
  build()
  budgetSpent += performance.now() - start
}

export function spawnCreatureNearPath(
  scene: THREE.Scene,
  curve: THREE.CatmullRomCurve3,
  genome: Genome,
  options: SpawnOptions = {}
): CreatureInstance {
  const rand = createSeededRandom(genome.partSeeds.placement)
  const t = rand()
  const point = curve.getPointAt(t)
  const tangent = curve.getTangentAt(t)
  const side = new THREE.Vector3().crossVectors(tangent, UP).normalize()
  const offset = (rand() * 2 + 4) * (rand() > 0.5 ? 1 : -1)
  const position = point
    .clone()
    .addScaledVector(side, offset)
    .add(new THREE.Vector3(0, -0.2 + rand() * 1.6, 0))

  return buildCreature(scene, genome, position, options)
}

export function spawnCreatureAt(
  scene: THREE.Scene,
  position: THREE.Vector3,
  genome: Genome,
  options: SpawnOptions = {}
): CreatureInstance {
  return buildCreature(scene, genome, position.clone(), options)
}

function buildCreature(
  scene: THREE.Scene,
  genome: Genome,
  position: THREE.Vector3,
  options: SpawnOptions
): CreatureInstance {
  const anatomy = deriveAnatomy(genome)
  // Each part family reads its own seeded stream, so changing one never shifts another
  const streamFor = (family: PartFamily) => createSeededRandom(genome.partSeeds[family])

  const group = new THREE.Group()
  // Walkers and slitherers stand on the terrain with their lowest point touching it
  const groundHeightAt =
    anatomy.locomotion === 'walk' || anatomy.locomotion === 'slither'
      ? options.groundHeightAt
      : undefined
  if (groundHeightAt) position.y = groundHeightAt(position.x, position.z)
  group.position.copy(position)
  scene.add(group)
  const anchor = group.position.clone()

  let model: CreatureModel | null = null
  let shellFur: ShellFur | null = null
  // Whether the model has its sculpted detail, and whether that is being drawn
  let fine = true
  let detailed = true
  const grow = () => {
    if (!models) return
    const before = model
    fine = creatureDetailRange() > 0
    detailed = true
    if (before) disposeThreeObject(before.mesh)
    model = models.buildCreatureModel(genome, anatomy, streamFor, fine)
    model.mesh.castShadow = true
    model.mesh.receiveShadow = true
    // Trial: shell fur on furry creatures, built on first use when the setting is on
    if (models.wantsShellFur(anatomy)) shellFur = models.createShellFur(model)
    group.add(model.mesh)
    if (groundHeightAt && !before) {
      const feet = -model.floor * group.scale.y
      anchor.y += feet
      group.position.y += feet
    }
  }

  const motion = streamFor('motion')
  const behaviorRand = streamFor('behavior')

  // Animation parameters
  const floatAmplitude = (0.35 + motion() * 0.4) * (groundHeightAt ? 0 : 1)
  const floatSpeed = 0.4 + motion() * 0.5
  // Wingbeats a second: small wings beat faster
  const flapSpeed =
    (0.8 + motion() * 0.5) /
    { tiny: 0.55, small: 0.75, medium: 1, large: 1.35, huge: 1.7 }[anatomy.size]
  const tailSpeed = 1.0 + motion() * 1.5
  const blinkInterval = 2.5 + motion() * 3.5
  let blinkTimer = blinkInterval * motion()

  // Enhanced behavior system
  const timeOffset = motion() * 1000
  let behaviorState: BehaviorState = 'idle'
  let behaviorTimer = 0
  let facingYaw = motion() * TAU
  let targetYaw = facingYaw
  let poseTimer = 0

  // Gait state: how fast the creature is actually moving drives stride length and rate
  let moveFactor = 0
  let speed = 0
  let gaitPhase = motion() * TAU
  let lastX = anchor.x
  let lastZ = anchor.z
  let frame = Math.floor(motion() * 8)

  // Territory setup for territorial creatures
  const territoryCenter = anatomy.temperament === 'territorial' ? anchor.clone() : undefined
  const territoryRadius = anatomy.temperament === 'territorial' ? 8 + motion() * 12 : undefined

  const getDistanceTo = (other: CreatureInstance): number => {
    return group.position.distanceTo(other.group.position)
  }

  const isInTerritory = (pos: THREE.Vector3): boolean => {
    if (!territoryCenter || !territoryRadius) return false
    return territoryCenter.distanceTo(pos) <= territoryRadius
  }

  // Create behavior context for the AI system
  const behaviorContext: BehaviorContext = {
    group,
    anchor,
    anatomy,
    rand: behaviorRand,
    territoryCenter,
    territoryRadius,
    getDistanceTo,
  }

  // Internal behavior state
  const internalBehaviorState: BehaviorState_Internal = {
    state: behaviorState,
    timer: behaviorTimer,
    facingYaw,
    targetYaw,
    poseTimer,
    targetPosition: undefined,
    moveSpeed: 1.0,
  }

  const updateBehaviorState = (
    dt: number,
    camera?: THREE.Camera,
    allCreatures?: CreatureInstance[]
  ) => {
    // Update using the behavior module
    updateBehaviorStateLogic(behaviorContext, internalBehaviorState, dt, camera, allCreatures)

    // Apply smooth movement toward target
    updateMovement(anchor, internalBehaviorState, dt)

    // Sync back to local variables
    behaviorState = internalBehaviorState.state
    behaviorTimer = internalBehaviorState.timer
    facingYaw = internalBehaviorState.facingYaw
    targetYaw = internalBehaviorState.targetYaw
    poseTimer = internalBehaviorState.poseTimer
  }

  // Smoothed parts of the pose, eased toward what the creature is doing
  const pose: PoseInput & { crouch: number } = {
    time: 0,
    stride: 0,
    pace: 0,
    mouth: 0,
    blink: 0,
    lookYaw: 0,
    lookPitch: 0,
    eyeYaw: 0,
    eyePitch: 0,
    flap: 0,
    effort: 1,
    sway: tailSpeed,
    crouch: 0,
  }

  /** Head and eyes follow the camera when it is close and in front; otherwise they wander. */
  const updateLook = (
    dt: number,
    time: number,
    camera: THREE.Camera | undefined,
    tired: number
  ) => {
    let yaw = Math.sin(time * 0.31) * Math.sin(time * 0.13 + 1) * 0.55 * (1 - moveFactor * 0.6)
    let pitch = Math.sin(time * 0.23 + 2) * 0.12
    let watching = false
    const head = model && model.rig.head >= 0 ? model.bones[model.rig.head] : null
    if (camera && head && group.position.distanceTo(camera.position) < BODY.NOTICE_M) {
      _toCamera.subVectors(camera.position, _headAt.setFromMatrixPosition(head.matrixWorld))
      const flat = Math.hypot(_toCamera.x, _toCamera.z)
      const turn = wrapAngle(Math.atan2(_toCamera.x, _toCamera.z) - facingYaw)
      if (Math.abs(turn) < 1.9) {
        yaw = Math.max(-0.95, Math.min(0.95, turn))
        pitch = Math.max(-0.5, Math.min(0.5, Math.atan2(_toCamera.y, flat)))
        watching = true
        pose.eyeYaw = Math.max(-0.35, Math.min(0.35, turn - pose.lookYaw))
        pose.eyePitch = Math.max(-0.25, Math.min(0.25, pitch - pose.lookPitch))
      }
    }
    const ease = Math.min(1, dt * 3)
    pose.lookYaw += (yaw - pose.lookYaw) * ease
    pose.lookPitch += (pitch - pose.lookPitch) * ease
    // Tired heads hang
    pose.lookPitch += (-0.55 * tired - pose.lookPitch) * ease * tired
    if (!watching) {
      pose.eyeYaw += (yaw * 0.3 - pose.eyeYaw) * ease
      pose.eyePitch += (0 - pose.eyePitch) * ease
    }
  }

  const update = (
    dt: number,
    tSec: number,
    camera?: THREE.Camera,
    allCreatures?: CreatureInstance[]
  ) => {
    if (!model && group.visible) buildWithinBudget(tSec, grow)
    const { drive } = creatureInstance
    if (drive) {
      anchor.x += Math.sin(drive.heading) * drive.pace * dt
      anchor.z += Math.cos(drive.heading) * drive.pace * dt
      behaviorState = drive.state
      targetYaw = drive.face
      internalBehaviorState.targetPosition = undefined
    } else updateBehaviorState(dt, camera, allCreatures)

    // Measure real movement so legs only stride when the creature travels, and face it
    const dx = anchor.x - lastX
    const dz = anchor.z - lastZ
    lastX = anchor.x
    lastZ = anchor.z
    if (dt > 0) {
      const now = Math.hypot(dx, dz) / dt
      const ease = Math.min(1, dt * 6)
      speed += (now - speed) * ease
      moveFactor += (Math.min(1, now / FULL_STRIDE_SPEED) - moveFactor) * ease
      if (now > 0.12 && !drive) {
        targetYaw = Math.atan2(dx, dz)
        internalBehaviorState.targetYaw = targetYaw
      }
    }
    // Feet slide back under the body exactly as fast as the body moves over them
    const drop = model?.legDrop ?? 0
    const rate =
      drop > 0
        ? Math.min(13, (TAU * STANCE * speed) / (STEP_REACH * drop * Math.max(0.12, moveFactor)))
        : 2.5 + 5 * moveFactor
    gaitPhase += dt * rate
    pose.flap += dt * flapSpeed * getWingFlapSpeedMultiplier(behaviorState)

    // Ground-bound creatures follow the terrain; the rest float
    const time = tSec + timeOffset
    if (groundHeightAt) {
      const target = groundHeightAt(anchor.x, anchor.z) - (model?.floor ?? 0) * group.scale.y
      anchor.y += (target - anchor.y) * Math.min(1, dt * 8)
    }
    const low = drive?.crouch ?? 0
    const upDown = Math.sin(time * floatSpeed) * floatAmplitude * (1 - low)
    if (!groundHeightAt && options.groundHeightAt && model) {
      // Fliers and drifters keep their feet and tendrils clear of the ground
      const ground = options.groundHeightAt(anchor.x, anchor.z) - model.floor * group.scale.y
      const clear = ground + floatAmplitude * (1 - low) + 0.15
      // Worn out, they come down to rest
      if (anchor.y < clear || low > 0.9) anchor.y += (clear - anchor.y) * Math.min(1, dt * 4)
    }
    group.position.set(anchor.x, anchor.y + upDown, anchor.z)
    if (!groundHeightAt) applyBehaviorEffects(behaviorState, group, tSec)

    // Turn body towards target yaw smoothly
    const yawDelta = wrapAngle(targetYaw - facingYaw)
    const turn = (drive ? DRIVEN_TURN_RATE : TURN_RATE) * dt
    facingYaw += Math.max(-turn, Math.min(turn, yawDelta))
    internalBehaviorState.facingYaw = facingYaw
    group.rotation.y = facingYaw

    // Blink now and then: shut and open again in a fifth of a second
    blinkTimer -= dt
    if (blinkTimer < -0.2) blinkTimer = blinkInterval + behaviorRand() * 1.5
    pose.blink = blinkTimer < 0 ? Math.sin((-blinkTimer / 0.2) * Math.PI) : 0

    if (!model || !models || !group.visible) return
    const distance = camera ? group.position.distanceTo(camera.position) : 0
    // A long lens brings far creatures close, so count what the camera sees
    const lens = camera instanceof THREE.PerspectiveCamera ? camera.fov / BODY.DETAIL_FOV_DEG : 1
    const close = (distance * lens) / model.size < creatureDetailRange()
    if (close && !fine) {
      // It grew plain on low graphics, which have since been turned up
      buildWithinBudget(tSec, grow)
    } else if (close !== detailed) {
      detailed = close
      models.showDetail(model, close)
    }
    shellFur?.update(camera ? distance : Number.POSITIVE_INFINITY)
    // Far away, joints move less often; nobody can tell
    frame++
    if (
      distance > BODY.LOW_MOTION_M
        ? frame % 8 !== 0
        : distance > BODY.FULL_MOTION_M && frame % 2 !== 0
    ) {
      return
    }

    const tired = drive?.tired ?? 0
    updateLook(dt, time, camera, tired)
    pose.blink = Math.max(pose.blink, tired * 0.7)
    pose.crouch += (low - pose.crouch) * Math.min(1, dt * 7)
    pose.time = time
    pose.stride = gaitPhase
    pose.pace = moveFactor
    pose.mouth += (getMouthOpenAmount(behaviorState) - pose.mouth) * Math.min(1, dt * 8)
    models.poseCreature(model, pose)
  }

  const reactToPhoto = () => {
    poseTimer = 2.5 + behaviorRand() * 2.0
    internalBehaviorState.poseTimer = poseTimer
  }

  if (!options.later) grow()

  const creatureInstance: CreatureInstance = {
    group,
    anchor,
    timeOffset,
    rarity: anatomy.rarity,
    anatomy,
    genome,
    behaviorState,
    behaviorTimer,
    territoryCenter,
    territoryRadius,
    update,
    reactToPhoto,
    getDistanceTo,
    isInTerritory,
  }

  return creatureInstance
}

/** The same angle, between -pi and pi. */
function wrapAngle(angle: number): number {
  return ((((angle + Math.PI) % TAU) + TAU) % TAU) - Math.PI
}
