import type * as THREE from 'three'
import { CanvasTexture, SRGBColorSpace } from 'three'
import type { GlobeSpot } from './globe-places'
import type { GlobeState } from './HoloGlobe'

const HEIGHT = 80
/** Metres tall a label stands, seen from LABEL_NEAR_M or further. */
const SIZE = 0.7

/** A small dark plate with the place's name, and a padlock while it is locked. */
export function drawLabel(sprite: THREE.Sprite, spot: GlobeSpot, state: GlobeState): void {
  if (typeof document === 'undefined') return
  const key = `${spot.name}:${state}`
  if (sprite.userData.key === key) return
  sprite.userData.key = key
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const font = `700 44px "National Park", "Avenir Next", system-ui, sans-serif`
  ctx.font = font
  const mark = state === 'locked' ? 44 : 30
  const width = Math.ceil(ctx.measureText(spot.name).width) + mark + 52
  canvas.width = width
  canvas.height = HEIGHT
  const tone = `#${spot.color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(6, 22, 28, 0.86)'
  ctx.beginPath()
  ctx.roundRect(3, 3, width - 6, HEIGHT - 6, 18)
  ctx.fill()
  ctx.strokeStyle = tone
  ctx.globalAlpha = state === 'locked' ? 0.45 : 0.95
  ctx.lineWidth = 3
  ctx.stroke()
  if (state === 'locked') {
    ctx.fillStyle = '#a9bcc0'
    ctx.strokeStyle = '#a9bcc0'
    ctx.lineWidth = 5
    ctx.fillRect(24, 38, 28, 22)
    ctx.beginPath()
    ctx.arc(38, 36, 9, Math.PI, 0)
    ctx.stroke()
  } else {
    ctx.fillStyle = tone
    ctx.beginPath()
    ctx.arc(35, HEIGHT / 2, 10, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.font = font
  ctx.textBaseline = 'middle'
  ctx.fillStyle = state === 'locked' ? '#c3d0d2' : '#f3fbfb'
  ctx.fillText(spot.name, 22 + mark, HEIGHT / 2 + 3)
  sprite.material.map?.dispose()
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  sprite.material.map = texture
  sprite.material.needsUpdate = true
  sprite.userData.width = (SIZE * width) / HEIGHT
  sprite.userData.height = SIZE
}
