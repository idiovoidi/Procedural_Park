/**
 * The renderer (three.js r180) needs WebGL 2. Check for it before building the game, so a
 * browser without it gets a clear message instead of a generic start-up failure.
 */
export function hasWebGL2(
  doc: Pick<Document, 'createElement'> | undefined = globalThis.document
): boolean {
  if (!doc) return false
  try {
    const canvas = doc.createElement('canvas') as HTMLCanvasElement
    const gl = canvas.getContext('webgl2')
    if (!gl)
      return false
      // Free the probe context straight away so it does not count against the browser's limit.
    ;(gl as WebGL2RenderingContext).getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

export const NO_WEBGL2_MESSAGE =
  'Your browser or device cannot run the 3D graphics this game needs (WebGL 2). ' +
  'Try an up-to-date Chrome, Edge, Firefox or Safari, and check that hardware acceleration is on.'
