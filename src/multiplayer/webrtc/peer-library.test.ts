import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('simple-peer', () => ({ default: class FakePeer {} }))

describe('peer library loading', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('is not loaded until a session asks for it, then loads once', async () => {
    const lib = await import('./peer-library')
    expect(lib.getPeerLibrary()).toBeNull()
    const [a, b] = await Promise.all([lib.loadPeerLibrary(), lib.loadPeerLibrary()])
    expect(a).toBe(b)
    expect(lib.getPeerLibrary()).toBe(a)
    expect(await lib.loadPeerLibrary()).toBe(a)
  })

  it('refuses to start a peer before the library has loaded', async () => {
    const { WebRTCPeer } = await import('./WebRTCPeer')
    const { DEFAULT_CONFIG } = await import('../types')
    const peer = new WebRTCPeer(DEFAULT_CONFIG)
    expect(() => peer.initAsHost()).toThrow('The connection library has not loaded yet')
    peer.close()
  })
})
