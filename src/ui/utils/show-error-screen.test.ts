import { describe, expect, it } from 'vitest'
import { errorReason, escapeHtml } from './show-error-screen'
import { hasWebGL2 } from './webgl-support'

describe('errorReason', () => {
  it('names the error and its message', () => {
    expect(errorReason(new TypeError('x is undefined'))).toBe('TypeError: x is undefined')
  })

  it('falls back to the error name when there is no message', () => {
    expect(errorReason(new Error(''))).toBe('Error')
  })

  it('handles strings, objects and nothing', () => {
    expect(errorReason('  boom ')).toBe('boom')
    expect(errorReason({ code: 7 })).toBe('{"code":7}')
    expect(errorReason(undefined)).toBe('')
    expect(errorReason(null)).toBe('')
  })

  it('survives values JSON cannot encode', () => {
    const loop: Record<string, unknown> = {}
    loop.self = loop
    expect(errorReason(loop)).toBe('[object Object]')
  })
})

describe('escapeHtml', () => {
  it('escapes markup so a reason cannot inject HTML', () => {
    expect(escapeHtml(`<img src=x onerror="a('b')">&`)).toBe(
      '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;'
    )
  })
})

describe('hasWebGL2', () => {
  const docWith = (context: unknown) => ({
    createElement: () => ({ getContext: () => context }) as unknown as HTMLElement,
  })

  it('is false without a document or without a WebGL 2 context', () => {
    expect(hasWebGL2(undefined)).toBe(false)
    expect(hasWebGL2(docWith(null))).toBe(false)
  })

  it('is true when a WebGL 2 context can be created, and frees the probe', () => {
    let lost = false
    const gl = { getExtension: () => ({ loseContext: () => (lost = true) }) }
    expect(hasWebGL2(docWith(gl))).toBe(true)
    expect(lost).toBe(true)
  })

  it('is false if creating the context throws', () => {
    const doc = {
      createElement: () =>
        ({
          getContext: () => {
            throw new Error('blocked')
          },
        }) as unknown as HTMLElement,
    }
    expect(hasWebGL2(doc)).toBe(false)
  })
})
