/**
 * Random number in [0, 1) from the browser's cryptographic generator, with 53 bits of
 * precision. Falls back to Math.random if `crypto.getRandomValues` is unavailable.
 */
export function secureRandom(): number {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint32Array(2)
    c.getRandomValues(buf)
    // 21 high bits + 32 low bits = 53 bits.
    return ((buf[0] >>> 11) * 4294967296 + buf[1]) / 9007199254740992
  }
  return Math.random()
}
