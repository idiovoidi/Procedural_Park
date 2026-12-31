import { GAME_CONFIG } from '@core/constants'
import { buildPerson, hold, type MoveName, PersonPose } from '@rendering/models/person'
import { STORE_SITE } from '@systems/layout/park-sites'
import * as THREE from 'three'
import { SHOPKEEPER_LOOK } from './look'
import { COUNTER, fromStore, STAND } from './site'

const { NOTICE_RANGE_M, FORGET_RANGE_M, SERVE_RANGE_M, NEAR_RANGE_M, SEEN_RANGE_M } =
  GAME_CONFIG.SHOPKEEPER

/** What there is to do between customers, and for how many seconds. */
const DAY: ReadonlyArray<readonly [MoveName, number]> = [
  ['wipe', 8],
  ['stand', 6],
  ['polish', 9],
  ['lean', 7],
  ['stand', 5],
  ['note', 9],
]
const NIGHT: ReadonlyArray<readonly [MoveName, number]> = [
  ['lean', 11],
  ['note', 12],
  ['stand', 6],
  ['polish', 9],
]
const WAVE_S = 2.4

const _eye = new THREE.Vector3()
const _glance = new THREE.Vector3()

/**
 * The shopkeeper behind the food store's counter: keeps busy, notices anyone who comes near,
 * waves once, and gives them their full attention at the counter.
 */
export class Shopkeeper {
  readonly group = new THREE.Group()
  private readonly pose: PersonPose
  private readonly cloth: THREE.Mesh
  private readonly apple: THREE.Mesh
  private readonly book: THREE.Mesh
  private readonly head = new THREE.Sphere(new THREE.Vector3(), 1)
  private task = 0
  private taskLeft = 4
  private waving = 0
  /** Whether this visitor has had their wave. */
  private greeted = false
  private night = false
  private ready = false

  constructor() {
    const person = buildPerson(SHOPKEEPER_LOOK, 'far')
    this.pose = new PersonPose(person, 3)
    this.pose.table = COUNTER.top - STAND.y
    const at = fromStore(STAND.x, STAND.z)
    this.group.name = 'Shopkeeper'
    this.group.position.set(at.x, STAND.y, at.z)
    this.group.rotation.y = STORE_SITE.rot
    this.group.add(person.mesh)
    this.group.updateMatrixWorld(true)

    this.cloth = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 14, 8).scale(1, 0.16, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xcfc6ae, roughness: 1 })
    )
    this.apple = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xa3281e, roughness: 0.35 })
    )
    this.book = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.21, 0.014),
      new THREE.MeshStandardMaterial({ color: 0xe9dfc4, roughness: 0.9 })
    )
    const { handPoint: point, handThumb: thumb } = person.measures
    const palm = new THREE.Vector3(...point).cross(new THREE.Vector3(...thumb))
    this.cloth.position
      .set(...point)
      .multiplyScalar(0.1)
      .addScaledVector(palm, 0.02)
    this.cloth.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), palm)
    hold(person, 'handR', this.cloth)
    this.apple.position.set(-point[0], point[1], point[2]).multiplyScalar(0.1)
    this.apple.position.x += palm.x * -0.045
    this.apple.position.y += palm.y * 0.045
    this.apple.position.z += palm.z * 0.045
    hold(person, 'handL', this.apple)
    // Lying along the fingers, face up in the palm
    const inward = new THREE.Vector3(-palm.x, palm.y, palm.z)
    this.book.position.set(-point[0], point[1], point[2]).multiplyScalar(0.12)
    this.book.position.addScaledVector(inward, 0.032)
    this.book.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), inward)
    hold(person, 'handL', this.book)
    this.head.center.set(at.x, STAND.y + 1.25, at.z)
    this.pose.update(0)
  }

  /** A ball round the shopkeeper's upper body, for aiming at. */
  getBounds(): THREE.Sphere {
    return this.head
  }

  /** What they are doing now. */
  getMove(): MoveName {
    return this.pose.getMove()
  }

  setNight(night: boolean): void {
    this.night = night
  }

  /** Say something: the mouth moves for about as long as the words take. */
  speak(words: string): void {
    this.pose.talk(Math.min(5, 0.6 + words.length * 0.045))
  }

  /** Something was bought. */
  thank(): void {
    this.pose.nod()
    this.pose.talk(0.9)
  }

  /** Grow the close-up body ahead of time, so walking up never waits for it. */
  prepare(): void {
    this.pose.person.setDetail('near')
    this.pose.person.setDetail('far')
    this.ready = true
  }

  /** `eye` is where the player looks from. */
  update(dt: number, eye: THREE.Vector3): void {
    const away = Math.hypot(eye.x - this.group.position.x, eye.z - this.group.position.z)
    const shown = away < SEEN_RANGE_M
    this.group.visible = shown
    if (!shown) return
    const { pose } = this
    pose.person.setDetail(this.ready && away < NEAR_RANGE_M ? 'near' : 'far')

    _eye.copy(eye)
    this.group.worldToLocal(_eye)
    // Only what is in front of the counter can be noticed
    const ahead = Math.abs(Math.atan2(_eye.x, _eye.z)) < 1.75
    if (away > FORGET_RANGE_M) this.greeted = false
    if (!this.greeted && ahead && away < NOTICE_RANGE_M) {
      this.greeted = true
      this.waving = WAVE_S
    }
    this.waving = Math.max(0, this.waving - dt)

    const serving = ahead && away < SERVE_RANGE_M
    let move: MoveName
    if (this.waving > 0) move = 'wave'
    else if (serving) move = 'lean'
    else {
      const jobs = this.night ? NIGHT : DAY
      this.taskLeft -= dt
      if (this.taskLeft <= 0) {
        this.task = (this.task + 1) % jobs.length
        this.taskLeft = jobs[this.task][1]
      }
      move = jobs[this.task % jobs.length][0]
    }
    pose.setMove(move)
    this.cloth.visible = move === 'wipe'
    this.apple.visible = move === 'polish'
    this.book.visible = move === 'note'
    pose.setBrow(this.waving > 0 || serving ? 0.7 : 0)

    if (serving || this.waving > 0 || (ahead && away < NOTICE_RANGE_M && move !== 'note')) {
      pose.lookAt(_eye)
    } else if (move === 'stand') {
      // Watching the park go by
      const t = this.taskLeft
      pose.lookAt(_glance.set(Math.sin(t * 0.9) * 4, 1.5, 5))
    } else pose.lookAt(_glance.set(move === 'wipe' ? 0.2 : 0, 1, move === 'lean' ? 6 : 0.6))
    pose.update(dt)
  }

  dispose(): void {
    this.pose.person.dispose()
    for (const thing of [this.cloth, this.apple, this.book]) {
      thing.geometry.dispose()
      ;(thing.material as THREE.Material).dispose()
    }
    this.group.removeFromParent()
  }
}
