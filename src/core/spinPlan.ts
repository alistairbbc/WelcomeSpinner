export const MIN_HOLD_SEC = 0.3
export const MAX_HOLD_SEC = 5
export const MIN_PEAK_SPEED = 4
export const MAX_PEAK_SPEED = 10

export interface SpinPlan {
  holdSec: number
  /** Wheel speed (rad/s) at the moment of release. */
  peakSpeed: number
  coastSec: number
  startTheta: number
  /** Distance travelled during Coast. */
  coastDistance: number
  finalTheta: number
  /** Slowdown shape: speed = peakSpeed * (1 - t/coastSec)^exponent. */
  exponent: number
  /** Segment the wheel is planned to stop on. */
  targetSegment: number
}

/** Clamp a raw hold time to [0.3, 5] seconds. */
export function clampHold(rawSec: number): number {
  if (!Number.isFinite(rawSec)) return MIN_HOLD_SEC
  return Math.min(MAX_HOLD_SEC, Math.max(MIN_HOLD_SEC, rawSec))
}

/** Peak speed in rad/s: 4 at 0 s rising linearly to 10 at 5 s. */
export function peakSpeedFor(holdSec: number): number {
  return MIN_PEAK_SPEED + ((MAX_PEAK_SPEED - MIN_PEAK_SPEED) * holdSec) / MAX_HOLD_SEC
}

/** Allowed Coast duration range for a hold time: [10,15] at 0.3 s, [15,25] at 5 s. */
export function coastRangeFor(holdSec: number): [number, number] {
  const u = (clampHold(holdSec) - MIN_HOLD_SEC) / (MAX_HOLD_SEC - MIN_HOLD_SEC)
  return [10 + 5 * u, 15 + 10 * u]
}

/**
 * Final wheel angle nearest to `rawFinal` that puts the Pointer inside `segment`, at a
 * position `offset` (0..1) along that Segment.
 */
export function angleForSegment(rawFinal: number, segment: number, n: number, offset: number): number {
  const TWO_PI = Math.PI * 2
  const w = TWO_PI / n
  const u = (segment + offset) * w // wheel angle that must sit under the Pointer
  const k = Math.round((rawFinal + u) / TWO_PI)
  return k * TWO_PI - u
}

/**
 * Builds the plan for a spin released at `thetaAtRelease`. The winning Segment is chosen
 * by the caller (`targetSegment`) so the odds are exact. The wheel travels about
 * peak * T / 3 and stops on that Segment. The slowdown exponent is solved so the speed
 * is continuous at release: v(t) = v0 * (1 - t/T)^p with distance v0 * T / (p + 1).
 */
export function makePlan(
  rawHold: number,
  thetaAtRelease: number,
  n: number,
  rng: () => number,
  releaseSpeed: number | undefined,
  targetSegment: number,
): SpinPlan {
  const holdSec = clampHold(rawHold)
  const peakSpeed = releaseSpeed ?? peakSpeedFor(holdSec)
  const [lo, hi] = coastRangeFor(holdSec)
  const r = Math.min(Math.max(rng(), 0), 1 - Number.EPSILON)
  const coastSec = lo + r * (hi - lo)
  const rawFinal = thetaAtRelease + (peakSpeed * coastSec) / 3
  // Land well inside the Segment, not on an edge (offset 0.15 to 0.85).
  const offset = 0.15 + 0.7 * Math.min(Math.max(rng(), 0), 1)
  const finalTheta = angleForSegment(rawFinal, targetSegment, n, offset)
  const coastDistance = Math.max(finalTheta - thetaAtRelease, 1e-6)
  // Keep the exponent in a sensible range so the slowdown still looks natural.
  const exponent = Math.min(4, Math.max(1, (peakSpeed * coastSec) / coastDistance - 1))
  return { holdSec, peakSpeed, coastSec, startTheta: thetaAtRelease, coastDistance, finalTheta, exponent, targetSegment }
}

/** Wheel angle `t` seconds into Coast. Clamped to the final angle after coastSec. */
export function coastTheta(plan: SpinPlan, t: number): number {
  if (t >= plan.coastSec) return plan.finalTheta
  const x = Math.max(0, t) / plan.coastSec
  return plan.startTheta + plan.coastDistance * (1 - Math.pow(1 - x, plan.exponent + 1))
}

/** Wheel speed `t` seconds into Coast. Zero at and after coastSec. */
export function coastSpeed(plan: SpinPlan, t: number): number {
  if (t >= plan.coastSec) return 0
  const x = Math.max(0, t) / plan.coastSec
  return ((plan.exponent + 1) * plan.coastDistance / plan.coastSec) * Math.pow(1 - x, plan.exponent)
}
