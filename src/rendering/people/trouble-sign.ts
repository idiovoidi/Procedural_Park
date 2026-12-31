import type { StaffStatus } from '@systems/staff'
import { troubleShape } from '@ui/components/job-icons'
import * as THREE from 'three'

const SIZE = 128
const materials = new Map<string, THREE.SpriteMaterial>()

/** The round sign that floats over someone who can't get on with their work, or null if they can. */
export function troubleSign(status: StaffStatus): THREE.Sprite | null {
  const shape = troubleShape(status)
  if (!shape) return null
  let material = materials.get(shape)
  if (!material) {
    material = new THREE.SpriteMaterial({ map: paint(shape), depthWrite: false })
    materials.set(shape, material)
  }
  const sprite = new THREE.Sprite(material)
  sprite.scale.setScalar(0.42)
  return sprite
}

function paint(shape: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const image = new Image()
  image.onload = () => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.beginPath()
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 3, 0, Math.PI * 2)
    ctx.fillStyle = '#f5ac55'
    ctx.fill()
    const inset = SIZE * 0.17
    ctx.drawImage(image, inset, inset, SIZE - inset * 2, SIZE - inset * 2)
    texture.needsUpdate = true
  }
  image.src = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 24 24" fill="none" stroke="#1c2a14" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`
  )}`
  return texture
}
