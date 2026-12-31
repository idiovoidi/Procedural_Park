import { getScenery, type Scenery } from '@rendering/scene/scenery-loader'
import * as THREE from 'three'
import { buildMountains, type HazeUniforms } from './backdrop'
import { GrassField } from './grass-field'
import { LampField } from './lamps'
import { buildSky } from './sky'
import type { SkyLook, WorldTheme } from './themes'
import { setPlainWorld, worldUniforms } from './world-uniforms'

/** Seconds dusk and dawn take. */
const DUSK_SECONDS = 9
/** Half the width of the square of ground that gets sun shadows, always centred on the view. */
const SHADOW_REACH = 42
const SUN_DISTANCE = 120
/** Night share at which the sky picture used for reflections is taken again. */
const SKY_STEPS = 4

/** What the graphics quality decides about the world (see `QUALITY_PRESETS`). */
export interface WorldQuality {
  shadows: boolean
  /** Side of the shadow picture, in texels. */
  shadowMap: number
  /** Share of the grass to draw. */
  foliage: number
  /** Flat light, no reflections and no real lamps. */
  plain: boolean
}

const _color = new THREE.Color()
const _ahead = new THREE.Vector3()
const _centre = new THREE.Vector3()
const _side = new THREE.Vector3()
const _up = new THREE.Vector3()

/**
 * The light, sky, air and grass round the camera, for whichever map the player is on. Day and
 * night are two looks from the map's theme; the view blends between them.
 */
export class WorldView {
  public readonly lamps = new LampField()
  private readonly scene: THREE.Scene
  private readonly renderer: THREE.WebGLRenderer
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1)
  private readonly fill = new THREE.HemisphereLight(0xffffff, 0x888888, 1)
  private readonly sky = buildSky()
  private readonly skyScene = new THREE.Scene()
  private readonly fog = new THREE.Fog(0xffffff, 50, 400)
  private readonly grass = new GrassField()
  private readonly haze: HazeUniforms = {
    uHaze: { value: new THREE.Color() },
    uHazeDepth: { value: 200 },
    uPeaks: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
    uPeakLook: { value: new THREE.Vector2() },
  }
  private readonly backdrops: Partial<Record<WorldTheme['backdrop'], THREE.Mesh>> = {}
  private readonly from = new THREE.Vector3(0, 1, 0)
  private readonly pmrem: THREE.PMREMGenerator
  private environment: THREE.WebGLRenderTarget | null = null
  private theme: WorldTheme
  /** The water round the view, on a map that is mostly sea. */
  private sea: InstanceType<Scenery['SeaView']> | null = null
  private night = 0
  private nightTarget = 0
  private skyStep = -1
  private plain = false

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, theme: WorldTheme) {
    this.scene = scene
    this.renderer = renderer
    this.theme = theme
    this.pmrem = new THREE.PMREMGenerator(renderer)

    this.sun.name = 'Sun'
    this.sun.castShadow = true
    const box = this.sun.shadow.camera
    box.left = box.bottom = -SHADOW_REACH
    box.right = box.top = SHADOW_REACH
    box.near = 1
    box.far = SUN_DISTANCE * 2
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.05
    scene.add(this.sun, this.sun.target, this.fill, this.sky.mesh, this.grass.group)
    scene.add(this.lamps.group)
    scene.fog = this.fog
    this.setTheme(theme)
  }

  /** Change to a map's own sky, air and backdrop at once. */
  public setTheme(theme: WorldTheme): void {
    this.theme = theme
    this.sea?.leave()
    this.sea = null
    for (const mesh of Object.values(this.backdrops)) mesh.visible = false
    let backdrop = this.backdrops[theme.backdrop]
    if (!backdrop) {
      const build = theme.backdrop === 'cavern' ? getScenery()?.buildCavern : buildMountains
      backdrop = (build ?? buildMountains)(this.haze)
      this.backdrops[theme.backdrop] = backdrop
      this.scene.add(backdrop)
    }
    backdrop.visible = true
    backdrop.position.y = -(theme.peaks.sink ?? 0)
    this.sky.mesh.visible = theme.backdrop !== 'cavern'
    const SeaView = theme.sea && getScenery()?.SeaView
    if (SeaView && theme.sea) {
      this.sea = new SeaView(theme.sea, {
        scene: this.scene,
        sky: this.sky.uniforms,
        above: [this.sky.mesh, backdrop],
      })
    }
    const { earth, peaks } = theme
    const stuff = [...earth.soil, ...earth.stone, earth.beach]
    worldUniforms.uEarth.value.forEach((color, i) => {
      color.set(stuff[i])
    })
    _color.set(earth.cap)
    worldUniforms.uCap.value.set(_color.r, _color.g, _color.b, earth.capAmount)
    worldUniforms.uCrust.value.set(earth.mineral, earth.glitter, earth.ripples, earth.lava)
    worldUniforms.uWet.value = theme.liquid === 'water' ? 1 : 0
    const heights = [peaks.woods, peaks.meadow, peaks.rock, peaks.snow]
    this.haze.uPeaks.value.forEach((color, i) => {
      color.set(heights[i])
    })
    this.haze.uPeakLook.value.set(peaks.snowLine, peaks.fire)
    this.night = this.nightTarget
    this.skyStep = -1
    this.apply()
  }

  /** Head for day or night. `instant` skips dusk and dawn (loading a save, taking a picture). */
  public setNight(night: boolean, instant: boolean): void {
    this.nightTarget = night ? 1 : 0
    if (!instant) return
    this.night = this.nightTarget
    this.apply()
  }

  public update(time: number, deltaSeconds: number): void {
    worldUniforms.uTime.value = time
    if (this.night === this.nightTarget) return
    const step = Math.min(0.25, Math.max(0, deltaSeconds)) / DUSK_SECONDS
    this.night =
      this.nightTarget > this.night
        ? Math.min(this.nightTarget, this.night + step)
        : Math.max(this.nightTarget, this.night - step)
    this.apply()
  }

  /** Keep the grass, the lamps' real lights and the shadowed square with the camera. */
  public follow(camera: THREE.Camera): void {
    this.sky.mesh.position.copy(camera.position)
    this.sea?.follow(camera.position)
    this.grass.follow(camera.position)
    this.lamps.follow(camera.position, this.renderer.domElement.height)

    // Centre the shadows a little ahead of the camera, and move them in whole texels so their
    // edges hold still while the camera moves
    camera.getWorldDirection(_ahead)
    _ahead.y = 0
    if (_ahead.lengthSq() > 1e-6) _ahead.normalize()
    _centre.copy(camera.position).addScaledVector(_ahead, SHADOW_REACH * 0.62)
    const texel = (SHADOW_REACH * 2) / this.sun.shadow.mapSize.x
    _side.set(0, 1, 0).cross(this.from).normalize()
    _up.crossVectors(this.from, _side)
    const across = _centre.dot(_side)
    const along = _centre.dot(_up)
    _centre
      .addScaledVector(_side, Math.round(across / texel) * texel - across)
      .addScaledVector(_up, Math.round(along / texel) * texel - along)
    this.sun.target.position.copy(_centre)
    this.sun.position.copy(_centre).addScaledVector(this.from, SUN_DISTANCE)
    this.sun.target.updateMatrixWorld()
  }

  /** Work every light and colour out for the current share of night. */
  private apply(): void {
    const { day, night } = this.theme
    const k = this.night
    const eased = k * k * (3 - 2 * k)
    const dusk = this.theme.backdrop === 'cavern' ? 0 : 4 * k * (1 - k)
    const mix = (a: number, b: number) => a + (b - a) * eased
    const blend = (out: THREE.Color, a: number, b: number) => out.set(a).lerp(_color.set(b), eased)

    // The sun sinks as the moon climbs: light swaps from one to the other at the darkest moment
    const source: SkyLook = k < 0.5 ? day : night
    this.from.set(...source.sunFrom)
    this.from.y *= 1 - 0.72 * dusk
    this.from.normalize()
    const strength = source.sunIntensity * (1 - 0.88 * dusk * dusk)
    this.sun.color.set(source.sun).lerp(_color.set(0xff8a4a), dusk * (k < 0.5 ? 0.7 : 0.3))
    this.sun.intensity = strength

    blend(this.fill.color, day.skyLight, night.skyLight)
    blend(this.fill.groundColor, day.groundLight, night.groundLight)
    this.fill.intensity = mix(day.fillIntensity, night.fillIntensity)
    const glow = mix(day.environment, night.environment)

    const sky = this.sky.uniforms
    blend(sky.uZenith.value, day.zenith, night.zenith)
    blend(sky.uHorizon.value, day.horizon, night.horizon)
    blend(sky.uCloud.value, day.cloudColor, night.cloudColor)
    sky.uSun.value.copy(this.sun.color)
    sky.uSunFrom.value.copy(this.from)
    sky.uClouds.value = mix(day.clouds, night.clouds)
    sky.uStars.value = mix(day.stars, night.stars)
    sky.uDusk.value = dusk
    sky.uAurora.value = mix(day.aurora ?? 0, night.aurora ?? 0)

    this.fog.color.copy(sky.uHorizon.value).lerp(_color.set(0xd98a5c), dusk * 0.35)
    this.fog.near = mix(day.fog[0], night.fog[0])
    this.fog.far = mix(day.fog[1], night.fog[1])
    this.haze.uHaze.value.copy(this.fog.color)
    this.haze.uHazeDepth.value = this.theme.backdrop === 'cavern' ? 150 : this.fog.far * 1.5
    this.scene.background = this.fog.color

    worldUniforms.uNight.value = this.theme.backdrop === 'cavern' ? 0.75 + 0.25 * eased : eased
    worldUniforms.uSkyColor.value.copy(sky.uHorizon.value).lerp(sky.uZenith.value, 0.35)
    this.scene.environmentIntensity = glow
    if (this.plain) {
      // The sky's picture isn't used, so the plain fill light takes on its share
      const share = (Math.PI * glow) / this.fill.intensity
      this.fill.color.add(
        _color.copy(sky.uHorizon.value).lerp(sky.uZenith.value, 0.5).multiplyScalar(share)
      )
      this.fill.groundColor.add(_color.copy(sky.uHorizon.value).multiplyScalar(share * 0.5))
      return
    }

    const step = Math.round(k * SKY_STEPS)
    if (step !== this.skyStep) {
      this.skyStep = step
      this.takeSkyPicture()
    }
  }

  /** Photograph the sky for reflections and soft light, so metal and water have something to show. */
  private takeSkyPicture(): void {
    const { uniforms, mesh } = this.sky
    // The sun itself lights things directly; left in, it would count twice
    uniforms.uSun.value.multiplyScalar(0.3)
    const at = mesh.position.clone()
    const shown = mesh.visible
    mesh.position.set(0, 0, 0)
    mesh.visible = true
    this.skyScene.add(mesh)
    const next = this.pmrem.fromScene(this.skyScene, 0, 0.1, 500)
    this.scene.add(mesh)
    mesh.position.copy(at)
    mesh.visible = shown
    uniforms.uSun.value.copy(this.sun.color)
    this.environment?.dispose()
    this.environment = next
    this.scene.environment = next.texture
  }

  public setQuality(preset: WorldQuality): void {
    this.sun.castShadow = preset.shadows
    const { shadow } = this.sun
    if (shadow.mapSize.x !== preset.shadowMap) {
      shadow.mapSize.set(preset.shadowMap, preset.shadowMap)
      shadow.map?.dispose()
      shadow.map = null
    }
    this.grass.setDensity(preset.foliage)
    if (preset.plain === this.plain) return
    this.plain = preset.plain
    setPlainWorld(this.plain)
    this.lamps.setReal(!this.plain)
    if (this.plain) this.scene.environment = null
    this.skyStep = -1
    this.apply()
  }

  public dispose(): void {
    this.lamps.dispose()
    this.grass.dispose()
    this.environment?.dispose()
    this.pmrem.dispose()
    for (const mesh of [this.sky.mesh, ...Object.values(this.backdrops)]) {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    }
  }
}
