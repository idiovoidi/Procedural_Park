/**
 * Loads simple-peer (and the Node polyfills it needs) only when a player starts or joins a
 * session. Together they are about 100 kB of the game's script, and most players never play
 * online, so they stay out of the first download.
 */

import type SimplePeer from 'simple-peer'

type PeerConstructor = typeof SimplePeer

let loaded: PeerConstructor | null = null
let loading: Promise<PeerConstructor> | null = null

/** Loads the peer library once; later calls return the same promise. */
export function loadPeerLibrary(): Promise<PeerConstructor> {
  if (loaded) return Promise.resolve(loaded)
  loading ??= (async () => {
    // The polyfills must be in place before simple-peer's modules run.
    await import('../../polyfills')
    const mod = await import('simple-peer')
    loaded = mod.default
    return loaded
  })().catch((error: unknown) => {
    loading = null // let a later attempt try again (for example after a network blip)
    throw error
  })
  return loading
}

/** The loaded library, or null before `loadPeerLibrary` has finished. */
export function getPeerLibrary(): PeerConstructor | null {
  return loaded
}
