import { snapInsideSegment } from './wheelMath'

export const MIN_HOLD_SEC = 0.3
export const MAX_HOLD_SEC = 5
export const MIN_PEAK_SPEED = 4
export const MAX_PEAK_SPEED = 10

export interface SpinPlan {
  holdSec: number
  /** Wheel speed (rad/s) at the moment of release, before snapping. */
  peakSpeed: number
  coastSec: number
  startTheta: number
  /** Distance travelled during Coast, after snapping the final angle. */
  coastDistance: number
  finalTheta: number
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
 * Builds the plan for a spin released at `thetaAtRelease`.
 * `releaseSpeed` is the actual wheel speed at release (defaults to the peak for the hold time).
 * Speed profile: v(t) = v0 * (1 - t/T)^2, distance v0*T/3, then the final angle is snapped
 * inside a Segment and the distance rescaled so motion stays monotonic and ends at rest.
 */
export function makePlan(
  rawHold: number,
  thetaAtRelease: number,
  n: number,
  rng: () => number,
  releaseSpeed?: number,
): SpinPlan {
  const holdSec = clampHold(rawHold)
  const peakSpeed = releaseSpeed ?? peakSpeedFor(holdSec)
  const [lo, hi] = coastRangeFor(holdSec)
  const r = Math.min(Math.max(rng(), 0), 1 - Number.EPSILON)
  const coastSec = lo + r * (hi - lo)
  const rawFinal = thetaAtRelease + (peakSpeed * coastSec) / 3
  let finalTheta = snapInsideSegment(rawFinal, n)
  if (finalTheta < thetaAtRelease) finalTheta = thetaAtRelease
  return {
    holdSec,
    peakSpeed,
    coastSec,
    startTheta: thetaAtRelease,
    coastDistance: finalTheta - thetaAtRelease,
    finalTheta,
  }
}

/** Wheel angle `t` seconds into Coast. Clamped to the final angle after coastSec. */
export function coastTheta(plan: SpinPlan, t: number): number {
  if (t >= plan.coastSec) return plan.finalTheta
  const x = Math.max(0, t) / plan.coastSec
  return plan.startTheta + plan.coastDistance * (1 - Math.pow(1 - x, 3))
}

/** Wheel speed `t` seconds into Coast. Zero at and after coastSec. */
export function coastSpeed(plan: SpinPlan, t: number): number {
  if (t >= plan.coastSec) return 0
  const x = Math.max(0, t) / plan.coastSec
  return ((3 * plan.coastDistance) / plan.coastSec) * Math.pow(1 - x, 2)
}
