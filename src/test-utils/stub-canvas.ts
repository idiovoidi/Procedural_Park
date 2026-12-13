/**
 * Creature pattern textures draw to a canvas. Tests run in Node, where there is no `document`,
 * so this installs one whose canvases hand out a no-op 2D context: enough to build meshes.
 * Only for tests.
 */
export function stubCanvasDocument(): void {
  const context = new Proxy(
    {},
    {
      get: (_target, property) => {
        if (property === 'createLinearGradient' || property === 'createRadialGradient') {
          return () => ({ addColorStop: () => {} })
        }
        if (property === 'getImageData' || property === 'createImageData') {
          return () => ({ data: new Uint8ClampedArray(512 * 512 * 4) })
        }
        return () => {}
      },
      set: () => true,
    }
  )
  Object.defineProperty(globalThis, 'document', {
    value: { createElement: () => ({ width: 0, height: 0, getContext: () => context }) },
    configurable: true,
  })
}
