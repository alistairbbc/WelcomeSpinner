/**
 * Wheel angle maths. Angles are radians. The Pointer is at angle 0.
 * Wheel rotation `theta` rotates Segments clockwise on screen, so the
 * wheel-coordinate angle under the Pointer is (-theta) mod 2π.
 * Segment i covers [i*w, (i+1)*w) in wheel coordinates, w = 2π/n.
 */

const TWO_PI = Math.PI * 2

/** Slack added when snapping, so floating point error cannot push the result back outside the margin. */
const SNAP_EPSILON = 1e-9

/** Wheel-coordinate angle under the Pointer, in [0, 2π). */
function wheelAngleAtPointer(theta: number): number {
  if (!Number.isFinite(theta)) return 0
  let u = (-theta) % TWO_PI
  if (u < 0) u += TWO_PI
  // `u + 2π` can round to exactly 2π for tiny negative remainders.
  if (u >= TWO_PI) u = 0
  // Avoid returning -0.
  return u + 0
}

/** Position under the Pointer in segment units, in [0, n). */
function segmentPosition(theta: number, n: number): number {
  const s = (wheelAngleAtPointer(theta) / TWO_PI) * n
  return s >= n ? 0 : s
}

function checkCount(n: number): void {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError(`Segment count must be a positive integer, got ${n}`)
  }
}

/** Index of the Segment under the Pointer at wheel angle `theta`. Always in [0, n). */
export function segmentAtPointer(theta: number, n: number): number {
  checkCount(n)
  const i = Math.floor(segmentPosition(theta, n))
  return Math.min(n - 1, Math.max(0, i))
}

/** Where the Pointer sits inside its Segment, in [0, 1). 0 is the segment's start edge. */
export function pointerOffsetInSegment(theta: number, n: number): number {
  checkCount(n)
  const s = segmentPosition(theta, n)
  const f = s - Math.floor(s)
  return f >= 1 ? 0 : f
}

/**
 * Moves `theta` the minimum distance so the Pointer offset in its Segment lies
 * within [margin, 1 - margin]. Returns `theta` unchanged if it already does.
 * Applying it twice gives the same result as applying it once.
 */
export function snapInsideSegment(theta: number, n: number, margin = 0.05): number {
  checkCount(n)
  if (!Number.isFinite(theta)) return theta
  const m = Math.min(Math.max(margin, 0), 0.5)
  const f = pointerOffsetInSegment(theta, n)
  if (f >= m && f <= 1 - m) return theta

  const w = TWO_PI / n
  // Offset grows as theta decreases. Aim just inside the allowed range.
  const slack = Math.min(SNAP_EPSILON, 0.5 - m)
  let deltaOffset: number // change in offset (segment units) needed
  if (f < m) {
    deltaOffset = m + slack - f
  } else {
    deltaOffset = -(f - (1 - m - slack))
  }
  return theta - deltaOffset * w
}
