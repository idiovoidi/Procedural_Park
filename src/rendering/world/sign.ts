import * as THREE from 'three'

export interface SignLook {
  back: string
  ink: string
  edge?: string
  font?: string
}

const WIDTH = 1024

/**
 * A painted panel with real lettering, `width` by `height` metres, facing +Z. Returns an empty
 * group where there is no canvas to paint on (tests).
 */
export function buildSign(
  text: string,
  width: number,
  height: number,
  look: SignLook
): THREE.Object3D {
  if (typeof document === 'undefined') return new THREE.Group()
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.round((WIDTH * height) / width)
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const h = canvas.height
    ctx.fillStyle = look.back
    ctx.fillRect(0, 0, WIDTH, h)
    if (look.edge) {
      ctx.strokeStyle = look.edge
      ctx.lineWidth = h * 0.035
      ctx.strokeRect(h * 0.07, h * 0.07, WIDTH - h * 0.14, h * 0.86)
    }
    ctx.fillStyle = look.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let size = h * 0.56
    const face = look.font ?? 'Georgia, "Times New Roman", serif'
    do {
      ctx.font = `bold ${size}px ${face}`
      size *= 0.95
    } while (ctx.measureText(text).width > WIDTH - h * 0.5 && size > 10)
    ctx.fillText(text, WIDTH / 2, h * 0.53)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.8,
      // Just enough of its own light to be read after dark
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.14,
    })
  )
  mesh.name = `Sign:${text}`
  mesh.receiveShadow = true
  return mesh
}
