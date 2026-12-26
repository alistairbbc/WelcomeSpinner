import type { Phase } from './types'
import { clampHold, coastSpeed, coastTheta, makePlan, peakSpeedFor, MAX_HOLD_SEC, MIN_HOLD_SEC, type SpinPlan } from './spinPlan'
import { secureRandom } from './random'
import { segmentAtPointer } from './wheelMath'

export const IDLE_SPEED = 0.1
export const IDLE_RAMP_SEC = 3
export const REVEAL_SEC = 10
export const ZOOM_SEC = 1.5
export const COOLDOWN_SEC = 10

export interface StateEvents {
  /** Set on the update in which the wheel stopped; the winning Segment index. */
  revealStarted?: number
}

const smoothstep = (x: number): number => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}

/** Idle speed `t` seconds after the ramp began. Non-decreasing, 0 at t=0, IDLE_SPEED from 3 s. */
export function idleSpeedAt(t: number): number {
  return IDLE_SPEED * smoothstep(t / IDLE_RAMP_SEC)
}

export class SpinnerState {
  phase: Phase = 'Idle'
  theta = 0
  speed = IDLE_SPEED
  /** Seconds the Spin Button has been held (SpinUp only). */
  holdSec = 0
  plan: SpinPlan | null = null
  winner: number | null = null
  /** Seconds spent in the current phase (Idle: seconds since the idle ramp began). */
  phaseTime = IDLE_RAMP_SEC

  private startSpeed = 0
  private released = false

  /**
   * Relative chance of each Segment winning (one entry per Segment). Set so a Prize's
   * Segments together carry exactly its multiplier. Empty means all equal.
   */
  segmentWeights: number[] = []

  constructor(public segmentCount: number) {}

  /** Picks the winning Segment index with probability proportional to its weight. */
  private pickSegment(rng: () => number): number {
    const n = this.segmentCount
    const w = this.segmentWeights
    if (w.length !== n) return Math.min(n - 1, Math.floor(rng() * n))
    const total = w.reduce((a, b) => a + b, 0)
    let x = rng() * total
    for (let i = 0; i < n; i++) {
      x -= w[i]
      if (x < 0) return i
    }
    return n - 1
  }

  /** Zoom amount in [0, 1]: 0 shows the full wheel, 1 the winning Segment. */
  get zoom(): number {
    if (this.phase === 'Reveal') return smoothstep(this.phaseTime / ZOOM_SEC)
    if (this.phase === 'ZoomOut') return 1 - smoothstep(this.phaseTime / ZOOM_SEC)
    // A new spin started while zoomed in: ease back out while the wheel spins up.
    return this.zoomFrom * (1 - smoothstep(this.zoomFade / ZOOM_SEC))
  }

  private zoomFrom = 0
  private zoomFade = ZOOM_SEC

  /**
   * Starts a spin. Allowed when Idle, and also while the win is shown (Reveal, ZoomOut,
   * Cooldown) so the next spin can start straight away.
   */
  press(): void {
    if (this.phase === 'Reveal' || this.phase === 'ZoomOut' || this.phase === 'Cooldown') {
      this.zoomFrom = this.zoom
      this.zoomFade = 0
      this.winner = null
      this.speed = 0
      this.phase = 'Idle'
    }
    if (this.phase !== 'Idle') return
    this.phase = 'SpinUp'
    this.holdSec = 0
    this.phaseTime = 0
    this.startSpeed = this.speed
    this.released = false
  }

  release(): void {
    if (this.phase !== 'SpinUp') return
    this.released = true
    // A tap shorter than the minimum hold keeps accelerating until the minimum is reached.
    if (this.holdSec >= MIN_HOLD_SEC) this.startCoast()
  }

  private startCoast(): void {
    this.plan = makePlan(this.holdSec, this.theta, this.segmentCount, this.rng, this.speed, this.pickSegment(this.rng))
    this.phase = 'Coast'
    this.phaseTime = 0
  }

  private rng: () => number = secureRandom

  update(dt: number, rng: () => number = secureRandom): StateEvents {
    this.rng = rng
    const events: StateEvents = {}
    if (!(dt > 0)) return events
    this.zoomFade = Math.min(ZOOM_SEC, this.zoomFade + dt)

    switch (this.phase) {
      case 'Idle': {
        this.phaseTime += dt
        this.speed = idleSpeedAt(this.phaseTime)
        this.theta += this.speed * dt
        break
      }
      case 'SpinUp': {
        this.holdSec = Math.min(MAX_HOLD_SEC, this.holdSec + dt)
        const h = clampHold(this.holdSec)
        const target = peakSpeedFor(h) * smoothstep(this.holdSec / MIN_HOLD_SEC)
        const next = Math.max(this.speed, this.startSpeed, target)
        this.theta += ((this.speed + next) / 2) * dt
        this.speed = next
        this.phaseTime += dt
        if (this.holdSec >= MAX_HOLD_SEC || (this.released && this.holdSec >= MIN_HOLD_SEC)) {
          this.startCoast()
        }
        break
      }
      case 'Coast': {
        const plan = this.plan as SpinPlan
        this.phaseTime += dt
        if (this.phaseTime >= plan.coastSec) {
          this.theta = plan.finalTheta
          this.speed = 0
          this.winner = segmentAtPointer(plan.finalTheta, this.segmentCount)
          this.phase = 'Reveal'
          this.phaseTime = 0
          events.revealStarted = this.winner
        } else {
          this.theta = coastTheta(plan, this.phaseTime)
          this.speed = coastSpeed(plan, this.phaseTime)
        }
        break
      }
      case 'Reveal': {
        this.phaseTime += dt
        if (this.phaseTime >= REVEAL_SEC) {
          this.phase = 'ZoomOut'
          this.phaseTime = 0
        }
        break
      }
      case 'ZoomOut': {
        this.phaseTime += dt
        if (this.phaseTime >= ZOOM_SEC) {
          this.phase = 'Cooldown'
          this.phaseTime = 0
        }
        break
      }
      case 'Cooldown': {
        this.phaseTime += dt
        if (this.phaseTime >= COOLDOWN_SEC) {
          this.phase = 'Idle'
          this.phaseTime = 0
          this.speed = 0
          this.winner = null
        }
        break
      }
    }
    return events
  }
}
